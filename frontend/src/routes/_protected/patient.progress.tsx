import { Navigate, createFileRoute } from '@tanstack/react-router'

import { useAuthStore } from '../../auth/auth-store'
import { PatientWeights } from '../../features/patient-portal/patient-weights'

export const Route = createFileRoute('/_protected/patient/progress')({ component: ProgressPage })

function ProgressPage() {
  const user = useAuthStore((state) => state.user)
  if (user?.role !== 'patient') return <Navigate to="/nutritionist" />
  return <PatientWeights />
}
