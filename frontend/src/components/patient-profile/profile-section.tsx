import type { ReactNode } from 'react'

export function ProfileSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-base font-semibold text-slate-950">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  )
}

export function DetailGrid({ items }: { items: Array<{ label: string; value: ReactNode }> }) {
  return (
    <dl className="grid gap-5 sm:grid-cols-2">
      {items.map((item) => (
        <div key={item.label}>
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</dt>
          <dd className="mt-1 text-sm font-medium text-slate-800">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function TagList({
  items,
  emptyLabel = 'Not set',
  tone = 'default',
}: {
  items: string[]
  emptyLabel?: string
  tone?: 'default' | 'danger'
}) {
  if (!items.length) return <p className="text-sm text-slate-400">{emptyLabel}</p>
  const classes =
    tone === 'danger' ? 'bg-rose-50 text-rose-800 ring-rose-200' : 'bg-primary-50 text-primary-800 ring-primary-200'
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <span key={item} className={`rounded-full px-2.5 py-1 text-sm font-medium ring-1 ${classes}`}>
          {item}
        </span>
      ))}
    </div>
  )
}
