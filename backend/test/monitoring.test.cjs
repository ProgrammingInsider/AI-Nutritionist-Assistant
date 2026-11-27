require('reflect-metadata')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { collectMonitoringAlerts } = require('../dist/monitoring/monitoring-rules')
const { MonitoringService, MONITORING_LOCK_KEY } = require('../dist/monitoring/monitoring.service')
const { MonitoringRun } = require('../dist/monitoring/entities/monitoring-run.entity')
const { monitoringDate, MONITORING_CRON } = require('../dist/monitoring/monitoring-config')
const { NotificationType } = require('../dist/notifications/notification-types')
const { notificationEventKey } = require('../dist/notifications/notification-event-key')
const { scheduledDayNumber } = require('../dist/meal-plans/meal-plan-schedule')
const today = '2026-11-17'
const patient = { id: '11111111-1111-4111-8111-111111111111', user: { id: '22222222-2222-4222-8222-222222222222' } }
const owner = { id: '33333333-3333-4333-8333-333333333333' }
function makePlan(extra = {}) {
  return {
    id: randomUUID(),
    status: 'active',
    startDate: '2026-11-01',
    effectiveUntil: '2026-12-31',
    isRecurring: true,
    numberOfDays: 7,
    patientProfile: patient,
    nutritionist: owner,
    days: Array.from({ length: 7 }, (_, index) => ({ dayNumber: index + 1, meals: [{ id: `meal-${index + 1}` }] })),
    ...extra,
  }
}
function snapshot(plan = makePlan()) {
  const yesterdayMeal = plan.days[scheduledDayNumber(plan, '2026-11-16') - 1]?.meals[0]?.id
  return {
    activePlans: [plan],
    pendingPlans: [],
    pendingProposals: [],
    loggedMeals: new Set([`${plan.id}:${yesterdayMeal}`]),
    latestWeights: new Map([[patient.id, today]]),
  }
}
const alertsOf = (s, type) => collectMonitoringAlerts(s, today).alerts.filter((alert) => alert.type === type)

test('fully recorded days do not create missing-meal reminders', () => {
  const s = snapshot()
  assert.equal(alertsOf(s, NotificationType.MissingMealLogs).length, 0)
  s.loggedMeals.clear()
  const [reminder] = alertsOf(s, NotificationType.MissingMealLogs)
  assert.equal(reminder.eventDate, '2026-11-16')
  assert.equal(reminder.recipientUserId, patient.user.id)
  assert.equal(reminder.relatedRecordId, s.activePlans[0].id)
  assert.ok(!reminder.message.includes('non-adherence'))
})

test('one missing meal prompts a reminder even when other meals are recorded', () => {
  const s = snapshot()
  s.activePlans[0].days[1].meals.push({ id: 'second-meal' })
  assert.equal(alertsOf(s, NotificationType.MissingMealLogs).length, 1)
  s.loggedMeals.add(`${s.activePlans[0].id}:second-meal`)
  assert.equal(alertsOf(s, NotificationType.MissingMealLogs).length, 0)
})

test('new plans never request logs for dates before the plan started', () => {
  const plan = makePlan({ startDate: today })
  const s = {
    activePlans: [plan],
    pendingPlans: [],
    pendingProposals: [],
    loggedMeals: new Set(),
    latestWeights: new Map(),
  }
  assert.equal(alertsOf(s, NotificationType.MissingMealLogs).length, 0)
  assert.equal(alertsOf(s, NotificationType.MissingWeightEntry).length, 0)
})

test('inactive, future and expired schedules generate no patient reminders', () => {
  for (const extra of [{ status: 'deactivated' }, { startDate: '2026-11-18' }, { effectiveUntil: '2026-11-16' }]) {
    const s = {
      activePlans: [makePlan(extra)],
      pendingPlans: [],
      pendingProposals: [],
      loggedMeals: new Set(),
      latestWeights: new Map(),
    }
    assert.equal(collectMonitoringAlerts(s, today).alerts.length, 0)
  }
})

