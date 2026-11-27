require('reflect-metadata')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { NotificationsService } = require('../dist/notifications/notifications.service')
const { notificationEventKey } = require('../dist/notifications/notification-event-key')
const { NotificationType, notificationChannels } = require('../dist/notifications/notification-types')
const { Notification } = require('../dist/notifications/entities/notification.entity')
const { EmailDelivery } = require('../dist/notifications/entities/email-delivery.entity')
const { User } = require('../dist/users/entities/user.entity')
const userA = '11111111-1111-4111-8111-111111111111'
const userB = '22222222-2222-4222-8222-222222222222'
const subject = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const input = {
  type: NotificationType.MissingMealLogs,
  recipientUserId: userA,
  relatedRecordType: 'patient',
  relatedRecordId: subject,
  eventDate: '2026-11-16',
  title: 'Meal reminder',
  message: 'Please record your meals.',
}

function harness() {
  let state = { notifications: [], emails: [] }
  let failEmail = false
  let clock = 0
  let tail = Promise.resolve()
  const matches = (row, where) =>
    Object.entries(where).every(([key, value]) =>
      value?.type === 'isNull' ? row[key] === null : value?.type === 'not' ? row[key] !== null : row[key] === value,
    )
  function repository(entity, getState) {
    const rows = () => getState().notifications
    if (entity === User)
      return {
        findOne: async ({ where }) =>
          [userA, userB].includes(where.id.toLowerCase())
            ? { id: where.id.toLowerCase(), email: 'synthetic@example.com' }
            : null,
      }
    if (entity === EmailDelivery)
      return {
        create: (row) => ({ ...row }),
        save: async (row) => {
          if (failEmail) throw Error('Simulated delivery-record failure')
          assert.ok(!getState().emails.some((email) => email.notificationId === row.notificationId))
          getState().emails.push({ ...row })
          return row
        },
      }
    assert.equal(entity, Notification)
    return {
      createQueryBuilder() {
        let row
        const query = {
          insert: () => query,
          into: () => query,
          values: (value) => {
            row = value
            return query
          },
          onConflict: (clause) => {
            assert.equal(clause, '("event_key") DO NOTHING')
            return query
          },
          returning: () => query,
          execute: async () => {
            if (rows().some((entry) => entry.eventKey === row.eventKey)) return { raw: [] }
            rows().push({ ...row, createdAt: new Date() })
            return { raw: [{ id: row.id }] }
          },
        }
        return query
      },
      findOneByOrFail: async (where) => {
        const row = rows().find((entry) => matches(entry, where))
        assert.ok(row)
        return row
      },
      findOneBy: async (where) => rows().find((entry) => matches(entry, where)) ?? null,
      update: async (where) => {
        const row = rows().find((entry) => matches(entry, where))
        if (row) row.readAt = new Date(1_000_000 + clock++)
        return { affected: row ? 1 : 0 }
      },
      countBy: async (where) => rows().filter((entry) => matches(entry, where)).length,
      findAndCount: async ({ where, take, skip, order }) => {
        assert.deepEqual(order, { createdAt: 'DESC', id: 'DESC' })
        const filtered = rows().filter((entry) => matches(entry, where))
        return [filtered.slice(skip, skip + take), filtered.length]
      },
    }
  }
  const source = {
    transaction(callback) {
      const run = tail.then(async () => {
        const staged = structuredClone(state)
        const result = await callback({
          queryRunner: { isTransactionActive: true },
          getRepository: (entity) => repository(entity, () => staged),
        })
        state = staged
        return result
      })
      tail = run.catch(() => {})
      return run
    },
  }
  return {
    service: new NotificationsService(
      source,
      repository(Notification, () => state),
    ),
    source,
    state: () => state,
    failEmail: () => {
      failEmail = true
    },
  }
}

