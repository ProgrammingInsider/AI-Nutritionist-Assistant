import { apiRequest } from '../../lib/api-client'

export type AttentionType = 'difficulty' | 'follow_up' | 'progress' | 'plan_review' | 'adaptive_review' | 'plan_expiry'
export type AttentionItem = { id: string; patientId: string; patientName: string; date: string }
export type NutritionistDashboard = {
  date: string
  counts: { patients: number; activePlans: number; pendingPlans: number; pendingProposals: number }
  attentionGroups: { type: AttentionType; total: number; items: AttentionItem[] }[]
  previewLimit: number
}
export type PatientDashboard = {
  date: string
  currentPlan: {
    id: string
    dailyEnergyKcal: number
    startDate: string
    effectiveUntil: string
    numberOfDays: number
    isRecurring: boolean
  } | null
  latestWeight: { weightKg: number; recordedDate: string } | null
  mealProgress: { total: number; completed: number; recorded: number }
}
export const getNutritionistDashboard = () => apiRequest<NutritionistDashboard>('/dashboard/nutritionist')
export const getPatientDashboard = (date: string) =>
  apiRequest<PatientDashboard>('/dashboard/patient', { params: { date } })
