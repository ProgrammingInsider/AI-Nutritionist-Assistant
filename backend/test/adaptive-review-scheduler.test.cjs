require('reflect-metadata')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const {
  AdaptiveReviewSchedulerService,
  ADAPTIVE_REVIEW_CRON,
  ADAPTIVE_REVIEW_LOCK_KEY,
} = require('../dist/adaptive-energy/adaptive-review-scheduler.service')
const { AdaptiveEnergyService } = require('../dist/adaptive-energy/adaptive-energy.service')
const { MealPlan } = require('../dist/meal-plans/entities/meal-plan.entity')
const { EnergyAdjustmentProposal } = require('../dist/adaptive-energy/entities/energy-adjustment-proposal.entity')

const owner = { id: randomUUID() }
const otherOwner = { id: randomUUID() }
const eligible = { id: randomUUID() }
const sparse = { id: randomUUID() }

function harness({ plans, eligiblePatients = [eligible.id], failingPatients = [] }) {
  const proposals = []
  const audits = []
  const logs = []
  let locked = false
  let gate = null
  const matches = (row, where) =>
    (!where.status || row.status === where.status) &&
    (!where.nutritionist || row.nutritionist.id === where.nutritionist.id) &&
    (!where.patientProfile || row.patientProfile.id === where.patientProfile.id)
  const proposalRepo = {
    find: async ({ where }) => proposals.filter((row) => matches(row, where)),
    findOne: async ({ where }) => proposals.find((row) => matches(row, where)) ?? null,
    create: (row) => row,
    save: async (row) => {
      const saved = { id: randomUUID(), ...row }
      proposals.push(saved)
      return saved
    },
  }
  const model = {
    assess: async (patientProfileId) => {
      if (gate) await gate()
      if (failingPatients.includes(patientProfileId))
        throw Object.assign(new Error('Synthetic private detail'), { name: 'SimulatedError' })
      if (!eligiblePatients.includes(patientProfileId)) {
        return {
          outcome: 'deferred',
          reason: 'At least 14 days of observation are required',
          evidence: {},
          uncertainty: [],
        }
      }
      return {
        outcome: 'proposal',
        sourcePlan: { id: randomUUID() },
        currentEnergyKcal: 1750,
        proposedEnergyKcal: 1600,
        adjustmentKcal: -150,
        confidence: 'moderate',
        evidence: { observationDays: 21 },
        uncertainty: ['Simplified model'],
      }
    },
  }
  const neverCalled = (name) => async () => {
    throw new Error(`${name} must not be called by the scheduler`)
  }
  const adaptiveEnergy = new AdaptiveEnergyService(
    {},
    proposalRepo,
    model,
    { create: async () => 'Synthetic explanation' },
    { generateValidatedPlan: neverCalled('generateValidatedPlan') },
    { record: neverCalled('audit inside assess') },
  )
  const source = {
    manager: {},
    createQueryRunner: () => {
      let owns = false
      return {
        connect: async () => {},
        release: async () => {
          if (owns) {
            locked = false
            owns = false
          }
        },
        query: async (sql, params) => {
          assert.deepEqual(params, [ADAPTIVE_REVIEW_LOCK_KEY])
          if (/pg_advisory_unlock/.test(sql)) {
            locked = false
            owns = false
            return [{}]
          }
          if (locked) return [{ acquired: false }]
          locked = true
          owns = true
          return [{ acquired: true }]
        },
      }
    },
    getRepository: (entity) => {
      if (entity === MealPlan) return { find: async ({ where }) => plans.filter((plan) => matches(plan, where)) }
      if (entity === EnergyAdjustmentProposal) return proposalRepo
      throw new Error('Unexpected repository')
    },
  }
  const scheduler = new AdaptiveReviewSchedulerService(source, adaptiveEnergy, {
    record: async (_manager, input) => {
      audits.push(input)
    },
  })
  scheduler.logger = { log: (m) => logs.push(m), warn: (m) => logs.push(m), error: (m) => logs.push(m) }
  return {
    scheduler,
    proposals,
    audits,
    logs,
    setGate: (value) => {
      gate = value
    },
  }
}
const plan = (patientProfile, nutritionist = owner, status = 'active') => ({
  id: randomUUID(),
  status,
  patientProfile,
  nutritionist,
})

test('eligible patients get one pending proposal; insufficient data defers without a proposal', async () => {
  const h = harness({ plans: [plan(eligible), plan(sparse), plan({ id: randomUUID() }, owner, 'validated')] })
  const result = await h.scheduler.run()
  assert.equal(result.status, 'completed')
  assert.equal(result.patientsChecked, 2)
  assert.equal(result.proposalsCreated, 1)
  assert.equal(result.deferred, 1)
  assert.equal(h.proposals.length, 1)
  assert.equal(h.proposals[0].patientProfile.id, eligible.id)
  assert.equal(h.proposals[0].status, 'pending')
  assert.equal(h.proposals[0].resultingMealPlan, null)
  assert.equal(h.audits.length, 1)
  assert.equal(h.audits[0].actorUserId, owner.id)
  assert.equal(h.audits[0].context.trigger, 'weekly_adaptive_review')
})

test('repeated runs never duplicate a pending proposal', async () => {
  const h = harness({ plans: [plan(eligible)] })
  const first = await h.scheduler.run()
  const second = await h.scheduler.run()
  assert.equal(first.proposalsCreated, 1)
  assert.equal(second.proposalsCreated, 0)
  assert.equal(second.alreadyPending, 1)
  assert.equal(h.proposals.length, 1)
  assert.equal(h.audits.length, 1)
})

test('overlapping runs are skipped while one run holds the lock', async () => {
  const h = harness({ plans: [plan(eligible)] })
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
  const first = h.scheduler.run()
  await processing
  assert.equal((await h.scheduler.run()).status, 'skipped')
  release()
  assert.equal((await first).proposalsCreated, 1)
  assert.equal(h.proposals.length, 1)
})

test('one failing patient does not stop the others and private details are not logged', async () => {
  const failing = { id: randomUUID() }
  const h = harness({ plans: [plan(failing), plan(eligible)], failingPatients: [failing.id] })
  const result = await h.scheduler.run()
  assert.equal(result.status, 'completed')
  assert.equal(result.failed, 1)
  assert.equal(result.proposalsCreated, 1)
  assert.ok(!h.logs.join(' ').includes('Synthetic private detail'))
})

test("the manual trigger only reviews the calling nutritionist's patients", async () => {
  const otherPatient = { id: randomUUID() }
  const h = harness({
    plans: [plan(eligible), plan(otherPatient, otherOwner)],
    eligiblePatients: [eligible.id, otherPatient.id],
  })
  const result = await h.scheduler.run({ trigger: 'manual', nutritionistId: otherOwner.id })
  assert.equal(result.patientsChecked, 1)
  assert.equal(h.proposals.length, 1)
  assert.equal(h.proposals[0].nutritionist.id, otherOwner.id)
  assert.equal(h.audits[0].context.trigger, 'manual_adaptive_review')
})

test('the weekly cron is registered', () => {
  const options = Reflect.getMetadata('SCHEDULE_CRON_OPTIONS', AdaptiveReviewSchedulerService.prototype.runScheduled)
  assert.equal(options.cronTime, ADAPTIVE_REVIEW_CRON)
  assert.equal(ADAPTIVE_REVIEW_CRON, '0 6 * * 1')
  assert.equal(
    Reflect.getMetadata('SCHEDULER_NAME', AdaptiveReviewSchedulerService.prototype.runScheduled),
    'adaptive-energy-review',
  )
})
