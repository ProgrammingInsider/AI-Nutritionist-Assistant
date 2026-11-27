import { apiRequest } from '../../lib/api-client'
import type { PlanDetail } from '../meal-plans/meal-plans-api'
import type { MealLog } from '../patients/patient-progress-api'

export type ScheduledMenu = { actualDate: string; mealPlan: PlanDetail; templateDay: PlanDetail['days'][number] }
export type MealStatus = 'completed' | 'skipped' | 'partial' | 'substituted'
export type MealLogInput = { status: MealStatus; consumedPercent?: number; note?: string }
export type PatientMealLog = Omit<MealLog, 'status'> & { status: MealStatus; mealPlan: { id: string } }

export const getMyMenu = (date: string) => apiRequest<ScheduledMenu>('/meal-plans/me/menu', { params: { date } })
export const getMyMealLogs = (date: string) =>
  apiRequest<PatientMealLog[]>('/meal-logs/me', { params: { from: date, to: date } })
export const getMyMealHistory = (params: { from: string; to: string }) =>
  apiRequest<PatientMealLog[]>('/meal-logs/me', { params })
export const saveMyMealLog = (date: string, mealId: string, data: MealLogInput) =>
  apiRequest<PatientMealLog[]>(`/meal-logs/me/dates/${date}/meals/${encodeURIComponent(mealId)}`, {
    method: 'PUT',
    data,
  })
export const completeMyDay = (date: string) =>
  apiRequest<PatientMealLog[]>(`/meal-logs/me/dates/${date}`, { method: 'PUT', data: { status: 'completed' } })

export const getMyPublishedPlans = () =>
  apiRequest<import('../../components/meal-plans/plan-calendar').CalendarPlan[]>('/meal-plans/me/plans')
