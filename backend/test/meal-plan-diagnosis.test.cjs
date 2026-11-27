require('reflect-metadata')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { PortionSolverService } = require('../dist/optimization/portion-solver.service')
const { NutritionConversionService } = require('../dist/optimization/nutrition-conversion.service')
const { MealPlanContextService } = require('../dist/ai-orchestration/meal-plan-context.service')
const { GeminiMealCandidateService } = require('../dist/meal-plans/gemini-meal-candidate.service')

const conversion = new NutritionConversionService()
const solver = new PortionSolverService(conversion)

const rows = [
  ['Oats', 379, 13.2, 67.7, 6.52, 10.1, 0.4],
  ['Milk 2%', 50, 3.36, 4.9, 1.9, 0, 0.15],
  ['Banana', 89, 1.09, 22.84, 0.33, 2.6, 0.3],
  ['Chicken breast', 165, 31.02, 0, 3.57, 0, 1.1],
  ['Brown rice', 123, 2.74, 25.58, 0.97, 1.6, 0.3],
  ['Broccoli', 35, 2.38, 7.18, 0.41, 3.3, 0.6],
  ['Lentils', 116, 9.02, 20.13, 0.38, 7.9, 0.3],
  ['Teff', 101, 3.87, 19.86, 0.65, 2.8, 0.7],
  ['Spinach', 23, 2.86, 3.63, 0.39, 2.2, 0.8],
  ['Greek yogurt', 59, 10.3, 3.64, 0.37, 0, 0.9],
  ['Apple', 48, 0.27, 12.76, 0.13, 1.3, 0.45],
  ['Avocado', 160, 2, 8.53, 14.66, 6.7, 0.9],
  ['Salmon', 206, 22.1, 0, 12.35, 0, 2.2],
  ['Almonds', 579, 21.15, 21.55, 49.93, 12.5, 1.8],
]
const foods = Object.fromEntries(
  rows.map(([name, kcal, p, c, f, fib, price], i) => [
    name,
    {
      id: `food-${i}`,
      name,
      description: null,
      nutrientBasis: 'per_100g',
      servingSize: 100,
      servingUnit: 'g',
      caloriesKcal: kcal,
      proteinG: p,
      carbohydratesG: c,
      fatG: f,
      fibreG: fib,
      estimatedPrice: price,
      currency: 'USD',
      dietaryTags: [],
    },
  ]),
)
const day = (names) => names.map((name, i) => ({ id: `item-${i}`, mealType: 'lunch', food: foods[name] }))
const targets = {
  energyKcal: 2000,
  proteinG: 120,
  carbohydratesG: 225,
  fatG: 65,
  fibreG: 30,
  budget: 10,
  currency: 'USD',
}
const lowFatDay = [
  'Oats',
  'Milk 2%',
  'Banana',
  'Chicken breast',
  'Brown rice',
  'Broccoli',
  'Lentils',
  'Teff',
  'Spinach',
  'Greek yogurt',
  'Apple',
]
const failureOf = (fn) => {
  try {
    fn()
    return null
  } catch (error) {
    return error.message
  }
}

test('a low-fat day names the day and the fat target with advice', () => {
  const message = failureOf(() => solver.solveDay(day(lowFatDay), targets, 'Day 3'))
  assert.ok(message, 'expected the low-fat day to be infeasible')
  assert.match(
    message,
    /^Day 3: the fat target \(52–78 g\) cannot be met with the selected foods; add higher-fat foods$/,
  )
})

test('adding fat sources to the same day makes it solvable', () => {
  const portions = solver.solveDay(day([...lowFatDay, 'Avocado', 'Salmon']), targets, 'Day 3')
  assert.equal(portions.length, lowFatDay.length + 2)
})

test('an unaffordable day blames the daily budget', () => {
  const message = failureOf(() =>
    solver.solveDay(day([...lowFatDay, 'Avocado', 'Salmon']), { ...targets, budget: 1 }, 'Day 1'),
  )
  assert.match(
    message,
    /^Day 1: the daily budget \(at most 1 USD\) cannot be met with the selected foods; use lower-cost foods$/,
  )
})

