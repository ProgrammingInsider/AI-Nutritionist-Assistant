require('reflect-metadata')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { PortionSolverService } = require('../dist/optimization/portion-solver.service')
const { NutritionConversionService } = require('../dist/optimization/nutrition-conversion.service')
const { PlanNutritionCalculatorService } = require('../dist/optimization/plan-nutrition-calculator.service')
const { PlanConstraintValidatorService } = require('../dist/optimization/plan-constraint-validator.service')
const { getMealEnergyShareRanges, getPortionBounds } = require('../dist/optimization/optimization-rules')

const conversion = new NutritionConversionService()
const solver = new PortionSolverService(conversion)
const validator = new PlanConstraintValidatorService(new PlanNutritionCalculatorService(conversion))

const food = (name, [kcal, p, c, f, fib, price]) => ({
  id: name,
  name,
  description: null,
  nutrientBasis: 'per_100g',
  servingSize: 100,
  servingUnit: 'g',
  dietaryTags: [],
  caloriesKcal: kcal,
  proteinG: p,
  carbohydratesG: c,
  fatG: f,
  fibreG: fib,
  estimatedPrice: price,
  currency: 'USD',
})
const meals = [
  {
    id: 'breakfast',
    mealType: 'breakfast',
    foods: [food('Oats', [379, 13.2, 67.7, 6.52, 10.1, 0.4]), food('Milk 2%', [50, 3.36, 4.9, 1.9, 0, 0.15])],
  },
  {
    id: 'lunch',
    mealType: 'lunch',
    foods: [
      food('Lentils', [116, 9.02, 20.13, 0.38, 7.9, 0.3]),
      food('Sweet potato', [90, 2.01, 20.71, 0.15, 3.3, 0.35]),
      food('Broccoli', [35, 2.38, 7.18, 0.41, 3.3, 0.6]),
    ],
  },
  {
    id: 'dinner',
    mealType: 'dinner',
    foods: [
      food('Salmon', [206, 22.1, 0, 12.35, 0, 2.2]),
      food('Avocado', [160, 2, 8.53, 14.66, 6.7, 0.9]),
      food('Quinoa', [120, 4.4, 21.3, 1.92, 2.8, 0.8]),
    ],
  },
  { id: 'snack', mealType: 'snack', foods: [food('Almonds', [579, 21.15, 21.55, 49.93, 12.5, 1.8])] },
]
const items = meals.flatMap((meal) =>
  meal.foods.map((f) => ({ id: `${meal.id}:${f.name}`, mealType: meal.mealType, mealKey: meal.id, food: f })),
)
const targets = {
  energyKcal: 2000,
  proteinG: 120,
  carbohydratesG: 225,
  fatG: 65,
  fibreG: 30,
  budget: 10,
  currency: 'USD',
}

function planWith(gramsByItem) {
  return {
    id: 'synthetic-plan',
    patientProfile: { allergies: [], prohibitedFoods: [] },
    dailyEnergyKcal: 2000,
    dailyProteinG: 120,
    dailyCarbohydratesG: 225,
    dailyFatG: 65,
    dailyFibreG: 30,
    dailyBudget: 10,
    currency: 'USD',
    days: [
      {
        dayNumber: 1,
        meals: meals.map((meal, sortOrder) => ({
          id: meal.id,
          mealType: meal.mealType,
          title: null,
          sortOrder,
          items: meal.foods.map((f) => ({
            id: `${meal.id}:${f.name}`,
            food: f,
            portionQuantity: gramsByItem[`${meal.id}:${f.name}`],
            portionUnit: 'g',
          })),
        })),
      },
    ],
  }
}
const check = (summary, code) =>
  [...summary.globalChecks, ...summary.days.flatMap((day) => day.checks)].find((c) => c.code === code)

test('energy-dense foods are capped at 100 g; other foods keep the normal bounds', () => {
  assert.deepEqual(getPortionBounds('breakfast', 379), { min: 25, max: 100 })
  assert.deepEqual(getPortionBounds('snack', 579), { min: 25, max: 100 })
  assert.deepEqual(getPortionBounds('lunch', 116), { min: 50, max: 400 })
  assert.deepEqual(getPortionBounds('snack', 89), { min: 50, max: 250 })
})

test('meal shares are normalised over the meals a day actually has', () => {
  const four = getMealEnergyShareRanges(meals.map((meal) => ({ key: meal.id, mealType: meal.mealType })))
  const round = (r) => ({ min: Math.round(r.min * 100), max: Math.round(r.max * 100) })
  assert.deepEqual(round(four.get('breakfast')), { min: 15, max: 35 })
  assert.deepEqual(round(four.get('lunch')), { min: 22, max: 42 })
  assert.deepEqual(round(four.get('snack')), { min: 5, max: 20 })
  assert.equal(getMealEnergyShareRanges([{ key: 'only', mealType: 'lunch' }]).size, 0)
})

