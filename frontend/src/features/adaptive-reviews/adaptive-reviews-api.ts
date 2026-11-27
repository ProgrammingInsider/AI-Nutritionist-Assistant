import { apiRequest } from '../../lib/api-client'

export type ProposalStatus = 'pending' | 'approved' | 'rejected' | 'deferred'

export type EnergyProposalSummary = {
  id: string
  createdAt: string
  currentEnergyKcal: number
  proposedEnergyKcal: number
  adjustmentKcal: number
  status: ProposalStatus
}

export type EnergyProposal = EnergyProposalSummary & {
  confidence: 'low' | 'moderate'
  explanation: string
  evidence: Record<string, unknown>
  uncertainty: string[]
  reviewedAt: string | null
  reviewReason: string | null
  sourceMealPlan: { id: string }
  resultingMealPlan: { id: string } | null
}

export const getEnergyProposals = (patientId: string) =>
  apiRequest<EnergyProposal[]>(`/patients/${encodeURIComponent(patientId)}/adaptive-energy/proposals`)

export type EnergyAssessmentResult =
  | { outcome: 'deferred'; reason: string; evidence: Record<string, unknown>; uncertainty: string[] }
  | {
      outcome: 'proposal'
      proposal: EnergyProposalSummary & {
        explanation: string
        evidence: Record<string, unknown>
        uncertainty: string[]
      }
    }

export const assessPatientEnergy = (patientId: string, bypassWeightChangeCheck = false) =>
  apiRequest<EnergyAssessmentResult>(`/patients/${encodeURIComponent(patientId)}/adaptive-energy/assess`, {
    method: 'POST',
    data: { bypassWeightChangeCheck },
  })

export type ProposalDecision = 'approve' | 'reject' | 'defer'
export type GenerationAttempt = {
  attempt: number
  reason: string
  validationSummary?: {
    globalChecks?: Array<{ status: string; message: string }>
    days?: Array<{ dayNumber: number; checks: Array<{ status: string; message: string }> }>
  } | null
}
export type ProposalReviewResult =
  | { outcome: 'approved'; proposal: EnergyProposal; plan: { id: string } }
  | { outcome: 'reviewed'; proposal: EnergyProposal }
  | { outcome: 'recovery_escalated'; escalation: { id: string; reason: string; attempts?: GenerationAttempt[] } }

export async function reviewEnergyProposal(
  id: string,
  decision: ProposalDecision,
  reason: string,
): Promise<ProposalReviewResult> {
  const url = `/adaptive-energy/proposals/${encodeURIComponent(id)}/${decision}`
  const options = { method: 'POST', data: { reason: reason.trim() } }
  if (decision === 'approve') return apiRequest<Exclude<ProposalReviewResult, { outcome: 'reviewed' }>>(url, options)
  return { outcome: 'reviewed', proposal: await apiRequest<EnergyProposal>(url, options) }
}
