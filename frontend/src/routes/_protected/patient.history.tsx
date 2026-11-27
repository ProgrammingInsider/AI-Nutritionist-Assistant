import { Navigate, createFileRoute } from '@tanstack/react-router'

import { useAuthStore } from '../../auth/auth-store'
import { PatientMealHistory } from '../../features/patient-portal/patient-meal-history'

export const Route = createFileRoute('/_protected/patient/history')({ component: HistoryPage })

function HistoryPage() {
  const user = useAuthStore((state) => state.user)
  if (user?.role !== 'patient') return <Navigate to="/nutritionist" />
  return <PatientMealHistory />
}
