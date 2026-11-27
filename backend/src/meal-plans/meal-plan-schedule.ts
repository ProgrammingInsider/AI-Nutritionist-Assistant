import { MealPlan } from './entities/meal-plan.entity'

export const todayDate = () => new Date().toISOString().slice(0, 10)

export function addCalendarDays(date: string, offset: number) {
  const value = new Date(`${date}T00:00:00.000Z`)
  value.setUTCDate(value.getUTCDate() + offset)
  return value.toISOString().slice(0, 10)
}

export function daysBetweenDates(start: string, end: string) {
  return Math.round((Date.parse(`${end}T00:00:00.000Z`) - Date.parse(`${start}T00:00:00.000Z`)) / 86_400_000)
}

export function isPlanEffectiveOn(plan: Pick<MealPlan, 'startDate' | 'effectiveUntil'>, date: string) {
  return Boolean(plan.startDate && plan.effectiveUntil && date >= plan.startDate && date <= plan.effectiveUntil)
}

export function scheduledDayNumber(plan: Pick<MealPlan, 'startDate' | 'numberOfDays' | 'isRecurring'>, date: string) {
  if (!plan.startDate) return null
  const elapsedDays = daysBetweenDates(plan.startDate, date)
  if (elapsedDays < 0) return null
  if (!plan.isRecurring && elapsedDays >= plan.numberOfDays) return null
  return (elapsedDays % plan.numberOfDays) + 1
}