test('weights exactly seven days old are accepted; older or absent entries trigger reminders', () => {
  const s = snapshot()
  s.latestWeights.set(patient.id, '2026-11-10')
  assert.equal(alertsOf(s, NotificationType.MissingWeightEntry).length, 0)
  s.latestWeights.set(patient.id, '2026-11-09')
  assert.equal(alertsOf(s, NotificationType.MissingWeightEntry).length, 1)
  s.latestWeights.clear()
  assert.equal(alertsOf(s, NotificationType.MissingWeightEntry).length, 1)
})

test('expiry notices use the end date and go to the plan-owning nutritionist', () => {
  for (const end of ['2026-11-17', '2026-11-20']) {
    const s = snapshot(makePlan({ effectiveUntil: end }))
    const [alert] = alertsOf(s, NotificationType.PlanExpiring)
    assert.equal(alert.eventDate, end)
    assert.equal(alert.recipientUserId, owner.id)
  }
  assert.equal(alertsOf(snapshot(makePlan({ effectiveUntil: '2026-11-21' })), NotificationType.PlanExpiring).length, 0)
})

test('pending reviews are sent once per plan/proposal to their nutritionist', () => {
  const s = snapshot()
  s.pendingPlans = [
    makePlan({ status: 'validated' }),
    makePlan({ status: 'draft' }),
    makePlan({ status: 'validated', effectiveUntil: '2026-11-16' }),
  ]
  s.pendingProposals = [{ id: randomUUID(), nutritionist: owner, patientProfile: { id: patient.id } }]
  const alerts = collectMonitoringAlerts(s, today).alerts
  assert.equal(alerts.filter((alert) => alert.type === NotificationType.PendingPlanReview).length, 1)
  assert.equal(alerts.filter((alert) => alert.type === NotificationType.PendingAdjustmentReview).length, 1)
  assert.ok(alerts.every((alert) => alert.recipientUserId === owner.id))
  assert.ok(alerts.every((alert) => alert.eventDate === undefined))
})

test('timezone conversion handles calendar-day and year boundaries', () => {
  const instant = new Date('2026-12-31T23:30:00Z')
  assert.equal(monitoringDate(instant, 'UTC'), '2026-12-31')
  assert.equal(monitoringDate(instant, 'Africa/Nairobi'), '2027-01-01')
})

function runHarness(s) {
  const runs = new Map(),
    keys = new Set(),
    logs = []
  let locked = false,
    fail = false,
    gate = null
  const repo = {
    create: (row) => row,
    save: async (row) => {
      const saved = { id: randomUUID(), ...row }
      runs.set(saved.id, saved)
      return saved
    },
    update: async (id, patch) => Object.assign(runs.get(id), patch),
  }
  const source = {
    transaction: async (callback) => {
      let ownsLock = false
      const stagedKeys = new Set(),
        patches = []
      const manager = {
        queryRunner: { isTransactionActive: true },
        stagedKeys,
        query: async (sql, params) => {
          assert.match(sql, /pg_try_advisory_xact_lock/)
          assert.deepEqual(params, [MONITORING_LOCK_KEY])
          if (locked) return [{ acquired: false }]
          locked = true
          ownsLock = true
          return [{ acquired: true }]
        },
        getRepository: (entity) => {
          assert.equal(entity, MonitoringRun)
          return { update: async (id, patch) => patches.push([id, patch]) }
        },
      }
      try {
        const result = await callback(manager)
        for (const key of stagedKeys) keys.add(key)
        for (const [id, patch] of patches) await repo.update(id, patch)
        return result
      } finally {
        if (ownsLock) locked = false
      }
    },
  }
  const service = new MonitoringService(
    source,
    repo,
    {
      create: async (alert, manager) => {
        if (gate) await gate()
        if (fail)
          throw Object.assign(Error('Private synthetic patient details must not be logged'), {
            code: 'SIMULATED_FAILURE',
          })
        const key = notificationEventKey(alert)
        if (keys.has(key) || manager.stagedKeys.has(key)) return { created: false }
        manager.stagedKeys.add(key)
        return { created: true }
      },
    },
    { monitor: async () => ({ created: 0, duplicates: 0 }) },
  )
  service.loadSnapshot = async () => s
  service.logger = { log: (message) => logs.push(message), error: (message) => logs.push(message) }
  return {
    service,
    runs,
    keys,
    logs,
    setFailure: (value) => {
      fail = value
    },
    setGate: (value) => {
      gate = value
    },
  }
}

