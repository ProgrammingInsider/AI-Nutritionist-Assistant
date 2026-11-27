import { apiRequest } from '../../lib/api-client'

export type PatientSummary = {
  id: string
  currentWeightKg: number | null
  goals: string[]
  activityLevel: string | null
  mealsPerDay: number | null
  user: {
    id: string
    email: string
    displayName: string
  }
}

export type PatientDetail = PatientSummary & {
  heightCm: number | null
  dateOfBirth: string | null
  sex: string | null
  healthNotes: string | null
  allergies: string[]
  prohibitedFoods: string[]
  dietaryRestrictions: string[]
  preferences: string[]
  weeklyBudget: number | null
}

export function getPatients(search?: string) {
  return apiRequest<PatientSummary[]>('/patients', {
    params: search ? { search } : undefined,
  })
}

export function getPatient(patientId: string) {
  return apiRequest<PatientDetail>(`/patients/${patientId}`)
}

export type CreatePatientInput = {
  displayName: string
  email: string
  password: string
  heightCm?: number
  currentWeightKg?: number
  dateOfBirth?: string
  sex?: string
  goals?: string[]
  activityLevel?: string
  healthNotes?: string
  allergies?: string[]
  prohibitedFoods?: string[]
  dietaryRestrictions?: string[]
  preferences?: string[]
  weeklyBudget?: number
  mealsPerDay?: number
}

export function createPatient(input: CreatePatientInput) {
  return apiRequest<PatientDetail>('/patients', { method: 'POST', data: input })
}

export type PatientAssessmentInput = {
  heightCm: number | null
  currentWeightKg: number | null
  dateOfBirth: string | null
  sex: string | null
  goals: string[]
  activityLevel: string | null
  healthNotes: string | null
  allergies: string[]
  prohibitedFoods: string[]
  dietaryRestrictions: string[]
  preferences: string[]
  weeklyBudget: number | null
  mealsPerDay: number | null
}

export function updatePatientAssessment(patientId: string, input: PatientAssessmentInput) {
  return apiRequest<PatientDetail>(`/patients/${encodeURIComponent(patientId)}`, { method: 'PATCH', data: input })
}
