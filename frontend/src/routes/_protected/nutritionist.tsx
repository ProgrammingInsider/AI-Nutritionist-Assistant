import { Navigate, Outlet, createFileRoute } from '@tanstack/react-router'

import { useAuthStore } from '../../auth/auth-store'

export const Route = createFileRoute('/_protected/nutritionist')({ component: NutritionistLayout })

function NutritionistLayout() {
  const user = useAuthStore((state) => state.user)
  if (user?.role !== 'nutritionist') return <Navigate to="/patient" />
  return <Outlet />
}