test('SHA-256 event identity is stable and independent of mutable content', () => {
  const key = notificationEventKey(input)
  assert.match(key, /^[a-f0-9]{64}$/)
  assert.equal(
    notificationEventKey({ ...input, title: 'Updated title', message: 'Different message', readAt: new Date() }),
    key,
  )
  assert.equal(notificationEventKey({ ...input, relatedRecordId: subject.toUpperCase() }), key)
  assert.notEqual(notificationEventKey({ ...input, recipientUserId: userB }), key)
  assert.notEqual(notificationEventKey({ ...input, eventDate: '2026-11-17' }), key)
  assert.notEqual(notificationEventKey({ ...input, type: NotificationType.MissingWeightEntry }), key)
})

test('event keys reject missing reminder dates and invalid identifiers', () => {
  assert.throws(() => notificationEventKey({ ...input, eventDate: null }), /requires an eventDate/)
  assert.throws(() => notificationEventKey({ ...input, eventDate: '2026-02-30' }), /valid YYYY/)
  assert.throws(() => notificationEventKey({ ...input, recipientUserId: 'not-a-user-id' }), /identifiers/)
})

test('creation records one unread notification and one pending email', async () => {
  const h = harness()
  const result = await h.service.create(input)
  assert.equal(result.created, true)
  assert.equal(result.notification.readAt, null)
  assert.equal(h.state().notifications.length, 1)
  assert.equal(h.state().emails.length, 1)
  assert.equal(h.state().emails[0].status, 'pending')
  assert.equal(h.state().emails[0].attemptCount, 0)
  assert.equal(h.state().emails[0].recipientEmail, 'synthetic@example.com')
  assert.equal(result.notification.eventKey, undefined)
  assert.equal(result.notification.recipientUserId, undefined)
})

test('repeated and competing create calls return the same notification without resetting it', async () => {
  const h = harness()
  const results = await Promise.all(Array.from({ length: 5 }, () => h.service.create(input)))
  assert.equal(results.filter((result) => result.created).length, 1)
  const id = results[0].notification.id
  const read = await h.service.markRead(userA, id)
  const repeated = await h.service.create({ ...input, title: 'Changed title' })
  assert.equal(repeated.created, false)
  assert.equal(repeated.notification.id, id)
  assert.equal(repeated.notification.title, input.title)
  assert.equal(repeated.notification.readAt.getTime(), read.readAt.getTime())
  assert.equal(h.state().notifications.length, 1)
  assert.equal(h.state().emails.length, 1)
})

test('new dates and recipients create separate notifications', async () => {
  const h = harness()
  await h.service.create(input)
  await h.service.create({ ...input, eventDate: '2026-11-17' })
  await h.service.create({ ...input, recipientUserId: userB })
  assert.equal(h.state().notifications.length, 3)
  assert.equal(h.state().emails.length, 3)
})

test('email-record failure rolls back notification creation', async () => {
  const h = harness()
  h.failEmail()
  await assert.rejects(h.service.create(input), /delivery-record failure/)
  assert.equal(h.state().notifications.length, 0)
  assert.equal(h.state().emails.length, 0)
})

test('creation can participate in the caller transaction', async () => {
  const h = harness()
  await assert.rejects(
    h.source.transaction(async (manager) => {
      await h.service.create(input, manager)
      throw Error('Domain update failed')
    }),
    /Domain update failed/,
  )
  assert.equal(h.state().notifications.length, 0)
  assert.equal(h.state().emails.length, 0)
})

test('email channel policy can create in-app-only alerts', async () => {
  const h = harness()
  const policy = notificationChannels[input.type]
  notificationChannels[input.type] = { email: false }
  try {
    await h.service.create(input)
    assert.equal(h.state().notifications.length, 1)
    assert.equal(h.state().emails.length, 0)
  } finally {
    notificationChannels[input.type] = policy
  }
})

test('listing and unread counts are scoped to the recipient', async () => {
  const h = harness()
  const a = await h.service.create(input)
  await h.service.create({ ...input, recipientUserId: userB })
  assert.deepEqual(await h.service.unreadCount(userA), { count: 1 })
  assert.equal((await h.service.findMine(userA, {})).total, 1)
  await h.service.markRead(userA, a.notification.id)
  assert.deepEqual(await h.service.unreadCount(userA), { count: 0 })
  assert.equal((await h.service.findMine(userA, { readStatus: 'read' })).total, 1)
  assert.equal((await h.service.findMine(userA, { readStatus: 'unread' })).total, 0)
  assert.deepEqual(await h.service.unreadCount(userB), { count: 1 })
})

