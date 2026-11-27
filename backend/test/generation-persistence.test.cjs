require('reflect-metadata')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { MealPlansService } = require('../dist/meal-plans/meal-plans.service')
const { MealPlanRecoveryWorkflowService } = require('../dist/meal-plans/meal-plan-recovery-workflow.service')
const { GeminiMealCandidateService } = require('../dist/meal-plans/gemini-meal-candidate.service')
const { MealPlan } = require('../dist/meal-plans/entities/meal-plan.entity')
const { MealPlanDay } = require('../dist/meal-plans/entities/meal-plan-day.entity')
const { MealPlanMeal } = require('../dist/meal-plans/entities/meal-plan-meal.entity')
const { MealPlanItem } = require('../dist/meal-plans/entities/meal-plan-item.entity')
const { PatientProfile } = require('../dist/patients/entities/patient-profile.entity')
const { Food } = require('../dist/foods/entities/food.entity')
const { NutritionConversionService } = require('../dist/optimization/nutrition-conversion.service')
const { PortionSolverService } = require('../dist/optimization/portion-solver.service')
const { PlanNutritionCalculatorService } = require('../dist/optimization/plan-nutrition-calculator.service')
const { PlanConstraintValidatorService } = require('../dist/optimization/plan-constraint-validator.service')

const input = {
  numberOfDays: 1,
  startDate: '2026-11-16',
  isRecurring: false,
  dailyEnergyKcal: 1600,
  dailyProteinG: 100,
  dailyCarbohydratesG: 190,
  dailyFatG: 58,
  dailyFibreG: 30,
}
const candidate = {
  status: 'candidate',
  numberOfDays: 1,
  mealsPerDay: 4,
  days: [
    {
      dayNumber: 1,
      meals: [
        [0, 3],
        [2, 1],
        [4, 1],
        [0, 5],
      ].map((ids, index) => ({ mealType: index === 3 ? 'snack' : 'lunch', foodIds: ids.map(String) })),
    },
  ],
}
const infeasible = { ...candidate, days: [{ dayNumber: 1, meals: [{ mealType: 'snack', foodIds: ['0'] }] }] }

function harness() {
  const profile = {
    id: 'synthetic-patient',
    nutritionist: { id: 'nutritionist' },
    user: { displayName: 'Synthetic patient' },
    allergies: [],
    prohibitedFoods: [],
  }
  const numbers = [
    [160, 2, 8.5, 14.7, 6.7],
    [116, 9, 20.1, 0.4, 7.9],
    [165, 31, 0, 3.6, 0],
    [123, 2.7, 25.6, 1, 1.6],
    [164, 8.9, 27.4, 2.6, 7.6],
    [107, 21.43, 0, 0, 0],
  ]
  const foods = numbers.map((n, index) => ({
    id: String(index),
    name: `Synthetic food ${index}`,
    nutrientBasis: 'per_100g',
    servingSize: 100,
    servingUnit: 'g',
    caloriesKcal: n[0],
    proteinG: n[1],
    carbohydratesG: n[2],
    fatG: n[3],
    fibreG: n[4],
    estimatedPrice: null,
    currency: null,
    dietaryTags: [],
  }))
  const writes = []
  const escalations = []
  const audits = []
  function repository(entity, staged) {
    return {
      findOne: async (options) => {
        assert.equal(entity, PatientProfile)
        assert.deepEqual(options.where, { id: profile.id, nutritionist: { id: 'nutritionist' } })
        return profile
      },
      findBy: async () => {
        assert.equal(entity, Food)
        return foods
      },
      create: (fields) => ({ ...fields }),
      save: async (row) => {
        assert.ok(staged, 'Candidate evaluation must not write outside the success transaction')
        staged.push({ entity, row })
        return row
      },
    }
  }
  const dataSource = {
    getRepository: (entity) => repository(entity),
    transaction: async (callback) => {
      const staged = []
      const result = await callback({ getRepository: (entity) => repository(entity, staged) })
      writes.push(...staged)
      return result
    },
  }
  const conversion = new NutritionConversionService()
  const validator = new PlanConstraintValidatorService(new PlanNutritionCalculatorService(conversion))
  const plans = new MealPlansService(
    dataSource,
    {},
    new PortionSolverService(conversion),
    new PlanNutritionCalculatorService(conversion),
    validator,
    { record: async (_, action) => audits.push(action) },
  )
  const escalationRepo = {
    create: (record) => record,
    save: async (record) => {
      escalations.push(record)
      return record
    },
  }
  return {
    plans,
    writes,
    escalations,
    audits,
    profile,
    foods,
    validator,
    workflow: (generate) => new MealPlanRecoveryWorkflowService({ generate }, plans, escalationRepo),
  }
}