test('repeated scheduled runs persist counts and do not duplicate notifications', async () => {
  const s = snapshot()
  s.loggedMeals.clear()
  const h = runHarness(s)
  const first = await h.service.run(new Date('2026-11-17T12:00:00Z'))
  const second = await h.service.run(new Date('2026-11-17T12:01:00Z'))
  assert.equal(first.notificationsCreated, 1)
  assert.equal(second.notificationsCreated, 0)
  assert.equal(second.duplicatesSkipped, 1)
  assert.equal(h.keys.size, 1)
  assert.equal(h.runs.size, 2)
  assert.ok([...h.runs.values()].every((run) => run.status === 'completed' && run.finishedAt))
})

test('overlapping workers record a skipped run while only one processes alerts', async () => {
  const s = snapshot()
  s.loggedMeals.clear()
  const h = runHarness(s)
  let release, entered
  const waiting = new Promise((resolve) => {
    release = resolve
  })
  const processing = new Promise((resolve) => {
    entered = resolve
  })
  h.setGate(async () => {
    entered()
    await waiting
  })
  const first = h.service.run(new Date('2026-11-17T12:00:00Z'))
  await processing
  const overlapping = await h.service.run(new Date('2026-11-17T12:01:00Z'))
  assert.equal(overlapping.status, 'skipped')
  release()
  assert.equal((await first).status, 'completed')
  assert.equal(h.keys.size, 1)
})

test('a failed run rolls back alerts and records a sanitized failure', async () => {
  const s = snapshot()
  s.loggedMeals.clear()
  const h = runHarness(s)
  h.setFailure(true)
  const failed = await h.service.run(new Date('2026-11-17T12:00:00Z'))
  assert.equal(failed.status, 'failed')
  assert.equal(h.keys.size, 0)
  assert.equal(h.runs.get(failed.id).errorCode, 'SIMULATED_FAILURE')
  assert.equal(h.runs.get(failed.id).notificationsCreated, 0)
  assert.ok(!h.logs.join(' ').includes('Private synthetic patient'))
  h.setFailure(false)
  assert.equal((await h.service.run(new Date('2026-11-17T12:01:00Z'))).notificationsCreated, 1)
})

test('cron is registered with the configured expression, without a new endpoint', () => {
  const options = Reflect.getMetadata('SCHEDULE_CRON_OPTIONS', MonitoringService.prototype.runScheduled)
  assert.equal(options.cronTime, MONITORING_CRON)
  assert.equal(
    Reflect.getMetadata('SCHEDULER_NAME', MonitoringService.prototype.runScheduled),
    'notification-monitoring',
  )
})

test('reminders get new daily keys while pending-review and expiry events retain their identity', () => {
  const s = snapshot(makePlan({ effectiveUntil: '2026-11-20' }))
  s.loggedMeals.clear()
  s.latestWeights.clear()
  s.pendingPlans = [makePlan({ status: 'validated' })]
  s.pendingProposals = [{ id: randomUUID(), nutritionist: owner, patientProfile: { id: patient.id } }]
  const first = new Set(collectMonitoringAlerts(s, today).alerts.map(notificationEventKey))
  const next = collectMonitoringAlerts(s, '2026-11-18').alerts.map(notificationEventKey)
  assert.equal(first.size, 5)
  assert.equal(next.filter((key) => first.has(key)).length, 3)
})

test('alerts reference the intended patient and the correct owning nutritionist', () => {
  const otherPatient = { id: randomUUID(), user: { id: randomUUID() } }
  const otherOwner = { id: randomUUID() }
  const first = makePlan({ effectiveUntil: '2026-11-20' })
  const second = makePlan({ patientProfile: otherPatient, nutritionist: otherOwner, effectiveUntil: '2026-11-20' })
  const s = {
    activePlans: [first, second],
    pendingPlans: [],
    pendingProposals: [],
    loggedMeals: new Set(),
    latestWeights: new Map(),
  }
  const alerts = collectMonitoringAlerts(s, today).alerts
  for (const [plan, user] of [
    [first, patient.user],
    [second, otherPatient.user],
  ]) {
    assert.equal(
      alerts.find((alert) => alert.type === NotificationType.MissingMealLogs && alert.relatedRecordId === plan.id)
        .recipientUserId,
      user.id,
    )
    assert.equal(
      alerts.find((alert) => alert.type === NotificationType.PlanExpiring && alert.relatedRecordId === plan.id)
        .recipientUserId,
      plan.nutritionist.id,
    )
  }
})

