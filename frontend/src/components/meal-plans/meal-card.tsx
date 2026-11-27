import type { ReactNode } from 'react'
import type { PlanDetail } from '../../features/meal-plans/meal-plans-api'

export function MealCard({
  meal,
  badge,
  children,
}: {
  meal: PlanDetail['days'][number]['meals'][number]
  badge?: ReactNode
  children?: ReactNode
}) {
  return (
    <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{meal.mealType}</p>
          <h3 className="mt-1 break-words text-lg font-semibold text-[#021631]">{meal.title || meal.mealType}</h3>
        </div>
        {badge}
      </div>
      <ul className="mt-4 divide-y divide-slate-100">
        {meal.items.map((item) => (
          <li key={item.id} className="flex items-start justify-between gap-4 py-2.5 text-sm">
            <span className="min-w-0 break-words text-slate-700">{item.food.name}</span>
            <span className="shrink-0 font-medium text-slate-900">
              {item.portionQuantity === null ? 'Not calculated' : `${item.portionQuantity} ${item.portionUnit ?? ''}`}
            </span>
          </li>
        ))}
      </ul>
      {children}
    </article>
  )
}
