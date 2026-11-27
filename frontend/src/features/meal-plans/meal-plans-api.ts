import { apiRequest } from '../../lib/api-client'

export type MealPlanSummary = {
  id: string
  status: string
  startDate: string | null
  effectiveUntil: string | null
  numberOfDays: number
  dailyEnergyKcal: number
}

export type NutritionistMealPlanSummary = MealPlanSummary & {
  patient: { id: string; displayName: string }
  isRecurring: boolean
  createdAt: string
}

export function getMealPlans() {
  return apiRequest<NutritionistMealPlanSummary[]>('/meal-plans')
}

export function getPatientMealPlans(patientId: string) {
  return apiRequest<MealPlanSummary[]>(`/patients/${encodeURIComponent(patientId)}/meal-plans`)
}

export type ValidationCheck = {
  code: string
  status: string
  message: string
  actual?: number
  minimum?: number
  maximum?: number
  unit?: string
}
export type PlanDetail = MealPlanSummary & {
  patientProfile: { id: string; user: { displayName: string } }
  isRecurring: boolean
  validationSummary: {
    isValid: boolean
    checkedAt: string
    globalChecks: ValidationCheck[]
    days: Array<{ dayNumber: number; isValid: boolean; checks: ValidationCheck[] }>
  } | null
  days: Array<{
    id: string
    dayNumber: number
    plannedDate: string | null
    meals: Array<{
      id: string
      mealType: string
      title: string | null
      items: Array<{ id: string; food: { name: string }; portionQuantity: number | null; portionUnit: string | null }>
    }>
  }>
}
export type NutritionTotals = {
  caloriesKcal: number
  proteinG: number
  carbohydratesG: number
  fatG: number
  fibreG: number
}
export type NutritionSummary = {
  days: Array<{ dayNumber: number; totals: NutritionTotals; meals: Array<{ mealId: string; totals: NutritionTotals }> }>
  planTotals: NutritionTotals
}
export type GeneratePlanInput = {
  numberOfDays: number
  startDate?: string
  isRecurring: boolean
  effectiveUntil?: string
  dailyEnergyKcal: number
  dailyProteinG?: number
  dailyCarbohydratesG?: number
  dailyFatG?: number
  dailyFibreG?: number
  dailyBudget?: number
  currency?: string
  cuisinePreference?: string
}
export type GenerationResult =
  | { outcome: 'validated'; attemptsUsed: number; plan: PlanDetail }
  | {
      outcome: 'escalated'
      attemptsUsed: number
      escalation: { reason: string; attempts: Array<{ attempt: number; reason: string }> }
    }

export const getPlan = (id: string) => apiRequest<PlanDetail>(`/meal-plans/${encodeURIComponent(id)}`)
export const getPlanNutrition = (id: string) =>
  apiRequest<NutritionSummary>(`/meal-plans/${encodeURIComponent(id)}/nutrition-summary`)
export const generatePlan = (patientId: string, data: GeneratePlanInput) =>
  apiRequest<GenerationResult>(`/patients/${encodeURIComponent(patientId)}/meal-plans/generate`, {
    method: 'POST',
    data,
  })
export const reviewPlan = (id: string, action: 'approve' | 'reject' | 'deactivate', reason: string) =>
  apiRequest<PlanDetail>(`/meal-plans/${encodeURIComponent(id)}/${action}`, {
    method: 'POST',
    data: action === 'approve' ? { note: reason } : { reason },
  })
