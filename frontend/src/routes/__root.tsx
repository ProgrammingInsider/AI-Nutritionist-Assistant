import { Outlet, createRootRoute } from '@tanstack/react-router'

import { useAuthStore } from '../auth/auth-store'

export const Route = createRootRoute({ component: RootLayout })

function RootLayout() {
  const isRestoring = useAuthStore((state) => state.isRestoring)
  if (isRestoring) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 text-sm font-medium text-slate-600">
        Restoring your session…
      </main>
    )
  }
  return <Outlet />
}
