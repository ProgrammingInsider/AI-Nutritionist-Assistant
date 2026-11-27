import { Link } from '@tanstack/react-router'
import { useIsMutating } from '@tanstack/react-query'

import { DetailGrid } from '../../components/patient-profile/profile-section'
import { Modal } from '../../components/ui/modal'
import type { EnergyProposal } from './adaptive-reviews-api'
import { ProposalReview } from './proposal-review'

const dateTime = (value: string) => new Date(value).toLocaleString()
const numberText = (value: unknown, suffix = '') =>
  typeof value === 'number' && Number.isFinite(value) ? `${value.toLocaleString()}${suffix}` : 'Not recorded'
const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value : 'Not recorded')

export function ProposalDetails({
  proposal,
  patientId,
  patientName,
  onClose,
}: {
  proposal: EnergyProposal
  patientId: string
  patientName: string
  onClose: () => void
}) {
  const busy = useIsMutating({ mutationKey: ['energy-proposal-review', proposal.id] }) > 0
  const evidence = proposal.evidence
  return (
    <Modal open title="Energy-target proposal" onClose={onClose} busy={busy}>
      <div className="space-y-6">
        <div>
          <p className="font-medium text-slate-900">{patientName}</p>
          <p className="mt-1 text-sm text-slate-500">
            Submitted {dateTime(proposal.createdAt)} · <span className="capitalize">{proposal.status}</span>
          </p>
        </div>
        <section className="rounded-xl bg-primary-50 p-4">
          <h3 className="mb-4 font-semibold text-primary-900">Proposed adjustment</h3>
          <DetailGrid
            items={[
              { label: 'Current target', value: numberText(proposal.currentEnergyKcal, ' kcal/day') },
              { label: 'Proposed target', value: numberText(proposal.proposedEnergyKcal, ' kcal/day') },
              {
                label: 'Change',
                value: `${proposal.adjustmentKcal > 0 ? '+' : ''}${numberText(proposal.adjustmentKcal, ' kcal/day')}`,
              },
              { label: 'Confidence', value: <span className="capitalize">{proposal.confidence}</span> },
            ]}
          />
          <p className="mt-4 text-xs leading-5 text-primary-900">
            This proposal does not change the active plan. A generated replacement plan requires separate review and
            approval.
          </p>
        </section>
        <section>
          <h3 className="mb-4 font-semibold text-slate-900">Evidence at assessment</h3>
          <DetailGrid
            items={[
              { label: 'Observation start', value: text(evidence.observationStartDate) },
              { label: 'Observation end', value: text(evidence.observationEndDate) },
              { label: 'Observation period', value: numberText(evidence.observationDays, ' days') },
              { label: 'Weight entries', value: numberText(evidence.weightEntryCount) },
              { label: 'Completed days', value: numberText(evidence.usableDays) },
              { label: 'Expected days', value: numberText(evidence.expectedDays) },
              {
                label: 'Completed-day completeness',
                value:
                  typeof evidence.dayCompleteness === 'number'
                    ? numberText(Number((evidence.dayCompleteness * 100).toFixed(1)), '%')
                    : 'Not recorded',
              },
              { label: 'Weight trend', value: numberText(evidence.weightTrendKgPerWeek, ' kg/week') },
              { label: 'Activity level', value: text(evidence.activityLevel) },
            ]}
          />
          <p className="mt-4 text-xs leading-5 text-slate-500">
            Negative weight trends mean weight decreased; positive trends mean weight increased. These are the saved
            assessment results, not a live recalculation.
          </p>
        </section>
        <section>
          <h3 className="font-semibold text-slate-900">Explanation</h3>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-600">
            {proposal.explanation || 'No explanation recorded.'}
          </p>
        </section>
        <section>
          <h3 className="font-semibold text-slate-900">Uncertainty</h3>
          {proposal.uncertainty.length ? (
            <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-600">
              {proposal.uncertainty.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-slate-500">No additional uncertainty recorded.</p>
          )}
        </section>
        {proposal.status !== 'pending' && (
          <section className="rounded-lg border border-slate-200 p-4">
            <h3 className="font-semibold text-slate-900">Review decision</h3>
            <p className="mt-2 text-sm text-slate-600">
              Reviewed: {proposal.reviewedAt ? dateTime(proposal.reviewedAt) : 'Not recorded'}
            </p>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-600">
              Reason: {proposal.reviewReason || 'No reason recorded.'}
            </p>
          </section>
        )}
        <ProposalReview key={proposal.id} proposal={proposal} patientId={patientId} />
        {!busy && (
          <div className="flex flex-wrap gap-4 border-t border-slate-200 pt-4">
            {proposal.sourceMealPlan && (
              <Link
                to="/nutritionist/meal-plans/$planId"
                params={{ planId: proposal.sourceMealPlan.id }}
                className="text-sm font-medium text-primary-700 underline"
              >
                View source plan
              </Link>
            )}
            {proposal.resultingMealPlan && (
              <Link
                to="/nutritionist/meal-plans/$planId"
                params={{ planId: proposal.resultingMealPlan.id }}
                className="text-sm font-medium text-primary-700 underline"
              >
                View resulting plan
              </Link>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
