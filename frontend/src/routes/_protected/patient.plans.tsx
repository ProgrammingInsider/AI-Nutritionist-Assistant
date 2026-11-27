import { Navigate, createFileRoute } from '@tanstack/react-router'
import { useAuthStore } from '../../auth/auth-store'
import { PatientPlans } from '../../features/patient-portal/patient-plans'

export const Route = createFileRoute('/_protected/patient/plans')({
  component: PlansPage,
  validateSearch: (search: Record<string, unknown>): { planId?: string; date?: string } => {
    const planId =
      typeof search.planId === 'string' &&
      /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(search.planId)
        ? search.planId.toLowerCase()
        : undefined
    const timestamp = typeof search.date === 'string' ? Date.parse(`${search.date}T00:00:00.000Z`) : NaN
    const date =
      typeof search.date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(search.date) &&
      Number.isFinite(timestamp) &&
      new Date(timestamp).toISOString().slice(0, 10) === search.date
        ? search.date
        : undefined
    return { planId, date }
  },
})
function PlansPage() {
  const user = useAuthStore((state) => state.user)
  if (user?.role !== 'patient') return <Navigate to="/nutritionist" />
  return <PatientPlans />
}
