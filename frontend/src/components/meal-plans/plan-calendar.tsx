import { useState, type ReactNode } from 'react'

import type { NutritionSummary, NutritionTotals, PlanDetail } from '../../features/meal-plans/meal-plans-api'

const dayMs = 86_400_000
const dateKey = (date: Date) => date.toISOString().slice(0, 10)
const parseDate = (date: string) => new Date(`${date}T00:00:00.000Z`)

export type CalendarPlan = Pick<
  PlanDetail,
  'id' | 'status' | 'startDate' | 'effectiveUntil' | 'numberOfDays' | 'isRecurring' | 'dailyEnergyKcal' | 'days'
>

function dayNumberFor(plan: CalendarPlan, date: string): number | null {
  if (
    !plan.startDate ||
    !plan.effectiveUntil ||
    date < plan.startDate ||
    date > plan.effectiveUntil ||
    plan.numberOfDays < 1
  )
    return null
  const elapsed = Math.round((parseDate(date).getTime() - parseDate(plan.startDate).getTime()) / dayMs)
  if (!plan.isRecurring && elapsed >= plan.numberOfDays) return null
  return (elapsed % plan.numberOfDays) + 1
}

export function PlanCalendar({
  plan,
  nutrition,
  renderDayMeals,
  initialDate: requestedDate,
}: {
  plan: CalendarPlan
  nutrition?: NutritionSummary
  renderDayMeals?: (date: string, day: CalendarPlan['days'][number]) => ReactNode
  initialDate?: string
}) {
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const activeToday = plan.status === 'active' && dayNumberFor(plan, today) !== null
  const requestedDay = requestedDate && dayNumberFor(plan, requestedDate) !== null ? requestedDate : null
  const initialDate = requestedDay ?? (activeToday ? today : (plan.startDate ?? today))
  const [view, setView] = useState(() => initialDate.slice(0, 7))
  const [selected, setSelected] = useState<string | null>(() => requestedDay ?? (activeToday ? today : null))
  const [year, month] = view.split('-').map(Number)
  const first = new Date(Date.UTC(year, month - 1, 1))
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const firstOffset = (first.getUTCDay() + 6) % 7
  const label = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(first)
  const selectedNumber = selected ? dayNumberFor(plan, selected) : null
  const selectedDay = plan.days.find((day) => day.dayNumber === selectedNumber)
  const selectedNutrition = nutrition?.days.find((day) => day.dayNumber === selectedNumber)

  function moveMonth(offset: number) {
    setView(dateKey(new Date(Date.UTC(year, month - 1 + offset, 1))).slice(0, 7))
  }

  return (
    <section className="mt-6" aria-label="Plan calendar and day details">
      {(!plan.startDate || !plan.effectiveUntil) && (
        <p className="mt-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
          This plan has no complete effective schedule. Dates cannot be selected.
        </p>
      )}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <h2 className="mb-5 text-sm font-medium text-[#021631]/60">Plan calendar</h2>
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => moveMonth(-1)}
              aria-label="Previous month"
              className="rounded-lg border border-slate-200 px-3 py-2 text-slate-700 hover:bg-slate-50"
            >
              ‹
            </button>
            <h3 className="text-lg font-semibold text-slate-950">{label}</h3>
            <button
              type="button"
              onClick={() => moveMonth(1)}
              aria-label="Next month"
              className="rounded-lg border border-slate-200 px-3 py-2 text-slate-700 hover:bg-slate-50"
            >
              ›
            </button>
          </div>
          <div className="mt-5 grid grid-cols-7 gap-1 sm:gap-2">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((name) => (
              <div key={name} className="py-2 text-center text-xs font-semibold text-slate-500">
                {name}
              </div>
            ))}
            {Array.from({ length: firstOffset }, (_, index) => (
              <div key={`blank-${index}`} />
            ))}
            {Array.from({ length: days }, (_, index) => {
              const date = dateKey(new Date(Date.UTC(year, month - 1, index + 1)))
              const number = dayNumberFor(plan, date)
              const isToday = date === today
              const isSelected = date === selected
              return (
                <button
                  key={date}
                  type="button"
                  disabled={number === null}
                  onClick={() => setSelected(date)}
                  aria-pressed={isSelected}
                  aria-label={`${date}${number === null ? ', outside plan' : `, plan day ${number}`}${isToday ? ', today' : ''}`}
                  className={`min-h-16 rounded-xl border p-1 text-left transition sm:min-h-20 sm:p-2 ${isSelected ? 'border-primary-700 bg-primary-700 text-white' : number !== null ? 'border-primary-100 bg-primary-50 text-slate-900 hover:border-primary-400' : 'cursor-not-allowed border-transparent bg-slate-50 text-slate-300'} ${isToday && !isSelected ? 'ring-2 ring-primary-500' : ''}`}
                >
                  <span className="block text-sm font-semibold">{index + 1}</span>
                  {number !== null && (
                    <span
                      className={`mt-1 block text-[10px] sm:text-xs ${isSelected ? 'text-primary-100' : 'text-primary-700'}`}
                    >
                      Day {number}
                    </span>
                  )}
                  {isToday && (
                    <span className={`block text-[10px] ${isSelected ? 'text-white' : 'text-primary-700'}`}>Today</span>
                  )}
                </button>
              )
            })}
          </div>
          <p className="mt-4 text-xs text-slate-500">
            Select a planned date to see its meals. Shaded dates are outside the plan.
          </p>
        </div>
        <aside
          aria-live="polite"
          className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-6 shadow-sm xl:sticky xl:top-0"
        >
          {!selected ? (
            <>
              <h3 className="font-semibold text-slate-950">Day details</h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                Select a planned date to view its meals and nutrition.
              </p>
            </>
          ) : !selectedDay ? (
            <>
              <h3 className="font-semibold">Plan day unavailable</h3>
              <p className="mt-2 text-sm text-slate-600">No saved meals were found for this date's plan day.</p>
            </>
          ) : (
            <>
              <p className="text-xs font-semibold uppercase tracking-wide text-primary-700">
                Plan day {selectedDay.dayNumber}
              </p>
              <h3 className="mt-1 text-lg font-semibold text-slate-950">
                {new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeZone: 'UTC' }).format(parseDate(selected))}
              </h3>
              {selectedNutrition && (
                <div className="mt-4 rounded-lg bg-primary-50 p-4">
                  <p className="text-xs font-medium text-primary-800">Daily nutrition</p>
                  <p className="mt-1 text-2xl font-semibold tracking-tight text-primary-900">
                    {selectedNutrition.totals.caloriesKcal}
                    <span className="ml-1 text-sm font-normal">kcal</span>
                  </p>
                  <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                    {(
                      [
                        ['Protein', selectedNutrition.totals.proteinG],
                        ['Carbs', selectedNutrition.totals.carbohydratesG],
                        ['Fat', selectedNutrition.totals.fatG],
                        ['Fibre', selectedNutrition.totals.fibreG],
                      ] as const
                    ).map(([label, value]) => (
                      <div key={label}>
                        <dt className="text-primary-800/70">{label}</dt>
                        <dd className="mt-1 text-sm font-medium text-primary-900">{value} g</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
              {!renderDayMeals && selectedDay.meals.length === 0 && (
                <p className="mt-4 text-sm text-slate-500">No meals recorded for this day.</p>
              )}
              {renderDayMeals
                ? renderDayMeals(selected, selectedDay)
                : selectedDay.meals.map((meal) => {
                    const mealTotals = selectedNutrition?.meals.find((item) => item.mealId === meal.id)?.totals
                    return (
                      <div key={meal.id} className="mt-5 border-t border-slate-100 pt-4">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{meal.mealType}</p>
                        <h4 className="mt-1 font-semibold text-slate-900">{meal.title || meal.mealType}</h4>
                        {mealTotals && <Totals totals={mealTotals} />}
                        <ul className="mt-3 space-y-1 text-sm text-slate-600">
                          {meal.items.map((item) => (
                            <li key={item.id}>
                              {item.food.name} —{' '}
                              {item.portionQuantity === null
                                ? 'Portion not calculated'
                                : `${item.portionQuantity} ${item.portionUnit ?? ''}`}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )
                  })}
            </>
          )}
        </aside>
      </div>
    </section>
  )
}

function Totals({ totals }: { totals: NutritionTotals }) {
  return (
    <p className="mt-2 text-sm leading-6 text-slate-600">
      {totals.caloriesKcal} kcal · Protein {totals.proteinG} g · Carbs {totals.carbohydratesG} g · Fat {totals.fatG} g ·
      Fibre {totals.fibreG} g
    </p>
  )
}
