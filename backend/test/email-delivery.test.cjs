require('reflect-metadata')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createServer } = require('node:http')
const { once } = require('node:events')
const { ConfigService } = require('@nestjs/config')
const { EmailWorkerService } = require('../dist/email/email-worker.service')
const { ResendEmailService, EmailSendError } = require('../dist/email/resend-email.service')
const { emailSettings, EMAIL_RETRY_WINDOW_MS, EMAIL_MAX_ATTEMPTS } = require('../dist/email/email-config')
const { notificationEmail } = require('../dist/email/email-template')
const { EmailDelivery } = require('../dist/notifications/entities/email-delivery.entity')
const { MealPlan } = require('../dist/meal-plans/entities/meal-plan.entity')
const { PatientProfile } = require('../dist/patients/entities/patient-profile.entity')
const { MealPlansService } = require('../dist/meal-plans/meal-plans.service')
const { todayDate, addCalendarDays } = require('../dist/meal-plans/meal-plan-schedule')

const deliveryId = '11111111-1111-4111-8111-111111111111'
const messageId = '22222222-2222-4222-8222-222222222222'
const notification = {
  id: messageId,
  type: 'missing_meal_logs',
  title: 'Meal log reminder',
  message: 'Please record yesterday’s meals.',
  relatedRecordType: 'meal_plan',
  relatedRecordId: messageId,
  eventDate: '2026-11-17',
  recipient: { role: 'patient' },
}
function config(extra = {}) {
  return new ConfigService(
    {
      EMAIL_ENABLED: 'true',
      RESEND_API_KEY: 're_synthetic_not_a_real_key',
      EMAIL_FROM: 'Demo <demo@example.com>',
      FRONTEND_URL: 'https://app.example.com',
      ...extra,
    },
    { skipProcessEnv: true },
  )
}
function row(extra = {}) {
  return {
    id: deliveryId,
    notificationId: messageId,
    notification: structuredClone(notification),
    recipientEmail: 'patient@example.com',
    status: 'pending',
    attemptCount: 0,
    nextAttemptAt: new Date(0),
    firstAttemptAt: null,
    requestPayload: null,
    processingStartedAt: null,
    ...extra,
  }
}
function harness(extra = {}, send = async () => messageId, settings = config()) {
  let stored = row(extra)
  const locks = []
  let sends = 0
  let rejectSuccessWrite = false
  const repository = {
    createQueryBuilder() {
      const query = {
        leftJoinAndSelect() {
          return this
        },
        leftJoin() {
          return this
        },
        addSelect() {
          return this
        },
        where() {
          return this
        },
        orderBy() {
          return this
        },
        addOrderBy() {
          return this
        },
        limit(value) {
          assert.equal(value, 1)
          return this
        },
        setLock(...args) {
          locks.push(args)
          return this
        },
        setOnLocked(mode) {
          assert.equal(mode, 'skip_locked')
          return this
        },
        async getOne() {
          const now = Date.now()
          const due = stored.status === 'pending' && stored.nextAttemptAt && stored.nextAttemptAt.getTime() <= now
          const stale =
            stored.status === 'processing' &&
            stored.processingStartedAt &&
            stored.processingStartedAt.getTime() <= now - 300000
          return due || stale ? structuredClone(stored) : null
        },
      }
      return query
    },
    async save(value) {
      stored = structuredClone(value)
      return value
    },
    async update(criteria, fields) {
      if (fields.status === 'sent' && rejectSuccessWrite) throw new Error('synthetic persistence failure')
      assert.equal(criteria.id, stored.id)
      if (criteria.status === stored.status && criteria.attemptCount === stored.attemptCount)
        Object.assign(stored, fields)
      return { affected: 1 }
    },
  }
  const source = {
    transaction: async (callback) =>
      callback({
        getRepository: (entity) => {
          assert.equal(entity, EmailDelivery)
          return repository
        },
      }),
    getRepository: () => repository,
  }
  const sender = {
    send: async (...args) => {
      sends++
      return send(...args)
    },
  }
  const worker = new EmailWorkerService(source, settings, sender)
  worker.logger = { warn() {}, log() {}, error() {} }
  return {
    worker,
    locks,
    get stored() {
      return stored
    },
    get sends() {
      return sends
    },
    failSuccessWrite() {
      rejectSuccessWrite = true
    },
  }
}

