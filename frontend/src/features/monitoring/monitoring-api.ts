import { apiRequest } from '../../lib/api-client'
export type MonitoringSummary = {
  summary: string
  suggestedNextSteps: string[]
  source: 'gemini' | 'fallback'
  generatedAt: string
}
export type MonitoringRecord = {
  id: string
  kind: 'difficulty' | 'follow_up' | 'progress'
  category: string | null
  note: string | null
  dueDate: string | null
  status: 'open' | 'reviewed' | 'completed'
  createdAt: string
  reviewedAt: string | null
  reviewNote: string | null
  evidence: Record<string, unknown> | null
  summary: MonitoringSummary | null
}
export type DifficultyReport = Pick<
  MonitoringRecord,
  'id' | 'category' | 'note' | 'status' | 'createdAt' | 'reviewedAt' | 'reviewNote'
>
export type ProgressSettings = { expectedWeeklyChange: number | null; tolerance: number; updatedAt: string }
export type ProgressAssessment = {
  outcome: 'deferred' | 'review' | 'within_range'
  reason: string
  evidence: Record<string, unknown>
}
export type MonitoringOverview = {
  records: MonitoringRecord[]
  settings: ProgressSettings | null
  assessment: ProgressAssessment
}
export const myDifficulties = () => apiRequest<DifficultyReport[]>('/patient-monitoring/me/difficulties')
export const reportDifficulty = (category: string, note: string) =>
  apiRequest('/patient-monitoring/me/difficulties', { method: 'POST', data: { category, note } })
const path = (id: string) => `/patient-monitoring/patients/${encodeURIComponent(id)}`
export const monitoringOverview = (id: string) => apiRequest<MonitoringOverview>(path(id))
export const scheduleFollowUp = (id: string, dueDate: string, note: string) =>
  apiRequest(`${path(id)}/follow-ups`, { method: 'POST', data: { dueDate, note } })
export const reviewRecord = (id: string, recordId: string, note: string) =>
  apiRequest(`${path(id)}/records/${encodeURIComponent(recordId)}/review`, { method: 'POST', data: { note } })
export const saveProgressSettings = (id: string, expectedWeeklyChange: number | null, tolerance: number) =>
  apiRequest(`${path(id)}/progress-settings`, { method: 'PATCH', data: { expectedWeeklyChange, tolerance } })