test('an unrealistic day fails validation', () => {
  const previous = planWith({
    'breakfast:Oats': 260.5,
    'breakfast:Milk 2%': 25,
    'lunch:Lentils': 25,
    'lunch:Sweet potato': 25,
    'lunch:Broccoli': 25,
    'dinner:Salmon': 190.39,
    'dinner:Avocado': 25,
    'dinner:Quinoa': 25,
    'snack:Almonds': 65.27,
  })
  const summary = validator.validate(previous)
  assert.equal(summary.isValid, false)
  assert.equal(check(summary, 'portion_bounds').status, 'fail')
  assert.ok(check(summary, 'portion_bounds').affectedItemIds.includes('breakfast:Oats'))
})

test('the solver produces a balanced day close to the targets that passes validation', () => {
  const portions = Object.fromEntries(
    solver.solveDay(items, targets, 'Day 4').map((p) => [p.itemId, p.portionQuantity]),
  )
  assert.ok(portions['breakfast:Oats'] <= 100, `oats ${portions['breakfast:Oats']} g`)
  assert.ok(portions['snack:Almonds'] <= 100, `almonds ${portions['snack:Almonds']} g`)

  const summary = validator.validate(planWith(portions))
  assert.equal(summary.isValid, true, JSON.stringify(summary.days[0].checks.filter((c) => c.status !== 'pass')))
  assert.equal(check(summary, 'meal_energy_split').status, 'pass')
  const energy = check(summary, 'energy').actual
  assert.ok(Math.abs(energy - 2000) <= 20, `energy ${energy} kcal should be near the 2000 kcal target`)
})

test('a meal outside its share of the day fails the meal-split check', () => {
  const summary = validator.validate(
    planWith({
      'breakfast:Oats': 100,
      'breakfast:Milk 2%': 400,
      'lunch:Lentils': 50,
      'lunch:Sweet potato': 50,
      'lunch:Broccoli': 50,
      'dinner:Salmon': 200,
      'dinner:Avocado': 100,
      'dinner:Quinoa': 200,
      'snack:Almonds': 60,
    }),
  )
  const split = check(summary, 'meal_energy_split')
  assert.equal(split.status, 'fail')
  assert.match(split.message, /lunch has \d+% of the day/)
})

test('typical portions keep most foods away from the 50 g / 400 g extremes', () => {
  const portions = solver.solveDay(items, targets, 'Day 4').map((p) => p.portionQuantity)
  const atLimit = portions.filter((grams) => grams <= 50.01 || grams >= 399.99).length
  assert.ok(atLimit <= 2, `${atLimit} of ${portions.length} portions sit at a limit: ${portions.join(', ')}`)
})

test('bread-like foods above 240 kcal/100 g are capped at 100 g', () => {
  assert.deepEqual(getPortionBounds('lunch', 252), { min: 25, max: 100 })
  assert.deepEqual(getPortionBounds('lunch', 240), { min: 50, max: 400 })
})

const { getFoodEnergyShareLimit, getPreferredFoodEnergyShare } = require('../dist/optimization/optimization-rules')
const { MealPlansService } = require('../dist/meal-plans/meal-plans.service')

const egg = food('Egg', [155, 12.58, 1.12, 10.61, 0, 0.7])
const bread = food('Bread', [252, 12.45, 42.71, 3.5, 6, 0.6])
const berries = food('Blueberries', [57, 0.74, 14.49, 0.33, 2.4, 1.5])

test('food share: 60% preferred / 75% hard limit with 3+ foods; 80% / 95% with two; none for one', () => {
  assert.equal(getPreferredFoodEnergyShare(3), 0.6)
  assert.equal(getPreferredFoodEnergyShare(2), 0.8)
  assert.equal(getPreferredFoodEnergyShare(1), null)
  assert.equal(getFoodEnergyShareLimit(4), 0.75)
  assert.equal(getFoodEnergyShareLimit(2), 0.95)
  assert.equal(getFoodEnergyShareLimit(1), null)
})

test('when the day allows it, the solver keeps every food within 60% of its multi-food meal', () => {
  const portions = Object.fromEntries(
    solver.solveDay(items, targets, 'Day 4').map((p) => [p.itemId, p.portionQuantity]),
  )
  assert.equal(check(validator.validate(planWith(portions)), 'food_energy_share').status, 'pass')
  for (const meal of meals.filter((m) => m.foods.length >= 3)) {
    const kcal = meal.foods.map((f) => (f.caloriesKcal * portions[`${meal.id}:${f.name}`]) / 100)
    const share = Math.max(...kcal) / kcal.reduce((a, b) => a + b, 0)
    assert.ok(share <= 0.601, `${meal.id}: top food is ${Math.round(share * 100)}% of the meal`)
  }
})

test('the soft 60% preference does not make the egg-breakfast day infeasible', () => {
  const dayItems = [
    ...[egg, bread, berries].map((f) => ({ id: `b:${f.name}`, mealType: 'breakfast', mealKey: 'b', food: f })),
    ...items.filter((item) => item.mealKey !== 'breakfast'),
  ]
  assert.doesNotThrow(() => solver.solveDay(dayItems, targets, 'Day 7'))
})