test('sending requires explicit enablement and complete settings', async () => {
  for (const settings of [
    config({ EMAIL_ENABLED: 'false' }),
    config({ RESEND_API_KEY: '' }),
    config({ EMAIL_FROM: '' }),
    config({ FRONTEND_URL: 'javascript:alert(1)' }),
    config({ EMAIL_FROM: 'x@example.com\r\nBcc: other@example.com' }),
  ]) {
    assert.equal(emailSettings(settings).ready, false)
    const h = harness({}, undefined, settings)
    await h.worker.run()
    assert.equal(h.sends, 0)
    assert.equal(h.stored.attemptCount, 0)
  }
})

test('templates escape HTML and link reminders to the actual calendar date', () => {
  const payload = notificationEmail(
    { ...notification, title: '<script>alert(1)</script>', message: '<img src=x onerror=alert(1)>' },
    'patient',
    'https://app.example.com',
    'demo@example.com',
    'patient@example.com',
  )
  assert.ok(payload.html.includes('&lt;script&gt;'))
  assert.ok(!payload.html.includes('<img'))
  assert.ok(payload.text.includes(`/patient/plans?planId=${messageId}&date=2026-11-17`))
  for (const [type, role, relatedRecordType, route] of [
    ['missing_weight_entry', 'patient', 'patient', '/patient/progress'],
    ['pending_adjustment_review', 'nutritionist', 'energy_proposal', '/nutritionist/adaptive-reviews'],
    ['pending_plan_review', 'nutritionist', 'meal_plan', `/nutritionist/meal-plans/${messageId}`],
    ['plan_approved', 'patient', 'meal_plan', '/patient/plans'],
  ])
    assert.ok(
      notificationEmail(
        { ...notification, type, relatedRecordType },
        role,
        'https://app.example.com',
        'demo@example.com',
        'patient@example.com',
      ).text.includes(route),
    )
})

test('successful send records provider acceptance and subsequent runs skip it', async () => {
  const h = harness()
  await h.worker.run()
  await h.worker.run()
  assert.equal(h.sends, 1)
  assert.equal(h.stored.status, 'sent')
  assert.equal(h.stored.providerMessageId, messageId)
  assert.ok(h.stored.sentAt instanceof Date)
  assert.equal(h.stored.deliveredAt, undefined, 'provider acceptance is not inbox delivery')
  assert.deepEqual(h.locks[0], ['pessimistic_write', undefined, ['delivery']])
})

test('temporary failure schedules a delayed retry; permanent failure stops', async () => {
  for (const retryable of [true, false]) {
    const h = harness({}, async () => {
      throw new EmailSendError('RESEND_HTTP_503', retryable)
    })
    await h.worker.run()
    assert.equal(h.sends, 1)
    assert.equal(h.stored.status, retryable ? 'pending' : 'failed')
    assert.equal(h.stored.attemptCount, 1)
    assert.equal(h.stored.lastError, 'RESEND_HTTP_503')
    if (retryable) assert.ok(h.stored.nextAttemptAt.getTime() >= Date.now() + 299000)
    else assert.equal(h.stored.nextAttemptAt, null)
  }
})

test('rate limits respect Retry-After and attempt limit is bounded', async () => {
  const h = harness({}, async () => {
    throw new EmailSendError('RESEND_HTTP_429', true, 900000)
  })
  await h.worker.run()
  assert.ok(h.stored.nextAttemptAt.getTime() >= Date.now() + 899000)
  const last = harness(
    {
      attemptCount: EMAIL_MAX_ATTEMPTS - 1,
      firstAttemptAt: new Date(),
      requestPayload: {
        from: 'demo@example.com',
        to: ['patient@example.com'],
        subject: 'test',
        html: 'test',
        text: 'test',
      },
    },
    async () => {
      throw new EmailSendError('RESEND_HTTP_503', true)
    },
  )
  await last.worker.run()
  assert.equal(last.stored.status, 'failed')
  assert.equal(last.stored.attemptCount, EMAIL_MAX_ATTEMPTS)
})

test('worker restarts reuse the exact frozen payload and stable delivery key', async () => {
  const calls = []
  const payload = notificationEmail(
    notification,
    'patient',
    'https://old.example.com',
    'old@example.com',
    'patient@example.com',
  )
  const h = harness(
    {
      status: 'processing',
      attemptCount: 1,
      firstAttemptAt: new Date(Date.now() - 600000),
      processingStartedAt: new Date(Date.now() - 600000),
      requestPayload: payload,
    },
    async (...args) => {
      calls.push(args)
      return messageId
    },
  )
  await h.worker.run()
  assert.deepEqual(calls[0], [payload, deliveryId])
  assert.equal(h.stored.status, 'sent')
  assert.equal(h.stored.attemptCount, 2)
})

