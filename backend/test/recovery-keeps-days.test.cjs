require('reflect-metadata')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { MealPlanRecoveryWorkflowService } = require('../dist/meal-plans/meal-plan-recovery-workflow.service')
const { PlanDaysInfeasibleException } = require('../dist/meal-plans/plan-days-infeasible.exception')

const input = { numberOfDays: 7, dailyEnergyKcal: 2000, dailyBudget: 10, currency: 'USD' }

function harness(failing) {
  let attempt = 0
  const solved = []
  const escalations = []
  const candidates = {
    generate: async (_patient, _nutritionist, _input, recoveryInstruction) => {
      attempt += 1
      return {
        status: 'candidate',
        numberOfDays: 7,
        mealsPerDay: 1,
        recoveryInstruction,
        days: Array.from({ length: 7 }, (_, i) => ({
          dayNumber: i + 1,
          meals: [{ mealType: 'lunch', title: `a${attempt}-d${i + 1}`, foodIds: ['f'] }],
        })),
      }
    },
  }
  const isGood = (day) => {
    const [, a] = /^a(\d+)-d/.exec(day.meals[0].title)
    return !(failing[Number(a)] ?? []).includes(day.dayNumber)
  }
  const plans = {
    optimizeGeminiCandidate: async (_p, _n, candidate) => {
      const failedDays = candidate.days.filter((day) => !isGood(day)).map((day) => day.dayNumber)
      if (failedDays.length)
        throw new PlanDaysInfeasibleException(
          failedDays.map((d) => `Day ${d}: the daily budget cannot be met`).join(' || '),
          failedDays,
        )
      solved.push(candidate.days.map((day) => day.meals[0].title))
      return { status: 'validated', validationSummary: { isValid: true }, days: candidate.days }
    },
    saveValidatedCandidate: async (plan) => ({ id: 'saved-plan', ...plan }),
  }
  const escalationRepo = {
    create: (record) => record,
    save: async (record) => {
      escalations.push(record)
      return record
    },
  }
  return {
    workflow: new MealPlanRecoveryWorkflowService(candidates, plans, escalationRepo),
    solved,
    escalations,
    attempts: () => attempt,
  }
}

test('solved days are kept between attempts', async () => {
  const h = harness({ 1: [3, 4, 5], 2: [1, 7], 3: [5] })
  const result = await h.workflow.generateValidatedPlan('patient', 'nutritionist', input)
  assert.equal(result.outcome, 'validated')
  assert.equal(result.attemptsUsed, 2)
  assert.deepEqual(h.solved[0], ['a1-d1', 'a1-d2', 'a2-d3', 'a2-d4', 'a2-d5', 'a1-d6', 'a1-d7'])
  assert.equal(h.escalations.length, 0)
})

test('a day that never solves in three attempts still escalates and names it', async () => {
  const h = harness({ 1: [5], 2: [5], 3: [5] })
  const result = await h.workflow.generateValidatedPlan('patient', 'nutritionist', input)
  assert.equal(result.outcome, 'escalated')
  assert.equal(h.attempts(), 3)
  const reasons = h.escalations[0].attempts.map((a) => a.reason)
  assert.ok(reasons.every((reason) => reason.startsWith('Day 5: the daily budget cannot be met')))
  assert.match(reasons[0], /days 1, 2, 3, 4, 6, 7 are solved and kept/)
})

test('the retry instruction only asks Gemini to change the failing days', async () => {
  const instructions = []
  const h = harness({ 1: [2] })
  const generate = h.workflow.candidates.generate
  h.workflow.candidates.generate = async (...args) => {
    instructions.push(args[3])
    return generate(...args)
  }
  const result = await h.workflow.generateValidatedPlan('patient', 'nutritionist', input)
  assert.equal(result.outcome, 'validated')
  assert.equal(instructions[0], undefined)
  assert.match(instructions[1], /Day 2: the daily budget cannot be met/)
  assert.match(instructions[1], /Keep the days that are not named/)
})
