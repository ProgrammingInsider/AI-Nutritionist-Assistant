import { apiRequest } from '../../lib/api-client'

export type WeightEntry = { id: string; recordedDate: string; weightKg: number; note: string | null }
export type MealLog = {
  id: string
  actualDate: string
  status: string
  consumedPercent: number | null
  note: string | null
  mealPlanMeal: { id: string; mealType: string; title: string | null }
}
export type ProgressDates = { from: string; to: string }
export const getPatientWeights = (id: string, params: ProgressDates) =>
  apiRequest<WeightEntry[]>(`/weight-entries/patients/${encodeURIComponent(id)}`, { params })
export const getPatientMealLogs = (id: string, params: ProgressDates) =>
  apiRequest<MealLog[]>(`/meal-logs/patients/${encodeURIComponent(id)}`, { params })
