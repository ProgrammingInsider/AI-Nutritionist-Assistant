require('reflect-metadata')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { checkWeightDataQuality } = require('../dist/adaptive-energy/weight-data-quality')
const { AdaptiveEnergyModelService } = require('../dist/adaptive-energy/adaptive-energy-model.service')
const asOfDate = '2026-11-16'
const weight = (recordedDate, weightKg = 70) => ({ recordedDate, weightKg })

test('recent stable data is usable without changing the input', () => {
  const entries = [weight('2026-11-16', 70.1), weight('2026-11-03')]
  const before = JSON.stringify(entries)
  assert.equal(checkWeightDataQuality(entries, asOfDate).usable, true)
  assert.equal(JSON.stringify(entries), before)
})

test('future-dated weights defer even alongside valid older records', () => {
  const result = checkWeightDataQuality([weight('2026-11-03'), weight('2026-11-16'), weight('2026-11-17')], asOfDate)
  assert.equal(result.usable, false)
  assert.equal(result.evidence.dataQualityCheck, 'future_weight_entry')
  assert.deepEqual(result.evidence.futureWeightDates, ['2026-11-17'])
})

test('a latest entry exactly seven days old is accepted', () => {
  assert.equal(checkWeightDataQuality([weight('2026-11-03'), weight('2026-11-09')], asOfDate).usable, true)
})

test('a latest entry eight days old defers with supporting figures', () => {
  const result = checkWeightDataQuality([weight('2026-10-25'), weight('2026-11-08')], asOfDate)
  assert.equal(result.usable, false)
  assert.equal(result.evidence.latestWeightAgeDays, 8)
  assert.equal(result.evidence.dataQualityCheck, 'stale_weight_entries')
})

test('abrupt increases and decreases request review', () => {
  for (const last of [82, 60]) {
    const result = checkWeightDataQuality(
      [weight('2026-11-05', 69.7), weight('2026-11-11', last), weight('2026-11-16', last)],
      asOfDate,
    )
    assert.equal(result.usable, false)
    assert.equal(result.evidence.dataQualityCheck, 'abrupt_weight_change')
    assert.ok(result.reason.includes('2026-11-05'))
  }
})

test('ordinary short-term fluctuation does not trigger weekly-rate extrapolation', () => {
  assert.equal(checkWeightDataQuality([weight('2026-11-15', 70), weight('2026-11-16', 70.5)], asOfDate).usable, true)
})

test('a change exactly at the review threshold is accepted', () => {
  assert.equal(checkWeightDataQuality([weight('2026-11-09', 70), weight('2026-11-16', 73.5)], asOfDate).usable, true)
})

test('review threshold scales for sparse records spanning longer than seven days', () => {
  assert.equal(checkWeightDataQuality([weight('2026-11-02', 70), weight('2026-11-16', 76)], asOfDate).usable, true)
  assert.equal(checkWeightDataQuality([weight('2026-11-02', 70), weight('2026-11-16', 78)], asOfDate).usable, false)
})

test('old jumps outside the observation window do not block recent consistent data', () => {
  const entries = [
    weight('2026-09-01', 50),
    weight('2026-09-02', 80),
    weight('2026-11-03', 70),
    weight('2026-11-16', 70),
  ]
  assert.equal(checkWeightDataQuality(entries, asOfDate).usable, true)
})

test('invalid values and duplicate dates defer without throwing', () => {
  for (const entries of [
    [weight('2026-11-16', NaN)],
    [weight('2026-11-16', 0)],
    [weight('bad-date')],
    [weight('2026-02-30')],
    [weight('2026-11-16'), weight('2026-11-16')],
  ]) {
    assert.equal(checkWeightDataQuality(entries, asOfDate).usable, false)
  }
})

test('assessment defers bad data before reading meal logs or calculating a trend', async () => {
  const today = new Date().toISOString().slice(0, 10)
  const offset = (days) => {
    const date = new Date(`${today}T00:00:00.000Z`)
    date.setUTCDate(date.getUTCDate() + days)
    return date.toISOString().slice(0, 10)
  }
  const scenarios = [
    { code: 'stale_weight_entries', entries: [weight(offset(-22)), weight(offset(-8))] },
    { code: 'future_weight_entry', entries: [weight(offset(-13)), weight(offset(1))] },
    { code: 'abrupt_weight_change', entries: [weight(offset(-13)), weight(offset(-7), 82), weight(today, 82)] },
  ]
  for (const scenario of scenarios) {
    const noQueries = {
      createQueryBuilder() {
        throw Error('Meal logs must not be accessed for unusable weight data')
      },
    }
    const model = new AdaptiveEnergyModelService(
      { findOne: async () => ({ goals: ['weight loss'] }) },
      {
        findOne: async () => ({
          id: 'active-plan',
          dailyEnergyKcal: 1750,
          startDate: offset(-22),
          effectiveUntil: offset(1),
        }),
      },
      noQueries,
      noQueries,
      { find: async () => scenario.entries },
    )
    const result = await model.assess('synthetic-patient', 'synthetic-nutritionist')
    assert.equal(result.outcome, 'deferred')
    assert.equal(result.evidence.dataQualityCheck, scenario.code)
  }
})

