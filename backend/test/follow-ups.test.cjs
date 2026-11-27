require('reflect-metadata')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { assessProgress } = require('../dist/follow-ups/progress-rule')
const { FollowUpsService } = require('../dist/follow-ups/follow-ups.service')
const { FollowUpsController } = require('../dist/follow-ups/follow-ups.controller')
const { MonitoringRecord } = require('../dist/follow-ups/entities/monitoring-record.entity')
const { ProgressSettings } = require('../dist/follow-ups/entities/progress-settings.entity')
const { PatientProfile } = require('../dist/patients/entities/patient-profile.entity')
const { notificationEventKey } = require('../dist/notifications/notification-event-key')
const { notificationEmail } = require('../dist/email/email-template')
const {
  ReportDifficultyDto,
  CreateFollowUpDto,
  UpdateProgressSettingsDto,
} = require('../dist/follow-ups/follow-up.dto')
const { validate } = require('class-validator')
const { plainToInstance } = require('class-transformer')
const { addCalendarDays } = require('../dist/meal-plans/meal-plan-schedule')
const today = '2026-11-20'
function progress() {
  return {
    today,
    settings: { expectedWeeklyChange: -0.5, tolerance: 0.1 },
    plan: {
      id: randomUUID(),
      startDate: '2026-11-01',
      effectiveUntil: '2026-12-31',
      isRecurring: true,
      numberOfDays: 1,
      days: [{ dayNumber: 1, meals: [{ id: 'breakfast' }, { id: 'dinner' }] }],
    },
    weights: ['2026-11-05', '2026-11-12', '2026-11-19'].map((recordedDate) => ({ recordedDate, weightKg: 70 })),
    completedMeals: Array.from({ length: 14 }, (_, index) => addCalendarDays('2026-11-19', -index)).flatMap(
      (actualDate) => ['breakfast', 'dinner'].map((mealId) => ({ actualDate, mealId })),
    ),
  }
}
test('two consecutive weekly deviations produce evidence, without changing inputs or targets', () => {
  const input = progress(),
    before = structuredClone(input)
  const result = assessProgress(input)
  assert.equal(result.outcome, 'review')
  assert.deepEqual(result.evidence.weeklyTrendsKg, [0, 0])
  assert.equal(result.evidence.dayCompleteness, 1)
  assert.equal(result.evidence.expectedWeeklyChange, -0.5)
  assert.deepEqual(input, before)
})
test('one divergent week is not a sustained difference; matching trends do not alert', () => {
  for (const weights of [
    [70, 70, 69.5],
    [70, 69.5, 69],
  ]) {
    const input = progress()
    input.weights.forEach((row, index) => (row.weightKg = weights[index]))
    assert.equal(assessProgress(input).outcome, 'within_range')
  }
})
test('flags both above and below expectation; tolerance boundary is accepted', () => {
  const input = progress()
  input.weights.forEach((row, index) => (row.weightKg = 70 - index))
  assert.equal(assessProgress(input).outcome, 'review')
  input.settings = { expectedWeeklyChange: -1, tolerance: 0.1 }
  assert.equal(assessProgress(input).outcome, 'within_range')
  input.settings = { expectedWeeklyChange: 0, tolerance: 1 }
  assert.equal(assessProgress(input).outcome, 'within_range')
})
test('unconfigured/disabled rules, missing plans, short and sparse weights defer', () => {
  for (const update of [
    { settings: null },
    { settings: { expectedWeeklyChange: null, tolerance: 0.1 } },
    { plan: null },
    { weights: [] },
    { weights: [{ recordedDate: '2026-11-19', weightKg: 70 }] },
  ]) {
    assert.equal(assessProgress({ ...progress(), ...update }).outcome, 'deferred')
  }
  const sparse = progress()
  sparse.weights.splice(1, 1)
  assert.equal(assessProgress(sparse).outcome, 'deferred')
  const short = progress()
  short.plan.startDate = '2026-11-10'
  assert.equal(assessProgress(short).outcome, 'deferred')
})
test('12/14 completed days pass; 11/14 and partial days defer without non-adherence labels', () => {
  for (const days of [12, 11]) {
    const input = progress()
    input.completedMeals = input.completedMeals.slice(0, days * 2)
    assert.equal(assessProgress(input).outcome, days === 12 ? 'review' : 'deferred')
  }
  const partial = progress()
  partial.completedMeals = partial.completedMeals.filter((row) => row.mealId === 'breakfast')
  const result = assessProgress(partial)
  assert.equal(result.outcome, 'deferred')
  assert.equal(result.evidence.completeDays, 0)
})
test('inconsistent weights cannot create a progress alert', () => {
  const input = progress()
  input.weights[1].weightKg = 78
  assert.equal(assessProgress(input).outcome, 'deferred')
})

