import { apiRequest } from '../../lib/api-client'
import type { ProgressDates, WeightEntry } from '../patients/patient-progress-api'

export const getMyWeights = (params: ProgressDates) => apiRequest<WeightEntry[]>('/weight-entries/me', { params })
export const saveMyWeight = (date: string, data: { weightKg: number; note?: string }) =>
  apiRequest<WeightEntry>(`/weight-entries/me/${date}`, { method: 'PUT', data })