test('Gemini produces an unsaved candidate instead of creating a draft', async () => {
  const context = {
    patient: { preferences: [], mealsPerDay: 4 },
    eligibleFoods: ['0', '1', '2', '3', '4', '5'].map((id) => ({ id, name: 'Synthetic food', description: null })),
  }
  const generator = new GeminiMealCandidateService(
    { buildForNutritionist: async () => context },
    { generateStructuredJson: async () => ({ days: candidate.days }) },
  )
  const result = await generator.generate('synthetic-patient', 'nutritionist', input)
  assert.equal(result.status, 'candidate')
  assert.equal(result.days.length, 1)
  assert.equal(result.id, undefined)
})

test('optimization and independent validation produce no meal-plan rows', async () => {
  const h = harness()
  const evaluated = await h.plans.optimizeGeminiCandidate(h.profile.id, 'nutritionist', candidate, input)
  assert.equal(evaluated.status, 'validated')
  assert.equal(evaluated.validationSummary.isValid, true)
  assert.equal(h.writes.length, 0)
})

test('two failed attempts then success save exactly one validated plan', async () => {
  const h = harness()
  let calls = 0
  const result = await h
    .workflow(async () => (++calls < 3 ? infeasible : candidate))
    .generateValidatedPlan(h.profile.id, 'nutritionist', input)
  assert.equal(result.outcome, 'validated')
  assert.equal(result.attemptsUsed, 3)
  assert.equal(h.writes.filter((write) => write.entity === MealPlan).length, 1)
  assert.equal(h.writes.find((write) => write.entity === MealPlan).row.status, 'validated')
  assert.equal(h.writes.filter((write) => write.entity === MealPlanDay).length, 1)
  assert.equal(h.writes.filter((write) => write.entity === MealPlanMeal).length, 4)
  assert.equal(h.writes.filter((write) => write.entity === MealPlanItem).length, 8)
  assert.equal(h.escalations.length, 0)
  assert.equal(h.audits.length, 1)
  assert.doesNotThrow(() => JSON.stringify(result.plan), 'Response must not contain circular ORM relationships')
  assert.equal(result.plan.patientProfile.user.displayName, 'Synthetic patient')
})

test('three infeasible attempts save only the escalation', async () => {
  const h = harness()
  let calls = 0
  const result = await h
    .workflow(async () => {
      calls++
      return infeasible
    })
    .generateValidatedPlan(h.profile.id, 'nutritionist', input)
  assert.equal(result.outcome, 'escalated')
  assert.equal(calls, 3)
  assert.equal(h.writes.length, 0)
  assert.equal(h.escalations.length, 1)
  assert.equal(result.escalation.attempts.length, 3)
  assert.ok(result.escalation.attempts.every((attempt) => attempt.reason && !attempt.planId))
})

test('independent validation failures retain evidence without saving plans', async () => {
  const h = harness()
  const result = await h
    .workflow(async () => candidate)
    .generateValidatedPlan(h.profile.id, 'nutritionist', { ...input, dailyBudget: 10, currency: 'USD' })
  assert.equal(result.outcome, 'escalated')
  assert.equal(h.writes.length, 0)
  assert.ok(
    result.escalation.attempts.every(
      (attempt) => attempt.outcome === 'validation_failed' && attempt.validationSummary.isValid === false,
    ),
  )
})

test('changed food/restriction data is revalidated before persistence', async () => {
  const h = harness()
  const evaluated = await h.plans.optimizeGeminiCandidate(h.profile.id, 'nutritionist', candidate, input)
  h.profile.allergies = ['synthetic food']
  await assert.rejects(h.plans.saveValidatedCandidate(evaluated, 'nutritionist'), /no longer passes validation/)
  assert.equal(h.writes.length, 0)
})

test('unvalidated candidates cannot be saved', async () => {
  const h = harness()
  const evaluated = await h.plans.optimizeGeminiCandidate(h.profile.id, 'nutritionist', candidate, {
    ...input,
    dailyBudget: 10,
    currency: 'USD',
  })
  await assert.rejects(h.plans.saveValidatedCandidate(evaluated, 'nutritionist'), /Only a validated candidate/)
  assert.equal(h.writes.length, 0)
})
