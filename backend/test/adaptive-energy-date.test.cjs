require('reflect-metadata')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const pg = require('pg')
const { AdaptiveEnergyModelService } = require('../dist/adaptive-energy/adaptive-energy-model.service')
const { addCalendarDays } = require('../dist/meal-plans/meal-plan-schedule')

const today = new Date().toISOString().slice(0, 10)
const dates = Array.from({ length: 14 }, (_, index) => {
  const date = new Date(`${today}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() - 13 + index)
  return date.toISOString().slice(0, 10)
})
const plan = {
  id: 'active-plan',
  status: 'active',
  startDate: dates[0],
  effectiveUntil: dates.at(-1),
  numberOfDays: 7,
  isRecurring: true,
  dailyEnergyKcal: 1750,
}
const templateDays = Array.from({ length: 7 }, (_, index) => ({
  dayNumber: index + 1,
  meals: ['breakfast', 'lunch', 'dinner', 'snack'].map((type) => ({ id: `${index + 1}-${type}` })),
}))

async function assess(completedDays, omitOneMeal = false) {
  let projection
  const parameters = {}
  const rows = dates
    .slice(0, completedDays)
    .flatMap((actualDate, index) => templateDays[index % 7].meals.map((meal) => ({ actualDate, mealId: meal.id })))
  if (omitOneMeal) rows.pop()
  const logQuery = {
    select: () => logQuery,
    addSelect: (expression, alias) => {
      assert.equal(alias, 'actualDate')
      projection = expression
      return logQuery
    },
    where: (_, values) => {
      Object.assign(parameters, values)
      return logQuery
    },
    andWhere: (_, values) => {
      Object.assign(parameters, values)
      return logQuery
    },
    getRawMany: async () => {
      assert.equal(parameters.planId, plan.id)
      assert.equal(parameters.completed, 'completed')
      assert.equal(parameters.from, dates[0])
      assert.equal(parameters.to, dates.at(-1))
      return rows.map((row) => ({
        ...row,
        actualDate:
          projection === "TO_CHAR(log.actual_date, 'YYYY-MM-DD')"
            ? row.actualDate
            : pg.types.getTypeParser(1082, 'text')(row.actualDate),
      }))
    },
  }
  const dayQuery = {
    leftJoinAndSelect: () => dayQuery,
    where: () => dayQuery,
    orderBy: () => dayQuery,
    getMany: async () => templateDays,
  }
  const model = new AdaptiveEnergyModelService(
    { findOne: async () => ({ goals: ['weight loss'], activityLevel: 'moderate' }) },
    { findOne: async () => plan },
    { createQueryBuilder: () => dayQuery },
    { createQueryBuilder: () => logQuery },
    {
      find: async () => [
        { recordedDate: dates[0], weightKg: 70 },
        { recordedDate: dates.at(-1), weightKg: 70 },
      ],
    },
  )
  return model.assess('synthetic-patient', 'synthetic-nutritionist')
}

test('raw PostgreSQL DATE values cannot be used directly as calendar-date keys', () => {
  const raw = pg.types.getTypeParser(1082, 'text')(dates[0])
  assert.ok(raw instanceof Date)
  assert.notEqual(`${raw}:meal`, `${dates[0]}:meal`)
})

test('four completed meals each day count as 14/14 across recurring weeks', async () => {
  const result = await assess(14)
  assert.equal(result.outcome, 'proposal')
  assert.equal(result.evidence.usableDays, 14)
  assert.equal(result.evidence.dayCompleteness, 1)
  assert.equal(result.proposedEnergyKcal, 1600)
})

test('12/14 completed days pass the 80% requirement', async () => {
  const result = await assess(12)
  assert.equal(result.outcome, 'proposal')
  assert.equal(result.evidence.usableDays, 12)
})

test('11/14 completed days defer instead of producing a proposal', async () => {
  const result = await assess(11)
  assert.equal(result.outcome, 'deferred')
  assert.equal(result.evidence.usableDays, 11)
})

test('a day missing one scheduled meal is not counted as complete', async () => {
  const result = await assess(12, true)
  assert.equal(result.outcome, 'deferred')
  assert.equal(result.evidence.usableDays, 11)
})

test('no matching logs remain incomplete', async () => {
  const result = await assess(0)
  assert.equal(result.outcome, 'deferred')
  assert.equal(result.evidence.dayCompleteness, 0)
})

async function assessAligned({ startDate, weights, completedDates, effectiveUntil = today, bypass = false }) {
  const parameters = {},
    reads = { logs: 0, weights: 0 }
  const logQuery = {
    select: () => logQuery,
    addSelect: () => logQuery,
    where: (_, values) => {
      Object.assign(parameters, values)
      return logQuery
    },
    andWhere: (_, values) => {
      Object.assign(parameters, values)
      return logQuery
    },
    getRawMany: async () => {
      reads.logs++
      assert.equal(parameters.planId, 'aligned-plan')
      assert.ok(parameters.from >= startDate)
      return completedDates
        .filter((date) => date >= parameters.from && date <= parameters.to)
        .map((actualDate) => ({ actualDate, mealId: 'meal' }))
    },
  }
  const dayQuery = {
    leftJoinAndSelect: () => dayQuery,
    where: () => dayQuery,
    orderBy: () => dayQuery,
    getMany: async () => [{ dayNumber: 1, meals: [{ id: 'meal' }] }],
  }
  const before = structuredClone(weights)
  const model = new AdaptiveEnergyModelService(
    { findOne: async () => ({ goals: ['weight loss'], activityLevel: 'moderate' }) },
    {
      findOne: async () => ({
        id: 'aligned-plan',
        status: 'active',
        startDate,
        effectiveUntil,
        numberOfDays: 1,
        isRecurring: true,
        dailyEnergyKcal: 1750,
      }),
    },
    { createQueryBuilder: () => dayQuery },
    { createQueryBuilder: () => logQuery },
    {
      find: async ({ where }) => {
        reads.weights++
        assert.deepEqual(where.patientProfile, { id: 'synthetic-patient' })
        assert.equal(where.recordedDate._type, 'moreThanOrEqual')
        assert.equal(where.recordedDate._value, startDate)
        return weights
      },
    },
  )
  const result = await model.assess('synthetic-patient', 'synthetic-nutritionist', { bypassWeightChangeCheck: bypass })
  assert.deepEqual(weights, before)
  return { result, parameters, reads }
}
const entry = (offset, weightKg = 70) => ({ recordedDate: addCalendarDays(today, offset), weightKg })
const recentDates = (count) => Array.from({ length: count }, (_, index) => addCalendarDays(today, -count + 1 + index))

test('pre-plan weight history and one completed plan day cannot produce a proposal', async () => {
  const { result, reads } = await assessAligned({
    startDate: today,
    weights: [entry(-13), entry(0)],
    completedDates: [today],
  })
  assert.equal(result.outcome, 'deferred')
  assert.equal(result.evidence.weightEntryCount, 1)
  assert.equal(reads.logs, 0)
})

test('two current-plan weights cannot borrow older history to satisfy fourteen days, even with bypass', async () => {
  for (const bypass of [false, true]) {
    const { result, reads } = await assessAligned({
      startDate: addCalendarDays(today, -1),
      weights: [entry(-13), entry(-1), entry(0)],
      completedDates: recentDates(2),
      bypass,
    })
    assert.equal(result.outcome, 'deferred')
    assert.equal(result.evidence.observationDays, 2)
    assert.match(result.reason, /14 observation days/)
    assert.equal(reads.logs, 0)
  }
})

test('pre-plan abrupt changes do not affect the new plan quality check, trend or completeness', async () => {
  const { result, parameters } = await assessAligned({
    startDate: dates[0],
    weights: [entry(-14, 100), entry(-13), entry(0)],
    completedDates: recentDates(15),
  })
  assert.equal(result.outcome, 'proposal')
  assert.equal(result.evidence.observationStartDate, dates[0])
  assert.equal(parameters.from, dates[0])
  assert.equal(parameters.to, today)
  assert.equal(result.evidence.weightEntryCount, 2)
  assert.equal(result.evidence.expectedDays, 14)
  assert.equal(result.evidence.usableDays, 14)
  assert.equal(result.evidence.weightTrendKgPerWeek, 0)
  assert.equal(result.proposedEnergyKcal, 1600)
})

test('aligned fourteen-day observation still requires twelve completed days, not eleven', async () => {
  for (const completed of [12, 11]) {
    const { result } = await assessAligned({
      startDate: dates[0],
      weights: [entry(-30), entry(-13), entry(0)],
      completedDates: recentDates(completed),
    })
    assert.equal(result.outcome, completed === 12 ? 'proposal' : 'deferred')
    assert.equal(result.evidence.expectedDays, 14)
    assert.equal(result.evidence.usableDays, completed)
  }
})

test('an older plan still uses only the recent twenty-one-day weight and meal window', async () => {
  const { result, parameters } = await assessAligned({
    startDate: addCalendarDays(today, -40),
    weights: [entry(-40, 100), entry(-20), entry(0)],
    completedDates: recentDates(41),
  })
  assert.equal(result.outcome, 'proposal')
  assert.equal(result.evidence.observationDays, 21)
  assert.equal(result.evidence.expectedDays, 21)
  assert.equal(result.evidence.weightEntryCount, 2)
  assert.equal(parameters.from, addCalendarDays(today, -20))
})

test('actual in-plan weight observations must span fourteen days, not just plan age', async () => {
  const { result } = await assessAligned({
    startDate: dates[0],
    weights: [entry(-14), entry(-12), entry(0)],
    completedDates: recentDates(14),
  })
  assert.equal(result.outcome, 'deferred')
  assert.equal(result.evidence.observationDays, 13)
})

test('future, expired or undated active plans defer before reading observations', async () => {
  for (const schedule of [
    { startDate: addCalendarDays(today, 1), effectiveUntil: addCalendarDays(today, 7) },
    { startDate: addCalendarDays(today, -20), effectiveUntil: addCalendarDays(today, -1) },
    { startDate: null },
  ]) {
    const { result, reads } = await assessAligned({
      ...schedule,
      weights: [entry(-13), entry(0)],
      completedDates: recentDates(14),
    })
    assert.equal(result.outcome, 'deferred')
    assert.equal(reads.weights, 0)
    assert.equal(reads.logs, 0)
  }
})
