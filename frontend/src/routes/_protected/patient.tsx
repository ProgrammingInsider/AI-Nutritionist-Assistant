import { Navigate, Outlet, createFileRoute } from '@tanstack/react-router'

import { useAuthStore } from '../../auth/auth-store'

export const Route = createFileRoute('/_protected/patient')({ component: PatientLayout })

function PatientLayout() {
  const user = useAuthStore((state) => state.user)
  if (user?.role !== 'patient') return <Navigate to="/nutritionist" />
  return <Outlet />
}
