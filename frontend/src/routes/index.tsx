import { Navigate, createFileRoute } from '@tanstack/react-router'

import { useAuthStore } from '../auth/auth-store'

export const Route = createFileRoute('/')({ component: HomePage })

function HomePage() {
  const user = useAuthStore((state) => state.user)
  if (!user) return <Navigate to="/login" />
  return <Navigate to={user.role === 'nutritionist' ? '/nutritionist' : '/patient'} />
}