test('old ambiguous attempts fail for review rather than send outside the idempotency window', async () => {
  const h = harness({
    status: 'processing',
    attemptCount: 1,
    firstAttemptAt: new Date(Date.now() - EMAIL_RETRY_WINDOW_MS - 1),
    processingStartedAt: new Date(0),
    requestPayload: { to: ['patient@example.com'] },
  })
  await h.worker.run()
  assert.equal(h.sends, 0)
  assert.equal(h.stored.status, 'failed')
  assert.equal(h.stored.lastError, 'RETRY_WINDOW_EXPIRED_REVIEW_BEFORE_RESENDING')
})

test('acceptance followed by a failed database write leaves a recoverable lease', async () => {
  const h = harness()
  h.failSuccessWrite()
  await h.worker.run()
  assert.equal(h.sends, 1)
  assert.equal(h.stored.status, 'processing')
  assert.ok(h.stored.firstAttemptAt)
  assert.ok(h.stored.requestPayload)
  await h.worker.run()
  assert.equal(h.sends, 1, 'unexpired lease cannot be claimed again')
})

test('overlapping runs in the same worker do not send twice', async () => {
  let release
  const gate = new Promise((resolve) => {
    release = resolve
  })
  const h = harness({}, async () => {
    await gate
    return messageId
  })
  const first = h.worker.run()
  await new Promise(setImmediate)
  await h.worker.run()
  release()
  await first
  assert.equal(h.sends, 1)
})

test('delivery uses its database recipient even if an obsolete override exists', async () => {
  const h = harness({}, undefined, config({ EMAIL_TEST_RECIPIENT: 'tester@example.com' }))
  await h.worker.run()
  assert.deepEqual(h.stored.requestPayload.to, ['patient@example.com'])
  assert.equal(h.stored.recipientEmail, 'patient@example.com')
})

test('old overridden snapshots stop for review without changing an idempotent request', async () => {
  const payload = notificationEmail(
    notification,
    'patient',
    'https://app.example.com',
    'demo@example.com',
    'old-test@example.com',
  )
  const h = harness({ attemptCount: 1, firstAttemptAt: new Date(), requestPayload: payload })
  await h.worker.run()
  assert.equal(h.sends, 0)
  assert.equal(h.stored.status, 'failed')
  assert.equal(h.stored.lastError, 'RECIPIENT_SNAPSHOT_MISMATCH_REVIEW_REQUIRED')
  assert.deepEqual(h.stored.requestPayload, payload)
})

test('claim generates a single-row PostgreSQL lock query and maps the retry snapshot columns', async () => {
  const { DataSource } = require('typeorm')
  const { User } = require('../dist/users/entities/user.entity')
  const { Notification } = require('../dist/notifications/entities/notification.entity')
  const source = new DataSource({ type: 'postgres', entities: [User, Notification, EmailDelivery] })
  await source.buildMetadatas()
  let sql
  const repository = source.getRepository(EmailDelivery)
  const create = repository.createQueryBuilder.bind(repository)
  repository.createQueryBuilder = (...args) => {
    const query = create(...args)
    query.getOne = async () => {
      sql = query.getQuery()
      return null
    }
    return query
  }
  const worker = new EmailWorkerService(
    { transaction: async (callback) => callback({ getRepository: () => repository }) },
    config(),
    {},
  )
  await worker.claim(new Date())
  assert.match(sql, /LIMIT 1 FOR UPDATE OF delivery SKIP LOCKED/)
  assert.match(sql, /"delivery"\."next_attempt_at"/)
  assert.match(sql, /"delivery"\."processing_started_at"/)
  assert.ok(!sql.includes('password_hash'))
  const metadata = source.getMetadata(EmailDelivery)
  assert.equal(metadata.findColumnWithPropertyName('requestPayload').type, 'jsonb')
  assert.equal(metadata.findColumnWithPropertyName('firstAttemptAt').databaseName, 'first_attempt_at')
})

