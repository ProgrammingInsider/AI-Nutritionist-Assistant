const colors: Record<string, string> = {
  active: 'bg-primary-100 text-primary-800',
  validated: 'bg-blue-100 text-blue-800',
  approved: 'bg-indigo-100 text-indigo-800',
  draft: 'bg-slate-100 text-slate-700',
  pending_validation: 'bg-amber-100 text-amber-800',
  expired: 'bg-slate-100 text-slate-600',
  deactivated: 'bg-slate-100 text-slate-600',
  superseded: 'bg-slate-100 text-slate-600',
  rejected: 'bg-rose-100 text-rose-800',
}

export function MealPlanStatus({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${colors[status] ?? 'bg-slate-100 text-slate-700'}`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  )
}
