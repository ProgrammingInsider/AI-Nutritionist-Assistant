import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'

import { ApiClientError } from '../../lib/api-client'
import { reviewEnergyProposal, type EnergyProposal, type ProposalDecision } from './adaptive-reviews-api'
import { GenerationEscalation } from './generation-escalation'

const labels: Record<ProposalDecision, string> = { approve: 'Approve', reject: 'Reject', defer: 'Defer' }
const descriptions: Record<ProposalDecision, string> = {
  approve:
    'Approval generates and validates a new draft using the proposed calorie target. You must review and approve that plan separately before it becomes active.',
  reject: 'This rejects the proposal. The active plan and its calorie target stay unchanged.',
  defer:
    'This closes the proposal as deferred. Run a new assessment when you are ready to reconsider. The active plan stays unchanged.',
}
const buttonClass = 'rounded-lg border px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50'

export function ProposalReview({ proposal, patientId }: { proposal: EnergyProposal; patientId: string }) {
  const client = useQueryClient()
  const [decision, setDecision] = useState<ProposalDecision | null>(null)
  const [reason, setReason] = useState('')
  const mutation = useMutation({
    mutationKey: ['energy-proposal-review', proposal.id],
    mutationFn: (input: { decision: ProposalDecision; reason: string }) =>
      reviewEnergyProposal(proposal.id, input.decision, input.reason),
    retry: false,
    onSuccess: (result) => {
      if (result.outcome !== 'recovery_escalated') {
        client.setQueryData<EnergyProposal[]>(['energy-proposals', patientId], (previous) =>
          previous?.map((entry) => (entry.id === proposal.id ? result.proposal : entry)),
        )
        setDecision(null)
        setReason('')
      }
    },
    onSettled: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['energy-proposals', patientId] }),
        client.invalidateQueries({ queryKey: ['meal-plans'] }),
        client.invalidateQueries({ queryKey: ['patient-meal-plans', patientId] }),
      ])
    },
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (decision && proposal.status === 'pending' && !mutation.isPending) mutation.mutate({ decision, reason })
  }
  const result = mutation.data
  return (
    <section className="space-y-4 border-t border-slate-200 pt-5" aria-label="Proposal review">
      {result?.outcome === 'approved' && (
        <div role="status" className="rounded-lg bg-primary-50 p-4 text-sm text-primary-900">
          <p>Proposal approved. A validated draft was generated; the active plan has not changed.</p>
          <Link
            to="/nutritionist/meal-plans/$planId"
            params={{ planId: result.plan.id }}
            className="mt-3 inline-block font-semibold underline"
          >
            Review generated draft
          </Link>
        </div>
      )}
      {result?.outcome === 'reviewed' && (
        <p role="status" className="rounded-lg bg-primary-50 p-4 text-sm text-primary-900">
          Proposal {result.proposal.status}. The active plan has not changed.
        </p>
      )}
      {result?.outcome === 'recovery_escalated' && (
        <GenerationEscalation reason={result.escalation.reason} attempts={result.escalation.attempts} />
      )}
      {mutation.isError && (
        <p role="alert" className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">
          {mutation.error instanceof ApiClientError
            ? mutation.error.message
            : 'The review request could not be completed. Check the proposal status before trying again.'}
        </p>
      )}
      {proposal.status === 'pending' && (
        <>
          {!decision ? (
            <div>
              <h3 className="mb-3 font-semibold text-slate-900">Review proposal</h3>
              <div className="flex flex-wrap gap-3">
                {(['approve', 'reject', 'defer'] as const).map((action) => (
                  <button
                    key={action}
                    type="button"
                    className={`${buttonClass} ${action === 'approve' ? 'border-primary-700 bg-primary-700 text-white' : action === 'reject' ? 'border-rose-300 text-rose-700' : 'border-slate-300 text-slate-700'}`}
                    onClick={() => {
                      mutation.reset()
                      setDecision(action)
                    }}
                  >
                    {labels[action]}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4 rounded-xl border border-slate-200 p-4">
              <h3 className="font-semibold text-slate-900">Confirm {labels[decision].toLowerCase()}</h3>
              <p className="text-sm leading-6 text-slate-600">{descriptions[decision]}</p>
              <label className="grid gap-2 text-sm font-medium text-slate-700">
                Reason (optional)
                <textarea
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  disabled={mutation.isPending}
                  maxLength={1000}
                  rows={3}
                  className="rounded-lg border border-slate-300 p-3 text-sm"
                />
              </label>
              {mutation.isPending && (
                <p role="status" className="text-sm text-slate-500">
                  {decision === 'approve'
                    ? 'Generating and validating the replacement draft. This may take a few moments...'
                    : 'Saving your decision...'}
                </p>
              )}
              <div className="flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  disabled={mutation.isPending}
                  className={`${buttonClass} border-slate-300 text-slate-700`}
                  onClick={() => {
                    setDecision(null)
                    mutation.reset()
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={mutation.isPending}
                  className={`${buttonClass} ${decision === 'reject' ? 'border-rose-700 bg-rose-700' : 'border-primary-700 bg-primary-700'} text-white`}
                >
                  {mutation.isPending ? 'Processing...' : `Confirm ${labels[decision].toLowerCase()}`}
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </section>
  )
}