test('the explicit bypass accepts abrupt weights for one call only', () => {
  const entries = [weight('2026-11-03', 78), weight('2026-11-04', 70.2), weight('2026-11-16', 70)]
  assert.equal(checkWeightDataQuality(entries, asOfDate).usable, false)
  const bypassed = checkWeightDataQuality(entries, asOfDate, true)
  assert.equal(bypassed.usable, true)
  assert.equal(bypassed.abruptWeightChangeBypassed, true)
  assert.equal(checkWeightDataQuality(entries, asOfDate).usable, false)
})

test('bypass cannot skip stale, future, invalid or duplicate weight checks', () => {
  const scenarios = [
    [weight('2026-11-17')],
    [weight('2026-11-08')],
    [weight('2026-11-16', 0)],
    [weight('2026-11-16'), weight('2026-11-16')],
  ]
  for (const entries of scenarios) assert.equal(checkWeightDataQuality(entries, asOfDate, true).usable, false)
})

async function assessAbruptWeights(observationDays, completedDays, bypassWeightChangeCheck) {
  const today = new Date().toISOString().slice(0, 10)
  const dates = Array.from({ length: observationDays }, (_, index) => {
    const date = new Date(`${today}T00:00:00.000Z`)
    date.setUTCDate(date.getUTCDate() - observationDays + 1 + index)
    return date.toISOString().slice(0, 10)
  })
  const query = {
    leftJoinAndSelect: () => query,
    select: () => query,
    addSelect: () => query,
    where: () => query,
    andWhere: () => query,
    orderBy: () => query,
    getMany: async () => [{ dayNumber: 1, meals: [{ id: 'meal' }] }],
    getRawMany: async () => dates.slice(0, completedDays).map((actualDate) => ({ actualDate, mealId: 'meal' })),
  }
  const model = new AdaptiveEnergyModelService(
    { findOne: async () => ({ goals: ['weight loss'], activityLevel: 'moderate' }) },
    {
      findOne: async () => ({
        id: 'plan',
        status: 'active',
        startDate: dates[0],
        effectiveUntil: today,
        numberOfDays: 1,
        isRecurring: true,
        dailyEnergyKcal: 1750,
      }),
    },
    { createQueryBuilder: () => query },
    { createQueryBuilder: () => query },
    { find: async () => [weight(dates[0], 78), weight(dates[1], 70.2), weight(today, 70)] },
  )
  return model.assess('synthetic-patient', 'nutritionist', { bypassWeightChangeCheck })
}

test('nutritionist bypass can produce a proposal with the existing adjustment limit', async () => {
  assert.equal((await assessAbruptWeights(14, 14, false)).outcome, 'deferred')
  const result = await assessAbruptWeights(14, 14, true)
  assert.equal(result.outcome, 'proposal')
  assert.equal(result.evidence.abruptWeightChangeBypassed, true)
  assert.equal(Math.abs(result.adjustmentKcal), 150)
})

test('bypass cannot bypass the 14-day observation minimum', async () => {
  const result = await assessAbruptWeights(13, 13, true)
  assert.equal(result.outcome, 'deferred')
  assert.match(result.reason, /14 observation days/)
})

test('bypass cannot bypass the 80% completeness minimum', async () => {
  const result = await assessAbruptWeights(14, 11, true)
  assert.equal(result.outcome, 'deferred')
  assert.equal(result.evidence.usableDays, 11)
  assert.match(result.reason, /80%/)
})

test('assessment request validates bypass as an optional boolean', async () => {
  const { plainToInstance } = require('class-transformer')
  const { validate } = require('class-validator')
  const { AssessAdaptiveEnergyDto } = require('../dist/adaptive-energy/dto/assess-adaptive-energy.dto')
  for (const input of [{}, { bypassWeightChangeCheck: false }, { bypassWeightChangeCheck: true }]) {
    assert.equal((await validate(plainToInstance(AssessAdaptiveEnergyDto, input))).length, 0)
  }
  for (const value of ['true', 1, {}]) {
    assert.ok((await validate(plainToInstance(AssessAdaptiveEnergyDto, { bypassWeightChangeCheck: value }))).length > 0)
  }
})