test('foreign notifications cannot be marked read and repeated reads retain first timestamp', async () => {
  const h = harness()
  const { notification } = await h.service.create(input)
  await assert.rejects(h.service.markRead(userB, notification.id), /Notification not found/)
  assert.equal(h.state().notifications[0].readAt, null)
  const first = await h.service.markRead(userA, notification.id)
  const second = await h.service.markRead(userA, notification.id)
  assert.equal(first.readAt.getTime(), second.readAt.getTime())
})

test('unknown recipients and empty content create no records', async () => {
  const h = harness()
  await assert.rejects(h.service.create({ ...input, title: ' ' }), /missing or too long/)
  await assert.rejects(h.service.create({ ...input, recipientUserId: subject }), /recipient not found/)
  assert.equal(h.state().notifications.length, 0)
})

test('notification query validation rejects invalid filters and excessive limits', async () => {
  const { plainToInstance } = require('class-transformer')
  const { validate } = require('class-validator')
  const { ListNotificationsDto } = require('../dist/notifications/dto/list-notifications.dto')
  assert.equal(
    (await validate(plainToInstance(ListNotificationsDto, { limit: '10', offset: '0', readStatus: 'unread' }))).length,
    0,
  )
  for (const query of [{ limit: 101 }, { limit: 0 }, { offset: -1 }, { readStatus: 'invalid' }])
    assert.ok((await validate(plainToInstance(ListNotificationsDto, query))).length > 0)
})

test('notification routes are available only to authenticated patient/nutritionist roles', () => {
  const { NotificationsController } = require('../dist/notifications/notifications.controller')
  assert.deepEqual(Reflect.getMetadata('roles', NotificationsController), ['nutritionist', 'patient'])
  assert.equal(Reflect.getMetadata('isPublic', NotificationsController), undefined)
})

test('caller-supplied managers must belong to an active transaction', async () => {
  const h = harness()
  await assert.rejects(
    h.service.create(input, { queryRunner: { isTransactionActive: false } }),
    /active transaction manager/,
  )
  assert.equal(h.state().notifications.length, 0)
})

test('ORM metadata contains the uniqueness and delivery tracking constraints', async () => {
  const { DataSource } = require('typeorm')
  const source = new DataSource({ type: 'postgres', entities: [User, Notification, EmailDelivery] })
  await source.buildMetadatas()
  const notification = source.getMetadata(Notification)
  const email = source.getMetadata(EmailDelivery)
  assert.ok(notification.indices.some((index) => index.name === 'UQ_notifications_event_key' && index.isUnique))
  assert.ok(email.indices.some((index) => index.name === 'UQ_email_deliveries_notification' && index.isUnique))
  assert.equal(notification.columns.filter((column) => column.databaseName === 'recipient_user_id').length, 1)
  assert.ok(email.checks.some((check) => check.name === 'CHK_email_deliveries_attempt_count'))
  assert.ok(email.checks.some((check) => check.name === 'CHK_email_deliveries_status'))
})

test('migration defines database duplicate prevention and drops child table first', async () => {
  const {
    CreateNotificationFoundation1761990000000,
  } = require('../dist/database/migrations/1761990000000-create-notification-foundation')
  const statements = []
  const runner = { query: async (sql) => statements.push(sql) }
  const migration = new CreateNotificationFoundation1761990000000()
  await migration.up(runner)
  assert.match(statements[0], /UNIQUE \("event_key"\)/)
  assert.match(statements[0], /UNIQUE \("notification_id"\)/)
  await migration.down(runner)
  assert.equal(statements[1], 'DROP TABLE "email_deliveries"')
  assert.equal(statements[2], 'DROP TABLE "notifications"')
})
