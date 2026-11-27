import { Navigate, createFileRoute } from '@tanstack/react-router'

import { useAuthStore } from '../../auth/auth-store'
import { AdaptiveReviews } from '../../features/adaptive-reviews/adaptive-reviews'

const optionalId = (value: unknown) => (typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value) ? value : undefined)
export const Route = createFileRoute('/_protected/nutritionist/adaptive-reviews')({
  component: AdaptiveReviewsPage,
  validateSearch: (search: Record<string, unknown>): { patientId?: string; proposalId?: string } => ({
    patientId: optionalId(search.patientId),
    proposalId: optionalId(search.proposalId),
  }),
})

function AdaptiveReviewsPage() {
  const search = Route.useSearch()
  const user = useAuthStore((state) => state.user)
  if (user?.role !== 'nutritionist') return <Navigate to="/patient" />
  return (
    <AdaptiveReviews
      key={`${search.patientId ?? ''}:${search.proposalId ?? ''}`}
      initialPatientId={search.patientId}
      initialProposalId={search.proposalId}
    />
  )
}
