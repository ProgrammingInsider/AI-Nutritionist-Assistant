import { Outlet, createFileRoute, redirect, useNavigate, useRouterState } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

import { logout } from '../auth/auth-session'
import { authStore, useAuthStore } from '../auth/auth-store'
import { AppSidebar, SidebarToggle } from '../components/layout/app-sidebar'
import { NotificationBell } from '../components/notifications/notification-bell'

export const Route = createFileRoute('/_protected')({
  beforeLoad: () => {
    const { accessToken, isRestoring } = authStore.getState()
    if (!isRestoring && !accessToken) throw redirect({ to: '/login' })
  },
  component: ProtectedLayout,
})

function ProtectedLayout() {
  const navigate = useNavigate()
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const listTitle = (
    {
      '/nutritionist/patients': 'Patients',
      '/nutritionist/foods': 'Food library',
      '/nutritionist/meal-plans': 'Meal plans',
    } as Record<string, string>
  )[pathname.replace(/\/$/, '')]
  const user = useAuthStore((state) => state.user)
  const isRestoring = useAuthStore((state) => state.isRestoring)
  const [sidebarOpen, setSidebarOpen] = useState(false)

  useEffect(() => {
    if (!isRestoring && !user) void navigate({ to: '/login' })
  }, [isRestoring, navigate, user])

  useEffect(() => setSidebarOpen(false), [pathname])
  useEffect(() => {
    if (!sidebarOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSidebarOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [sidebarOpen])

  if (!user) return null

  async function handleLogout() {
    await logout()
    await navigate({ to: '/login' })
  }

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-slate-50 text-slate-950">
      <AppSidebar role={user.role} open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="relative z-0 flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="shrink-0 border-b border-slate-200 bg-white lg:border-b-0">
          <div className="flex items-center justify-between gap-3 px-5 py-4 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <SidebarToggle open={sidebarOpen} onToggle={() => setSidebarOpen((open) => !open)} />
              {listTitle ? (
                <h1 className="truncate text-xl font-semibold tracking-tight text-slate-900">{listTitle}</h1>
              ) : (
                <span className="truncate text-sm font-medium text-slate-500">
                  {user.role === 'nutritionist' ? 'Nutritionist workspace' : 'Patient portal'}
                </span>
              )}
            </div>
            <div className="flex items-center gap-4 text-sm">
              <NotificationBell key={user.id} user={user} />
              <span className="hidden text-slate-600 sm:inline">{user.displayName}</span>
              <button
                className="font-medium text-primary-700 hover:text-primary-900"
                type="button"
                onClick={() => void handleLogout()}
              >
                Log out
              </button>
            </div>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto px-5 py-6 lg:px-10">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