function harness() {
  const patientId = randomUUID(),
    owner = randomUUID(),
    patientUser = randomUUID()
  const profile = { id: patientId, nutritionist: { id: owner } }
  let rows = [],
    alerts = [],
    audits = [],
    settings = null
  let failNotify = false
  const manager = {
    getRepository(entity) {
      if (entity === PatientProfile)
        return {
          findOne: async ({ where }) =>
            (where.id === patientId && where.nutritionist?.id === owner) || where.user?.id === patientUser
              ? profile
              : null,
        }
      if (entity === ProgressSettings)
        return {
          create: (fields) => ({ ...fields }),
          save: async (row) => {
            settings = { ...row, updatedAt: new Date() }
            return settings
          },
          find: async () => (settings ? [{ ...settings, patient: profile }] : []),
          findOneBy: async () => settings,
        }
      assert.equal(entity, MonitoringRecord)
      return {
        create: (fields) => ({
          id: randomUUID(),
          category: null,
          note: null,
          dueDate: null,
          evidence: null,
          reviewNote: null,
          reviewedAt: null,
          createdAt: new Date(today + 'T12:00:00Z'),
          ...fields,
        }),
        save: async (row) => {
          const index = rows.findIndex((entry) => entry.id === row.id)
          if (index < 0) rows.push(structuredClone(row))
          else rows[index] = structuredClone(row)
          return row
        },
        find: async (options) =>
          rows
            .filter((row) =>
              Object.entries(options.where).every(([key, value]) =>
                key === 'dueDate' ? row.dueDate < today : row[key] === value,
              ),
            )
            .map((row) => ({ ...structuredClone(row), ...(options.relations ? { patient: profile } : {}) })),
        findOne: async ({ where, lock }) => {
          if (lock) assert.equal(lock.mode, 'pessimistic_write')
          return structuredClone(
            rows.find((row) => Object.entries(where).every(([key, value]) => row[key] === value)) || null,
          )
        },
      }
    },
  }
  const source = {
    manager,
    getRepository: manager.getRepository,
    transaction: async (callback) => {
      const before = structuredClone({ rows, alerts, audits, settings })
      try {
        return await callback(manager)
      } catch (error) {
        ;({ rows, alerts, audits, settings } = before)
        throw error
      }
    },
  }
  const notifications = {
    create: async (input, transaction) => {
      assert.equal(transaction, manager)
      if (failNotify) throw Error('Synthetic failure')
      const key = notificationEventKey(input)
      if (alerts.some((entry) => entry.key === key)) return { created: false }
      alerts.push({ key, ...input })
      return { created: true }
    },
  }
  const service = new FollowUpsService(source, notifications, {
    record: async (transaction, input) => {
      assert.equal(transaction, manager)
      audits.push(input)
    },
  })
  return {
    service,
    manager,
    patientId,
    owner,
    patientUser,
    get rows() {
      return rows
    },
    get alerts() {
      return alerts
    },
    get audits() {
      return audits
    },
    fail() {
      failNotify = true
    },
  }
}
test('patient reporting creates an audited record and generic alert; same-day reports remain individually visible', async () => {
  const h = harness()
  await h.service.report(h.patientUser, { category: 'hunger', note: 'Synthetic hunger detail' })
  await h.service.report(h.patientUser, { category: 'food_unavailable', note: 'Synthetic food detail' })
  assert.equal(h.rows.length, 2)
  assert.equal(h.alerts.length, 1)
  assert.equal(h.alerts[0].recipientUserId, h.owner)
  assert.ok(!h.alerts[0].message.includes('Synthetic'))
  h.rows[0].summary = {
    summary: 'For nutritionist review only',
    suggestedNextSteps: ['Review report'],
    source: 'fallback',
    generatedAt: new Date().toISOString(),
  }
  const reports = await h.service.myReports(h.patientUser)
  assert.equal(reports.length, 2)
  assert.equal(reports[0].reviewedBy, undefined)
  assert.ok(reports.every((report) => report.summary === undefined))
  assert.equal(h.audits.length, 2)
})
test('foreign patients and nutritionists cannot read, schedule, configure or review records', async () => {
  const h = harness(),
    foreign = randomUUID()
  await assert.rejects(h.service.myReports(foreign), /Patient not found/)
  await assert.rejects(h.service.overview(h.patientId, foreign), /Patient not found/)
  await assert.rejects(h.service.schedule(h.patientId, foreign, { dueDate: today }), /Patient not found/)
  await assert.rejects(
    h.service.configure(h.patientId, foreign, { expectedWeeklyChange: 0, tolerance: 0.1 }),
    /Patient not found/,
  )
  await assert.rejects(h.service.review(h.patientId, randomUUID(), foreign), /Patient not found/)
  assert.equal(h.rows.length, 0)
})
test('difficulty reviews and follow-up completion are authorized, audited and cannot repeat', async () => {
  const h = harness()
  const report = await h.service.report(h.patientUser, { category: 'other', note: 'Synthetic report' })
  const reviewed = await h.service.review(h.patientId, report.id, h.owner, 'Reviewed together')
  assert.equal(reviewed.status, 'reviewed')
  assert.equal(reviewed.reviewedBy, h.owner)
  assert.equal((await h.service.myReports(h.patientUser))[0].reviewNote, 'Reviewed together')
  await assert.rejects(h.service.review(h.patientId, report.id, h.owner), /already/)
  const follow = await h.service.schedule(h.patientId, h.owner, { dueDate: '2026-11-19', note: 'Synthetic follow-up' })
  assert.equal((await h.service.review(h.patientId, follow.id, h.owner)).status, 'completed')
  assert.equal(h.audits.length, 4)
})
test('notification failures roll back patient report and audit together', async () => {
  const h = harness()
  h.fail()
  await assert.rejects(h.service.report(h.patientUser, { category: 'other', note: 'Synthetic' }))
  assert.equal(h.rows.length, 0)
  assert.equal(h.audits.length, 0)
})
test('overdue follow-ups notify once, not on due date; completed follow-ups stop emitting', async () => {
  const h = harness()
  const row = await h.service.schedule(h.patientId, h.owner, { dueDate: '2026-11-19' })
  await h.service.schedule(h.patientId, h.owner, { dueDate: today })
  await h.service.schedule(h.patientId, h.owner, { dueDate: '2026-11-21' })
  assert.deepEqual(await h.service.monitor(h.manager, today), { created: 1, duplicates: 0 })
  assert.deepEqual(await h.service.monitor(h.manager, today), { created: 0, duplicates: 1 })
  await h.service.review(h.patientId, row.id, h.owner)
  assert.deepEqual(await h.service.monitor(h.manager, today), { created: 0, duplicates: 0 })
})
test('progress case is stored once while open, then cooldown prevents immediate re-alert', async () => {
  const h = harness()
  await h.service.configure(h.patientId, h.owner, { expectedWeeklyChange: -0.5, tolerance: 0.1 })
  h.service.assessment = async () => assessProgress(progress())
  await h.service.monitor(h.manager, today)
  await h.service.monitor(h.manager, today)
  assert.equal(h.rows.length, 1)
  assert.equal(h.alerts.length, 1)
  assert.equal(h.rows[0].evidence.completeDays, 14)
  await h.service.review(h.patientId, h.rows[0].id, h.owner)
  await h.service.monitor(h.manager, today)
  assert.equal(h.rows.length, 1)
  await h.service.configure(h.patientId, h.owner, { expectedWeeklyChange: null, tolerance: 0.1 })
  await h.service.monitor(h.manager, '2026-12-01')
  assert.equal(h.rows.length, 1)
})
test('DTOs reject blank notes, invalid categories/dates, missing expectations and bad tolerances', async () => {
  for (const [Dto, input] of [
    [ReportDifficultyDto, { category: 'other', note: ' ' }],
    [ReportDifficultyDto, { category: 'invalid', note: 'text' }],
    [CreateFollowUpDto, { dueDate: '2026-02-30' }],
    [UpdateProgressSettingsDto, { tolerance: 0.1 }],
    [UpdateProgressSettingsDto, { expectedWeeklyChange: 0, tolerance: 0 }],
  ])
    assert.ok((await validate(plainToInstance(Dto, input))).length > 0)
  assert.equal(
    (await validate(plainToInstance(UpdateProgressSettingsDto, { expectedWeeklyChange: null, tolerance: 0.1 }))).length,
    0,
  )
})
test('routes restrict reporting to patients and monitoring control to nutritionists', () => {
  for (const method of ['mine', 'report'])
    assert.deepEqual(Reflect.getMetadata('roles', FollowUpsController.prototype[method]), ['patient'])
  for (const method of ['overview', 'schedule', 'configure', 'review'])
    assert.deepEqual(Reflect.getMetadata('roles', FollowUpsController.prototype[method]), ['nutritionist'])
})
test('email monitoring links open the authorized patient monitoring tab without private report notes', () => {
  for (const type of ['patient_difficulty', 'follow_up_overdue', 'progress_difference']) {
    const mail = notificationEmail(
      {
        type,
        title: 'Review requested',
        message: 'Open the app for details',
        relatedRecordType: 'patient',
        relatedRecordId: 'synthetic-patient',
      },
      'nutritionist',
      'https://app.example.com',
      'demo@example.com',
      'nutritionist@example.com',
    )
    assert.ok(mail.text.includes('/nutritionist/patients/synthetic-patient?tab=monitoring'))
  }
})

test('application entity metadata includes both monitoring tables and the migration enforces valid states', async () => {
  const { DataSource } = require('typeorm')
  const { dataSourceOptions } = require('../dist/database/data-source')
  const source = new DataSource({ ...dataSourceOptions, migrations: [] })
  await source.buildMetadatas()
  const record = source.getMetadata(MonitoringRecord)
  assert.equal(record.tableName, 'patient_monitoring_records')
  assert.equal(record.columns.filter((column) => column.databaseName === 'patient_id').length, 1)
  assert.equal(source.getMetadata(ProgressSettings).primaryColumns[0].databaseName, 'patient_id')
  const {
    CreateFollowUpMonitoring1795132800000,
  } = require('../dist/database/migrations/1795132800000-create-follow-up-monitoring')
  const statements = []
  const runner = { query: async (sql) => statements.push(sql) }
  const migration = new CreateFollowUpMonitoring1795132800000()
  await migration.up(runner)
  await migration.down(runner)
  assert.match(statements[0], /REFERENCES patient_profiles\(id\)/)
  assert.match(statements[0], /status IN \('open','completed'\)/)
  assert.match(statements[0], /status IN \('open','reviewed'\)/)
})