test('Resend client exercises real HTTP serialization, status handling, timeout and idempotency', async () => {
  const requests = []
  let mode = 'success'
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    requests.push({ path: req.url, headers: req.headers, body: JSON.parse(body) })
    if (mode === 'timeout') return
    const statuses = {
      success: 200,
      transient: 503,
      permanent: 403,
      limited: 429,
      conflict: 409,
      concurrent: 409,
      malformed: 200,
    }
    res.writeHead(statuses[mode], { 'content-type': 'application/json', 'retry-after': '90' })
    res.end(
      mode === 'success'
        ? JSON.stringify({ id: messageId })
        : mode === 'malformed'
          ? 'not json'
          : JSON.stringify({
              name: mode === 'concurrent' ? 'concurrent_idempotent_requests' : 'validation_error',
              message: 'Do not persist synthetic recipient details',
            }),
    )
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const sender = new ResendEmailService(config())
    sender.endpoint = `http://127.0.0.1:${server.address().port}/emails`
    const payload = notificationEmail(
      notification,
      'patient',
      'https://app.example.com',
      'demo@example.com',
      'patient@example.com',
    )
    assert.equal(await sender.send(payload, deliveryId), messageId)
    assert.deepEqual(requests[0].body, payload)
    assert.equal(requests[0].headers['idempotency-key'], `notification/${deliveryId}`)
    assert.equal(requests[0].headers.authorization, 'Bearer re_synthetic_not_a_real_key')
    assert.equal(requests[0].path, '/emails')
    for (const [nextMode, retryable] of [
      ['transient', true],
      ['permanent', false],
      ['limited', true],
      ['conflict', false],
      ['concurrent', true],
      ['malformed', true],
      ['timeout', true],
    ]) {
      mode = nextMode
      const client = mode === 'timeout' ? new ResendEmailService(config({ EMAIL_TIMEOUT_MS: '100' })) : sender
      client.endpoint = sender.endpoint
      await assert.rejects(client.send(payload, deliveryId), (error) => {
        assert.ok(error instanceof EmailSendError)
        assert.equal(error.retryable, retryable)
        assert.ok(!error.message.includes('recipient details'))
        if (mode === 'limited') assert.equal(error.retryAfterMs, 90000)
        return true
      })
    }
    assert.ok(requests.every((request) => request.headers['idempotency-key'] === `notification/${deliveryId}`))
  } finally {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
})

function approvalHarness(status = 'validated', future = false, notificationFails = false) {
  let plan = {
    id: messageId,
    patientProfile: { id: 'synthetic-profile' },
    status,
    startDate: addCalendarDays(todayDate(), future ? 1 : 0),
    effectiveUntil: addCalendarDays(todayDate(), 7),
  }
  const alerts = []
  let passedManager
  const source = {
    transaction: async (callback) => {
      let saved
      let queued
      const manager = {
        getRepository: (entity) =>
          entity === MealPlan
            ? {
                findOne: async () => structuredClone(plan),
                find: async () => [],
                save: async (row) => {
                  saved = structuredClone(row)
                  return row
                },
              }
            : entity === PatientProfile
              ? { findOneOrFail: async () => ({ user: { id: 'synthetic-patient-user' } }) }
              : assert.fail('Unexpected entity'),
      }
      const notifications = {
        create: async (input, transaction) => {
          assert.equal(transaction, manager)
          if (notificationFails) throw new Error('synthetic queue error')
          queued = input
        },
      }
      passedManager = notifications
      await callback(manager)
      if (saved) plan = saved
      if (queued) alerts.push(queued)
    },
  }
  const service = new MealPlansService(
    source,
    {},
    {},
    {},
    {},
    { record: async () => {} },
    { create: (...args) => passedManager.create(...args) },
  )
  service.findOneForNutritionist = async () => plan
  return {
    service,
    alerts,
    get plan() {
      return plan
    },
  }
}

test('approval queues the patient announcement in the same transaction for active and scheduled plans', async () => {
  for (const future of [false, true]) {
    const h = approvalHarness('validated', future)
    await h.service.approve(messageId, 'synthetic-nutritionist')
    assert.equal(h.plan.status, future ? 'approved' : 'active')
    assert.equal(h.alerts.length, 1)
    assert.equal(h.alerts[0].type, 'plan_approved')
    assert.equal(h.alerts[0].recipientUserId, 'synthetic-patient-user')
    assert.equal(h.alerts[0].relatedRecordId, messageId)
    await assert.rejects(h.service.approve(messageId, 'synthetic-nutritionist'))
    assert.equal(h.alerts.length, 1)
  }
})

test('invalid approval cannot announce a plan, and queue failures roll back approval', async () => {
  const invalid = approvalHarness('draft')
  await assert.rejects(invalid.service.approve(messageId, 'synthetic-nutritionist'))
  assert.equal(invalid.alerts.length, 0)
  const failure = approvalHarness('validated', false, true)
  await assert.rejects(failure.service.approve(messageId, 'synthetic-nutritionist'))
  assert.equal(failure.plan.status, 'validated')
  assert.equal(failure.alerts.length, 0)
})
