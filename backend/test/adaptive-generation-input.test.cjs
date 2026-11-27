require('reflect-metadata')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { AdaptiveEnergyService } = require('../dist/adaptive-energy/adaptive-energy.service')

const service = Object.create(AdaptiveEnergyService.prototype)
const source = {
  numberOfDays: 7,
  isRecurring: true,
  effectiveUntil: '2026-12-31',
  dailyEnergyKcal: 2000,
  dailyProteinG: 120,
  dailyCarbohydratesG: 225,
  dailyFatG: 65,
  dailyFibreG: 30,
  dailyBudget: 10,
  currency: 'USD',
}

test('an approved energy change keeps protein, fibre and budget, and scales carbohydrate and fat', () => {
  const input = service.toGenerationInput(source, 1850)
  assert.equal(input.dailyEnergyKcal, 1850)
  assert.equal(input.dailyProteinG, 120)
  assert.equal(input.dailyCarbohydratesG, 208)
  assert.equal(input.dailyFatG, 60)
  assert.equal(input.dailyFibreG, 30)
  assert.equal(input.dailyBudget, 10)
  assert.equal(input.effectiveUntil, '2026-12-31')
  const macroKcal = input.dailyProteinG * 4 + input.dailyCarbohydratesG * 4 + input.dailyFatG * 9
  assert.ok(Math.abs(macroKcal - 1850) < 40, `macronutrients give ${macroKcal} kcal`)
})

test('an energy increase scales carbohydrate and fat up; unset targets stay unset', () => {
  const input = service.toGenerationInput({ ...source, dailyFatG: null, dailyFibreG: null }, 2150)
  assert.equal(input.dailyCarbohydratesG, 242)
  assert.equal(input.dailyProteinG, 120)
  assert.ok(!('dailyFatG' in input))
  assert.ok(!('dailyFibreG' in input))
})