test('without a day label the message is unchanged in shape', () => {
  const message = failureOf(() => solver.solveDay(day(lowFatDay), targets))
  assert.match(message, /^the fat target/)
})

test('the generation context gives Gemini nutrients per 100 g, not patient health details', async () => {
  const profile = {
    id: 'profile-1',
    goals: ['weight loss'],
    activityLevel: 'Lightly active',
    allergies: ['peanut'],
    prohibitedFoods: [],
    dietaryRestrictions: [],
    preferences: [],
    weeklyBudget: null,
    mealsPerDay: 4,
    healthNotes: 'Synthetic private note',
    heightCm: 180,
    currentWeightKg: 82,
  }
  const queryBuilder = {
    leftJoinAndSelect: () => queryBuilder,
    where: () => queryBuilder,
    andWhere: () => queryBuilder,
    getOne: async () => profile,
  }
  const peanutButter = { ...foods.Almonds, id: 'food-pb', name: 'Peanut butter, smooth' }
  const context = new MealPlanContextService(
    { createQueryBuilder: () => queryBuilder },
    { find: async () => [foods.Avocado, foods['Chicken breast'], peanutButter] },
    conversion,
  )
  let prompt = ''
  const candidates = new GeminiMealCandidateService(context, {
    generateStructuredJson: async ({ prompt: sent }) => {
      prompt = sent
      throw new Error('stop after capturing prompt')
    },
  })
  await assert.rejects(() =>
    candidates.generate('profile-1', 'nutritionist-1', { numberOfDays: 1, dailyEnergyKcal: 2000 }),
  )

  const built = await context.buildForNutritionist('profile-1', 'nutritionist-1')
  assert.deepEqual(built.eligibleFoods.find((food) => food.name === 'Avocado').per100g, {
    kcal: 160,
    proteinG: 2,
    carbohydratesG: 8.5,
    fatG: 14.7,
    fibreG: 6.7,
  })
  assert.ok(!built.eligibleFoods.some((food) => food.name.startsWith('Peanut')), 'allergen must stay excluded')
  assert.match(prompt, /"per100g":\{"kcal":160/)
  assert.match(prompt, /enough protein sources, fat sources/)
  for (const privateValue of ['Synthetic private note', '"heightCm"', '"currentWeightKg"'])
    assert.ok(!prompt.includes(privateValue))
})

test("Gemini sees each food's cost per 100 kcal and the budget allowance", async () => {
  const profile = {
    id: 'p',
    goals: [],
    activityLevel: null,
    allergies: [],
    prohibitedFoods: [],
    dietaryRestrictions: [],
    preferences: [],
    weeklyBudget: null,
    mealsPerDay: 4,
  }
  const qb = { leftJoinAndSelect: () => qb, where: () => qb, andWhere: () => qb, getOne: async () => profile }
  const context = new MealPlanContextService(
    { createQueryBuilder: () => qb },
    { find: async () => [foods.Avocado, foods.Oats] },
    conversion,
  )
  const built = await context.buildForNutritionist('p', 'n')
  assert.equal(built.eligibleFoods.find((f) => f.name === 'Avocado').costPer100kcal, 0.56)
  assert.equal(built.eligibleFoods.find((f) => f.name === 'Oats').costPer100kcal, 0.11)

  let prompt = ''
  const candidates = new GeminiMealCandidateService(context, {
    generateStructuredJson: async ({ prompt: sent }) => {
      prompt = sent
      throw new Error('stop')
    },
  })
  await assert.rejects(() =>
    candidates.generate('p', 'n', { numberOfDays: 1, dailyEnergyKcal: 2000, dailyBudget: 10, currency: 'usd' }),
  )
  assert.match(prompt, /about 0\.5 USD per 100 kcal/)
  assert.match(prompt, /"costPer100kcal":0\.56/)

  await assert.rejects(() => candidates.generate('p', 'n', { numberOfDays: 1, dailyEnergyKcal: 2000 }))
  assert.ok(!/per 100 kcal \(see each food/.test(prompt), 'no budget guidance without a budget')
})
