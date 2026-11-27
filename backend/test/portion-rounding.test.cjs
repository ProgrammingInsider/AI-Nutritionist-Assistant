require('reflect-metadata')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { PortionSolverService } = require('../dist/optimization/portion-solver.service')
const { NutritionConversionService } = require('../dist/optimization/nutrition-conversion.service')
const { PlanNutritionCalculatorService } = require('../dist/optimization/plan-nutrition-calculator.service')
const { PlanConstraintValidatorService } = require('../dist/optimization/plan-constraint-validator.service')

const conversion = new NutritionConversionService()
const solver = new PortionSolverService(conversion)
const validator = new PlanConstraintValidatorService(new PlanNutritionCalculatorService(conversion))
const nutrients = [
  [160, 2, 8.5, 14.7, 6.7],
  [116, 9, 20.1, 0.4, 7.9],
  [165, 31, 0, 3.6, 0],
  [123, 2.7, 25.6, 1, 1.6],
  [164, 8.9, 27.4, 2.6, 7.6],
  [107, 21.43, 0, 0, 0],
]
const foods = nutrients.map((n, i) => ({
  id: String(i),
  name: `Synthetic food ${i}`,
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
const items = [0, 3, 2, 1, 4, 1, 0, 5].map((food, index) => ({
  id: String(index),
  mealType: index >= 6 ? 'snack' : 'lunch',
  food: foods[food],
}))
const targets = (energyKcal) => ({
  energyKcal,
  proteinG: 100,
  carbohydratesG: 190,
  fatG: 58,
  fibreG: 30,
  budget: null,
  currency: null,
})
function mealsFor(portions) {
  const types = [...new Set(items.map((item) => item.mealType))]
  return types.map((mealType, sortOrder) => ({
    id: `meal-${mealType}`,
    mealType,
    title: null,
    sortOrder,
    items: items.flatMap((item, index) =>
      item.mealType === mealType ? [{ ...item, portionQuantity: portions[index], portionUnit: 'g' }] : [],
    ),
  }))
}
function validate(portions, energyKcal, options = {}) {
  return validator.validate({
    id: 'synthetic-plan',
    patientProfile: { allergies: [], prohibitedFoods: [] },
    dailyEnergyKcal: energyKcal,
    dailyProteinG: 100,
    dailyCarbohydratesG: 190,
    dailyFatG: 58,
    dailyFibreG: 30,
    dailyBudget: null,
    currency: null,
    ...options,
    days: [{ dayNumber: 1, meals: mealsFor(portions) }],
  })
}

test('reproduces calorie failure from previously rounded boundary portions', () => {
  const result = validate([280.29, 50, 157.59, 50, 305.18, 50, 50, 50], 1600)
  const energy = result.days[0].checks.find((check) => check.code === 'energy')
  assert.equal(energy.actual, 1519.98)
  assert.equal(energy.minimum, 1520)
  assert.equal(energy.status, 'fail')
})

for (const target of [1600, 1750]) {
  test(`saved two-decimal portions pass independent validation at ${target} kcal`, () => {
    const portions = solver.solveDay(items, targets(target))
    for (const portion of portions)
      assert.ok(Math.abs(portion.portionQuantity * 100 - Math.round(portion.portionQuantity * 100)) < 1e-8)
    const summary = validate(
      portions.map((portion) => portion.portionQuantity),
      target,
    )
    assert.equal(summary.isValid, true, JSON.stringify(summary))
  })
}

test('zero-price budget does not become negative when buffering rounded nutrition', () => {
  const freeItems = items.map((item) => ({ ...item, food: { ...item.food, estimatedPrice: 0, currency: 'USD' } }))
  const portions = solver.solveDay(freeItems, { ...targets(1600), budget: 0, currency: 'USD' })
  assert.equal(
    validate(
      portions.map((portion) => portion.portionQuantity),
      1600,
    ).isValid,
    true,
  )
})

test('infeasible targets still fail instead of relaxing the constraints', () => {
  assert.throws(
    () =>
      solver.solveDay([items[0]], {
        ...targets(10000),
        proteinG: null,
        carbohydratesG: null,
        fatG: null,
        fibreG: null,
      }),
    /No feasible portions/,
  )
})
