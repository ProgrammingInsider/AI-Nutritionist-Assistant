import type { ReactNode } from 'react'

export function ProfileStatCard({
  label,
  value,
  detail,
  accent = 'emerald',
}: {
  label: string
  value: string
  detail?: string
  accent?: 'emerald' | 'rose' | 'slate'
  icon?: ReactNode
}) {
  const accentClass = {
    emerald: 'bg-primary-50 text-primary-700',
    rose: 'bg-rose-50 text-rose-700',
    slate: 'bg-slate-100 text-slate-700',
  }[accent]

  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        <span className={`size-2 rounded-full ${accentClass}`} aria-hidden="true" />
      </div>
      <p className="mt-3 truncate text-xl font-bold tracking-tight text-slate-950" title={value}>
        {value}
      </p>
      {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
    </div>
  )
}
