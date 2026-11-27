require('reflect-metadata')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { findCoreNutrient } = require('../dist/foods/usda-foods.service')

const row = (id, number, name, unitName, amount) => ({
  type: 'FoodNutrient',
  ...(amount === undefined ? {} : { amount }),
  nutrient: { id, number, name, unitName },
})

const srLegacy = [
  row(1062, '268', 'Energy', 'kJ', 200),
  row(1008, '208', 'Energy', 'kcal', 48),
  row(1003, '203', 'Protein', 'g', 0.27),
  row(2039, '956', 'Carbohydrates', 'g'),
  row(1004, '204', 'Total lipid (fat)', 'g', 0.13),
  row(1005, '205', 'Carbohydrate, by difference', 'g', 12.76),
  row(1258, '606', 'Fatty acids, total saturated', 'g', 0.03),
  row(1079, '291', 'Fiber, total dietary', 'g', 1.3),
]

test('reads all five core nutrients from an SR Legacy record', () => {
  assert.equal(findCoreNutrient(srLegacy, 'energy'), 48)
  assert.equal(findCoreNutrient(srLegacy, 'protein'), 0.27)
  assert.equal(findCoreNutrient(srLegacy, 'carbohydrates'), 12.76)
  assert.equal(findCoreNutrient(srLegacy, 'fat'), 0.13)
  assert.equal(findCoreNutrient(srLegacy, 'fibre'), 1.3)
})

test('never reads kJ energy as kcal', () => {
  assert.equal(findCoreNutrient([row(1062, '268', 'Energy', 'kJ', 200)], 'energy'), null)
  assert.equal(
    findCoreNutrient(
      [row(1062, '268', 'Energy', 'kJ', 200), row(2047, '957', 'Energy (Atwater General Factors)', 'kcal', 52)],
      'energy',
    ),
    52,
  )
})

test('amount-less rows and unrelated fat rows are ignored', () => {
  assert.equal(findCoreNutrient([row(2039, '956', 'Carbohydrates', 'g')], 'carbohydrates'), null)
  assert.equal(findCoreNutrient([row(1258, '606', 'Fatty acids, total saturated', 'g', 0.03)], 'fat'), null)
})

test('supports the abridged format and missing values stay null', () => {
  const abridged = [{ nutrientNumber: '205', nutrientName: 'Carbohydrate, by difference', unitName: 'G', value: 20.1 }]
  assert.equal(findCoreNutrient(abridged, 'carbohydrates'), 20.1)
  assert.equal(findCoreNutrient(abridged, 'fibre'), null)
})
