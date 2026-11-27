import { apiRequest } from '../../lib/api-client'
import type { PatientAssessmentInput, PatientDetail } from '../patients/patients-api'
import type { PatientChangeRequest } from '../patients/patient-change-requests-api'

export const getMyProfile = () => apiRequest<PatientDetail>('/patients/me')
export const getMyProfileRequests = () => apiRequest<PatientChangeRequest[]>('/patients/me/change-requests')
export const submitMyProfileRequest = (data: Partial<PatientAssessmentInput>) =>
  apiRequest<PatientChangeRequest>('/patients/me/change-requests', { method: 'POST', data })