test('partial progress is rolled back when a later alert fails', async () => {
  const s = snapshot()
  s.loggedMeals.clear()
  s.latestWeights.clear()
  const h = runHarness(s)
  let calls = 0
  h.setGate(async () => {
    if (++calls === 2) h.setFailure(true)
  })
  const result = await h.service.run(new Date('2026-11-17T12:00:00Z'))
  assert.equal(calls, 2)
  assert.equal(result.status, 'failed')
  assert.equal(h.keys.size, 0)
  assert.equal(h.runs.get(result.id).notificationsCreated, 0)
})

test('database reads use yesterday, include all recorded meal statuses and exclude future weights', async () => {
  const { MealPlan } = require('../dist/meal-plans/entities/meal-plan.entity')
  const { MealCompletionLog } = require('../dist/meal-logs/entities/meal-completion-log.entity')
  const { WeightEntry } = require('../dist/weight-entries/entities/weight-entry.entity')
  const { EnergyAdjustmentProposal } = require('../dist/adaptive-energy/entities/energy-adjustment-proposal.entity')
  const plan = makePlan()
  const calls = []
  const weightQuery = {
    select: () => weightQuery,
    addSelect: (expression) => {
      assert.match(expression, /TO_CHAR\(MAX\(weight.recorded_date\)/)
      return weightQuery
    },
    where: () => weightQuery,
    andWhere: (clause, params) => {
      assert.equal(clause, 'weight.recorded_date <= :today')
      assert.equal(params.today, today)
      return weightQuery
    },
    groupBy: () => weightQuery,
    getRawMany: async () => [{ patientId: patient.id, latestDate: '2026-11-10' }],
  }
  const manager = {
    getRepository: (entity) => {
      if (entity === MealPlan)
        return {
          find: async (options) => {
            calls.push(options.where.status)
            return options.where.status === 'active' ? [plan] : []
          },
        }
      if (entity === EnergyAdjustmentProposal)
        return {
          find: async (options) => {
            assert.equal(options.where.status, 'pending')
            return []
          },
        }
      if (entity === MealCompletionLog)
        return {
          find: async (options) => {
            assert.equal(options.where.actualDate, '2026-11-16')
            assert.equal(options.where.status, undefined)
            return [{ status: 'skipped', mealPlan: { id: plan.id }, mealPlanMeal: { id: 'meal-2' } }]
          },
        }
      if (entity === WeightEntry) return { createQueryBuilder: () => weightQuery }
      throw Error('Unexpected entity')
    },
  }
  const service = new MonitoringService({}, {}, {})
  const loaded = await service.loadSnapshot(manager, today)
  assert.deepEqual(calls, ['active', 'validated'])
  assert.ok(loaded.loggedMeals.has(`${plan.id}:meal-2`))
  assert.equal(loaded.latestWeights.get(patient.id), '2026-11-10')
})

test('monitoring-run ORM metadata and migration contain the run status and counters', async () => {
  const { DataSource } = require('typeorm')
  const {
    CreateMonitoringRuns1762076400000,
  } = require('../dist/database/migrations/1762076400000-create-monitoring-runs')
  const source = new DataSource({ type: 'postgres', entities: [MonitoringRun] })
  await source.buildMetadatas()
  assert.ok(source.getMetadata(MonitoringRun).checks.some((check) => check.name === 'CHK_monitoring_runs_status'))
  const sql = []
  const runner = { query: async (statement) => sql.push(statement) }
  const migration = new CreateMonitoringRuns1762076400000()
  await migration.up(runner)
  await migration.down(runner)
  assert.match(sql[0], /notifications_created/)
  assert.match(sql[0], /duplicates_skipped/)
  assert.equal(sql.at(-1), 'DROP TABLE "monitoring_runs"')
})
