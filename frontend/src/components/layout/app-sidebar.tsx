import { Link } from '@tanstack/react-router'

import type { UserRole } from '../../auth/auth-store'

type NavItem = { to: string; label: string; exact?: boolean }

const nutritionistItems: NavItem[] = [
  { to: '/nutritionist', label: 'Dashboard' },
  { to: '/nutritionist/patients', label: 'Patients', exact: false },
  { to: '/nutritionist/meal-plans', label: 'Meal plans', exact: false },
  { to: '/nutritionist/foods', label: 'Food library', exact: false },
  { to: '/nutritionist/adaptive-reviews', label: 'Adaptive reviews' },
]

const patientItems: NavItem[] = [
  { to: '/patient', label: "Today's plan" },
  { to: '/patient/plans', label: 'My plan' },
  { to: '/patient/progress', label: 'Progress' },
  { to: '/patient/history', label: 'Meal history' },
  { to: '/patient/profile', label: 'Profile' },
]

function NavigationLinks({ role }: { role: UserRole }) {
  const items = role === 'nutritionist' ? nutritionistItems : patientItems
  return items.map((item) => (
    <Link
      key={item.to}
      to={item.to as never}
      activeOptions={{ exact: item.exact ?? true }}
      className="rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-primary-50 hover:text-primary-800"
      activeProps={{ className: 'rounded-xl bg-primary-100 px-3 py-2.5 text-sm font-semibold text-primary-900' }}
    >
      {item.label}
    </Link>
  ))
}

export const SIDEBAR_ID = 'app-sidebar'

export function AppSidebar({ role, open, onClose }: { role: UserRole; open: boolean; onClose: () => void }) {
  const label = role === 'nutritionist' ? 'Nutritionist portal' : 'Patient portal'
  return (
    <>
      {open && <div className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden" aria-hidden="true" onClick={onClose} />}
      <aside
        id={SIDEBAR_ID}
        className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-64 shrink-0 flex-col overflow-hidden border-r border-slate-200 bg-white shadow-xl transition-[transform,visibility] duration-300 lg:static lg:visible lg:translate-x-0 lg:shadow-none ${open ? 'visible translate-x-0' : 'invisible -translate-x-full'}`}
      >
        <div className="flex shrink-0 items-start justify-between border-b border-slate-200 px-6 py-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary-700">AI Nutritionist</p>
            <p className="mt-2 text-sm font-medium text-slate-600">{label}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="-mr-2 -mt-1 rounded-lg px-2 py-1 text-xl leading-none text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
          >
            ×
          </button>
        </div>
        <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-4" aria-label="Main navigation">
          <NavigationLinks role={role} />
        </nav>
      </aside>
    </>
  )
}

export function SidebarToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={open ? 'Close navigation' : 'Open navigation'}
      aria-expanded={open}
      aria-controls={SIDEBAR_ID}
      className="-ml-2 flex h-9 w-9 shrink-0 flex-col items-center justify-center gap-1 rounded-lg hover:bg-slate-100 lg:hidden"
    >
      <span className="block h-0.5 w-5 rounded bg-slate-700" />
      <span className="block h-0.5 w-5 rounded bg-slate-700" />
      <span className="block h-0.5 w-5 rounded bg-slate-700" />
    </button>
  )
}
