import { checkWeightDataQuality } from '../adaptive-energy/weight-data-quality'
import {
  addCalendarDays,
  daysBetweenDates,
  isPlanEffectiveOn,
  scheduledDayNumber,
} from '../meal-plans/meal-plan-schedule'

export type ProgressInput = {
  today: string
  settings: { expectedWeeklyChange: number | null; tolerance: number } | null
  plan: {
    id: string
    startDate: string | null
    effectiveUntil: string | null
    isRecurring: boolean
    numberOfDays: number
    days: { dayNumber: number; meals: { id: string }[] }[]
  } | null
  weights: { recordedDate: string; weightKg: number }[]
  completedMeals: { actualDate: string; mealId: string }[]
}
export function assessProgress(input: ProgressInput): {
  outcome: 'deferred' | 'within_range' | 'review'
  reason: string
  evidence: Record<string, unknown>
} {
  const defer = (reason: string, evidence: Record<string, unknown> = {}) => ({
    outcome: 'deferred' as const,
    reason,
    evidence,
  })
  const { settings, plan, today } = input
  if (!settings || settings.expectedWeeklyChange === null)
    return defer('Set an expected weekly change and tolerance to enable progress monitoring.')
  if (
    !Number.isFinite(settings.expectedWeeklyChange) ||
    !Number.isFinite(settings.tolerance) ||
    settings.tolerance <= 0
  )
    return defer('Progress settings require review.')
  if (!plan || !isPlanEffectiveOn(plan, today)) return defer('An effective active plan is required.')
  const end = addCalendarDays(today, -1)
  const start = addCalendarDays(end, -14)
  const middle = addCalendarDays(start, 7)
  if (!isPlanEffectiveOn(plan, start)) return defer('At least 14 elapsed days on the current plan are required.')
  const weights = input.weights
    .filter((entry) => entry.recordedDate >= start && entry.recordedDate <= end)
    .sort((a, b) => a.recordedDate.localeCompare(b.recordedDate))
  const quality = checkWeightDataQuality(weights, today)
  if (!quality.usable) return defer(quality.reason)
  if (daysBetweenDates(weights[0].recordedDate, weights.at(-1)!.recordedDate) + 1 < 14)
    return defer('Weights must span at least 14 calendar days.')
  const completed = new Set(input.completedMeals.map((row) => `${row.actualDate}:${row.mealId}`))
  const dates = Array.from({ length: 14 }, (_, index) => addCalendarDays(end, -index))
  const completeDays = dates.filter((date) => {
    const day = plan.days.find((entry) => entry.dayNumber === scheduledDayNumber(plan, date))
    return day && day.meals.length > 0 && day.meals.every((meal) => completed.has(`${date}:${meal.id}`))
  }).length
  const evidence: Record<string, unknown> = {
    observationStartDate: start,
    observationEndDate: end,
    completeDays,
    expectedDays: 14,
    dayCompleteness: completeDays / 14,
    expectedWeeklyChange: settings.expectedWeeklyChange,
    tolerance: settings.tolerance,
    planId: plan.id,
  }
  if (completeDays / 14 < 0.8)
    return defer('At least 80% completed-day logs are required; missing data is not non-adherence.', evidence)
  const trend = (rows: typeof weights) => {
    if (rows.length < 2 || daysBetweenDates(rows[0].recordedDate, rows.at(-1)!.recordedDate) < 6) return null
    const xs = rows.map((row) => daysBetweenDates(start, row.recordedDate))
    const meanX = xs.reduce((a, b) => a + b, 0) / xs.length
    const meanY = rows.reduce((sum, row) => sum + row.weightKg, 0) / rows.length
    const slope =
      rows.reduce((sum, row, index) => sum + (xs[index] - meanX) * (row.weightKg - meanY), 0) /
      xs.reduce((sum, x) => sum + (x - meanX) ** 2, 0)
    return Number((slope * 7).toFixed(3))
  }
  const trends = [
    trend(weights.filter((row) => row.recordedDate <= middle)),
    trend(weights.filter((row) => row.recordedDate >= middle)),
  ]
  if (trends.some((value) => value === null))
    return defer('Each of two consecutive weeks needs at least two weights spanning six days.', evidence)
  const weeklyTrends = trends as number[]
  const above = weeklyTrends.every((value) => value > settings.expectedWeeklyChange! + settings.tolerance)
  const below = weeklyTrends.every((value) => value < settings.expectedWeeklyChange! - settings.tolerance)
  return {
    outcome: above || below ? 'review' : 'within_range',
    reason:
      above || below
        ? 'Two consecutive weekly trends differ from the configured expectation. Nutritionist review is requested; no target has changed.'
        : 'No sustained difference from the configured expectation was detected.',
    evidence: {
      ...evidence,
      weeklyTrendsKg: weeklyTrends,
      uncertainty:
        'Short-term weight changes and self-reported intake have uncertainty. This is a review flag, not a diagnosis or measurement of exact energy expenditure.',
    },
  }
}
