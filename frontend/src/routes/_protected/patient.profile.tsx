import { Navigate, createFileRoute } from '@tanstack/react-router'

import { useAuthStore } from '../../auth/auth-store'
import { PatientProfile } from '../../features/patient-portal/patient-profile'

export const Route = createFileRoute('/_protected/patient/profile')({ component: ProfilePage })

function ProfilePage() {
  const user = useAuthStore((state) => state.user)
  if (user?.role !== 'patient') return <Navigate to="/nutritionist" />
  return <PatientProfile />
}
