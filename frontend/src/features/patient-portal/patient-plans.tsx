import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useState } from 'react'
import { PlanCalendar } from '../../components/meal-plans/plan-calendar'
import { Modal } from '../../components/ui/modal'
import { ApiClientError } from '../../lib/api-client'
import { getMyPublishedPlans } from './patient-plan-api'
import { CalendarMealRecords } from './calendar-meal-records'

export function PatientPlans() {
  const query = useQuery({ queryKey: ['my-published-plans'], queryFn: getMyPublishedPlans })
  const search = useSearch({ from: '/_protected/patient/plans' })
  const navigate = useNavigate()
  function setSelectedId(planId: string) {
    void navigate({ to: '/patient/plans', search: { planId: planId || undefined, date: undefined } })
  }
  const [historyOpen, setHistoryOpen] = useState(false)
  const plans = query.data ?? []
  const active = plans.find((plan) => plan.status === 'active')
  const previous = plans.filter((plan) => ['expired', 'superseded', 'deactivated'].includes(plan.status))
  const upcoming = plans.filter((plan) => plan.status === 'approved')
  const selected = plans.find((plan) => plan.id === search.planId) ?? active
  const historical = selected && ['expired', 'superseded', 'deactivated'].includes(selected.status)
  return (
    <section className="mx-auto max-w-6xl space-y-6 pb-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#021631]">My plan</h1>
          <p className="mt-2 text-sm text-slate-500">Browse your active plan's meals by date.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {query.isSuccess && previous.length > 0 && (
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700"
            >
              Previous plans
            </button>
          )}
          <Link to="/patient" className="rounded-lg bg-primary-700 px-4 py-2.5 text-sm font-semibold text-white">
            Record today's meals
          </Link>
        </div>
      </header>
      {query.isPending ? (
        <p role="status" className="text-sm text-slate-500">
          Loading your plan...
        </p>
      ) : query.isError ? (
        <div role="alert" className="rounded-xl bg-white p-6 text-sm text-rose-700">
          {query.error instanceof ApiClientError ? query.error.message : 'Could not load your plans.'}{' '}
          <button type="button" onClick={() => void query.refetch()} className="underline">
            Retry
          </button>
        </div>
      ) : (
        <>
          {upcoming.length > 0 && (
            <aside
              aria-label="Upcoming approved plans"
              className="space-y-3 rounded-xl border border-primary-100 bg-primary-50 p-4"
            >
              {upcoming.map((plan) => (
                <div key={plan.id} className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-primary-900">
                    Upcoming approved plan: {plan.startDate ?? 'Start date not set'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedId(plan.id)}
                    className="text-sm font-semibold text-primary-800 underline"
                  >
                    Preview plan
                  </button>
                </div>
              ))}
            </aside>
          )}
          {!selected ? (
            <div className="rounded-xl bg-white p-6">
              <h2 className="font-semibold">No active plan</h2>
              <p className="mt-2 text-sm text-slate-500">Your active plan will appear here when available.</p>
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-semibold text-slate-900">
                    {historical ? 'Previous plan' : selected.status === 'approved' ? 'Upcoming plan' : 'Active plan'}
                  </h2>
                  {selected.id !== active?.id && (
                    <button
                      type="button"
                      onClick={() => setSelectedId('')}
                      className="text-sm font-medium text-primary-700 underline"
                    >
                      {active ? 'Back to active plan' : 'Close preview'}
                    </button>
                  )}
                </div>
                <p className="mt-2 text-sm text-slate-600">
                  {selected.startDate ?? 'Start date not set'} to {selected.effectiveUntil ?? 'End date not set'}
                </p>
                <div className="mt-3 flex flex-wrap gap-3 text-sm text-slate-600">
                  <span className="capitalize">{selected.status.replace(/_/g, ' ')}</span>
                  <span>{selected.dailyEnergyKcal} kcal daily target</span>
                  <span>
                    {selected.isRecurring
                      ? 'Repeats every ' + selected.numberOfDays + ' days'
                      : selected.numberOfDays + '-day plan'}
                  </span>
                </div>
                <p className="mt-3 text-xs leading-5 text-slate-500">
                  {historical
                    ? 'Read-only history. Calendar dates show the saved schedule, not meals consumed.'
                    : selected.status === 'approved'
                      ? 'Read-only preview. This plan is not active yet.'
                      : 'Select today or a past date to record meals. Future dates are read-only.'}
                </p>
              </div>
              <PlanCalendar
                key={`${selected.id}:${search.date ?? ''}`}
                plan={selected}
                initialDate={search.date}
                renderDayMeals={(date, day) => (
                  <CalendarMealRecords key={`${selected.id}:${date}`} plan={selected} date={date} day={day} />
                )}
              />
            </>
          )}
        </>
      )}
      <Modal open={historyOpen} title="Previous plans" onClose={() => setHistoryOpen(false)}>
        <p className="mb-4 text-sm text-slate-500">
          Select a previous plan to view its calendar. These plans are read-only.
        </p>
        <ul className="space-y-3">
          {previous.map((plan) => (
            <li key={plan.id}>
              <button
                type="button"
                onClick={() => {
                  setSelectedId(plan.id)
                  setHistoryOpen(false)
                }}
                className="w-full rounded-lg border border-slate-200 p-4 text-left hover:border-primary-500 hover:bg-primary-50"
              >
                <span className="block text-sm font-medium text-slate-900">
                  {plan.startDate ?? 'Start not set'} to {plan.effectiveUntil ?? 'End not set'}
                </span>
                <span className="mt-1 block text-xs text-slate-500">
                  <span className="capitalize">{plan.status}</span> · {plan.numberOfDays}-day plan ·{' '}
                  {plan.dailyEnergyKcal} kcal daily target
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Modal>
    </section>
  )
}