test('a food above the 75% hard limit fails the food-share check', () => {
  const plan = planWith({})
  plan.days[0].meals = [
    {
      id: 'breakfast',
      mealType: 'breakfast',
      title: null,
      sortOrder: 0,
      items: [
        { id: 'egg', food: egg, portionQuantity: 200, portionUnit: 'g' },
        { id: 'bread', food: bread, portionQuantity: 25, portionUnit: 'g' },
        { id: 'berries', food: berries, portionQuantity: 50, portionUnit: 'g' },
      ],
    },
  ]
  const share = check(validator.validate(plan), 'food_energy_share')
  assert.equal(share.status, 'fail')
  assert.deepEqual(share.affectedItemIds, ['egg'])
  assert.match(share.message, /Egg provides 77% of breakfast \(limit 75%\)/)
})

test('every failing day is reported together so one retry can fix them all', () => {
  const service = Object.create(MealPlansService.prototype)
  service.portionSolver = {
    solveDay: (_items, _targets, label) => {
      if (label === 'Day 1') return [{ itemId: 'a', portionQuantity: 100, portionUnit: 'g' }]
      throw new (require('@nestjs/common').UnprocessableEntityException)(`${label}: the fat target cannot be met`)
    },
  }
  const plan = {
    dailyEnergyKcal: 2000,
    dailyProteinG: null,
    dailyCarbohydratesG: null,
    dailyFatG: 65,
    dailyFibreG: null,
    dailyBudget: null,
    currency: null,
    days: [1, 2, 3].map((dayNumber) => ({ dayNumber, meals: [] })),
  }
  assert.throws(
    () => service.solvePlanPortions(plan),
    (error) => {
      assert.ok(error instanceof require('@nestjs/common').UnprocessableEntityException)
      assert.equal(error.message, 'Day 2: the fat target cannot be met || Day 3: the fat target cannot be met')
      assert.deepEqual(error.failedDays, [2, 3])
      return true
    },
  )
})

test('protein-rich foods are capped at 200 g; non-gram foods get no protein cap', () => {
  const { proteinPer100g } = require('../dist/optimization/optimization-rules')
  assert.deepEqual(getPortionBounds('breakfast', 155, 12.58), { min: 50, max: 200 })
  assert.deepEqual(getPortionBounds('dinner', 144, 17.3), { min: 50, max: 200 })
  assert.deepEqual(getPortionBounds('lunch', 116, 9.02), { min: 50, max: 400 })
  assert.deepEqual(getPortionBounds('snack', 579, 21.15), { min: 25, max: 100 })
  assert.equal(proteinPer100g({ nutrientBasis: 'per_serving', servingSize: 50, servingUnit: 'g', proteinG: 6.3 }), 12.6)
  assert.equal(proteinPer100g({ nutrientBasis: 'per_serving', servingSize: 1, servingUnit: 'cup', proteinG: 8 }), null)
})

test('a six-egg breakfast fails validation and the solver keeps eggs within 200 g', () => {
  const plan = planWith({})
  plan.days[0].meals = [
    {
      id: 'breakfast',
      mealType: 'breakfast',
      title: null,
      sortOrder: 0,
      items: [
        { id: 'egg', food: egg, portionQuantity: 334, portionUnit: 'g' },
        { id: 'bread', food: bread, portionQuantity: 51, portionUnit: 'g' },
      ],
    },
  ]
  const bounds = check(validator.validate(plan), 'portion_bounds')
  assert.equal(bounds.status, 'fail')
  assert.deepEqual(bounds.affectedItemIds, ['egg'])

  const dayItems = [
    ...[egg, bread].map((f) => ({ id: `b:${f.name}`, mealType: 'breakfast', mealKey: 'b', food: f })),
    ...items.filter((item) => item.mealKey !== 'breakfast'),
  ]
  const portions = Object.fromEntries(
    solver.solveDay(dayItems, targets, 'Day 3').map((p) => [p.itemId, p.portionQuantity]),
  )
  assert.ok(portions['b:Egg'] <= 200, `egg ${portions['b:Egg']} g`)
  assert.ok(
    Object.values(portions).every((grams) => grams >= 25),
    'no token portions',
  )
})

test('token portions of ordinary foods (25 g avocado) fail validation', () => {
  const plan = planWith({})
  plan.days[0].meals = [
    {
      id: 'dinner',
      mealType: 'dinner',
      title: null,
      sortOrder: 0,
      items: [
        {
          id: 'avocado',
          food: food('Avocado', [160, 2, 8.53, 14.66, 6.7, 0.9]),
          portionQuantity: 25,
          portionUnit: 'g',
        },
      ],
    },
  ]
  assert.deepEqual(check(validator.validate(plan), 'portion_bounds').affectedItemIds, ['avocado'])
})
