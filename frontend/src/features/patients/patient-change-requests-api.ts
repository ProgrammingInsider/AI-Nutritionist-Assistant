import { apiRequest } from '../../lib/api-client'

export type PatientChangeRequest = {
  id: string
  requestedChanges: Record<string, unknown>
  status: 'pending' | 'approved' | 'rejected'
  createdAt: string
  reviewedAt: string | null
  decisionReason: string | null
}

export const getPatientChangeRequests = (patientId: string) =>
  apiRequest<PatientChangeRequest[]>(`/patients/${encodeURIComponent(patientId)}/change-requests`)
export const reviewPatientChangeRequest = (id: string, decision: 'approve' | 'reject', decisionReason: string) =>
  apiRequest<PatientChangeRequest>(`/patients/change-requests/${encodeURIComponent(id)}/${decision}`, {
    method: 'POST',
    data: { decisionReason },
  })
