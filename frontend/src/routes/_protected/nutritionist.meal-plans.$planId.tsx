import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'

import { MealPlanStatus } from '../../components/meal-plans/meal-plan-status'
import { PlanCalendar } from '../../components/meal-plans/plan-calendar'
import { Modal } from '../../components/ui/modal'
import {
  getPlan,
  getPlanNutrition,
  reviewPlan,
  type PlanDetail,
  type ValidationCheck,
} from '../../features/meal-plans/meal-plans-api'
import { ApiClientError } from '../../lib/api-client'

export const Route = createFileRoute('/_protected/nutritionist/meal-plans/$planId')({ component: PlanDetailPage })

function PlanDetailPage() {
  const { planId } = Route.useParams()
  const plan = useQuery({ queryKey: ['meal-plan', planId], queryFn: () => getPlan(planId) })
  const nutrition = useQuery({
    queryKey: ['meal-plan-nutrition', planId],
    queryFn: () => getPlanNutrition(planId),
    enabled: !!plan.data,
  })
  return (
    <section className="mx-auto w-full max-w-[1400px] pb-10 text-[#021631]">
      <Link to="/nutritionist/meal-plans" className="text-sm font-medium text-primary-700">
        Back to meal plans
      </Link>
      {plan.isPending ? (
        <p className="mt-6" role="status">
          Loading plan…
        </p>
      ) : plan.isError ? (
        <div className="mt-6" role="alert">
          <p className="text-rose-700">
            {plan.error instanceof ApiClientError && plan.error.status === 404
              ? 'Meal plan not found.'
              : 'Unable to load the meal plan.'}
          </p>
          <button
            type="button"
            onClick={() => void plan.refetch()}
            className="mt-2 text-sm font-semibold text-primary-700"
          >
            Try again
          </button>
        </div>
      ) : (
        <>
          <PlanHeader plan={plan.data} />
          <details className="mt-4 rounded-lg border border-slate-200 bg-white px-5 py-3 text-sm">
            <summary className="cursor-pointer font-medium">
              Validation{' '}
              <span
                className={`ml-2 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${plan.data.validationSummary?.isValid ? 'bg-primary-50 text-primary-800' : 'bg-amber-50 text-amber-800'}`}
              >
                {plan.data.validationSummary
                  ? plan.data.validationSummary.isValid
                    ? 'Passed'
                    : 'Needs attention'
                  : 'Not validated'}
              </span>
              <span className="ml-3 text-xs font-normal text-slate-500">View checks</span>
            </summary>
            {plan.data.validationSummary ? (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <CheckList checks={plan.data.validationSummary.globalChecks ?? []} />
                {plan.data.validationSummary.days?.map((day) => (
                  <div key={day.dayNumber} className="mt-4">
                    <h3 className="font-medium">Day {day.dayNumber}</h3>
                    <CheckList checks={day.checks} />
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-slate-600">No validation result is recorded.</p>
            )}
          </details>
          {nutrition.isPending ? (
            <p className="mt-4 text-sm text-slate-600">Calculating nutrition…</p>
          ) : (
            nutrition.isError && (
              <p role="alert" className="mt-4 text-sm text-amber-800">
                Nutrition totals are unavailable.{' '}
                {nutrition.error instanceof ApiClientError ? nutrition.error.message : 'Please try again.'}{' '}
                <button onClick={() => void nutrition.refetch()} className="font-semibold underline" type="button">
                  Retry
                </button>
              </p>
            )
          )}
          <PlanCalendar key={plan.data.id} plan={plan.data} nutrition={nutrition.data} />
        </>
      )}
    </section>
  )
}

function CheckList({ checks }: { checks: ValidationCheck[] }) {
  return (
    <ul className="mt-2 space-y-1 text-sm">
      {checks.map((check, index) => (
        <li key={`${check.code}-${index}`}>
          <span className={check.status === 'pass' ? 'font-semibold text-primary-700' : 'font-semibold text-amber-700'}>
            {check.status}
          </span>{' '}
          · {check.message}
          {check.actual !== undefined ? ` (${check.actual}${check.unit ? ` ${check.unit}` : ''})` : ''}
        </li>
      ))}
    </ul>
  )
}

function PlanHeader({ plan }: { plan: PlanDetail }) {
  const client = useQueryClient()
  const [action, setAction] = useState<'approve' | 'reject' | 'deactivate' | null>(null)
  const [reason, setReason] = useState('')
  const mutation = useMutation({
    mutationFn: () => reviewPlan(plan.id, action!, reason.trim()),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['meal-plan', plan.id] }),
        client.invalidateQueries({ queryKey: ['meal-plans'] }),
        client.invalidateQueries({ queryKey: ['patient-meal-plans', plan.patientProfile.id] }),
      ])
      setAction(null)
      setReason('')
    },
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (action === 'reject' && !reason.trim()) return
    mutation.mutate()
  }
  function open(next: 'approve' | 'reject' | 'deactivate') {
    mutation.reset()
    setReason('')
    setAction(next)
  }
  return (
    <>
      <header className="mt-5 rounded-lg bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#021631]/50">Meal plan</p>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight">{plan.patientProfile.user.displayName}</h1>
              <MealPlanStatus status={plan.status} />
            </div>
            <Link
              to="/nutritionist/patients/$patientId"
              params={{ patientId: plan.patientProfile.id }}
              className="mt-2 inline-block text-xs font-medium text-primary-700 hover:underline"
            >
              View patient profile
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {plan.status === 'validated' && (
              <>
                <button
                  type="button"
                  onClick={() => open('approve')}
                  className="h-10 rounded-[10px] bg-primary-700 px-4 text-sm font-semibold text-white hover:bg-primary-800"
                >
                  Approve plan
                </button>
                <button
                  type="button"
                  onClick={() => open('reject')}
                  className="h-10 rounded-[10px] border border-rose-200 px-4 text-sm font-medium text-rose-700 hover:bg-rose-50"
                >
                  Reject
                </button>
              </>
            )}
            {(plan.status === 'active' || plan.status === 'approved') && (
              <button
                type="button"
                onClick={() => open('deactivate')}
                className="h-10 rounded-[10px] border border-slate-300 px-4 text-sm font-medium hover:bg-slate-50"
              >
                Deactivate
              </button>
            )}
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-5 border-t border-slate-100 pt-5 sm:grid-cols-4">
          <HeaderValue label="Daily energy" value={`${plan.dailyEnergyKcal} kcal`} />
          <HeaderValue
            label="Effective dates"
            value={`${plan.startDate ?? 'Not set'} – ${plan.effectiveUntil ?? 'Not set'}`}
          />
          <HeaderValue label="Plan length" value={`${plan.numberOfDays} days`} />
          <HeaderValue label="Schedule" value={plan.isRecurring ? 'Recurring' : 'Non-recurring'} />
        </dl>
      </header>
      <Modal
        open={action !== null}
        onClose={() => setAction(null)}
        busy={mutation.isPending}
        title={
          action === 'approve' ? 'Approve meal plan' : action === 'reject' ? 'Reject meal plan' : 'Deactivate meal plan'
        }
      >
        <form onSubmit={submit} className="space-y-4">
          <p className="text-sm text-slate-600">
            {action === 'approve'
              ? 'A plan starting today or earlier becomes active; a future plan is scheduled.'
              : action === 'deactivate'
                ? 'This plan will no longer be available as the active plan.'
                : 'Record why this plan is being rejected.'}
          </p>
          <label className="grid gap-2 text-sm font-medium">
            {action === 'reject' ? 'Reason (required)' : 'Note (optional)'}
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              required={action === 'reject'}
              maxLength={1000}
              className="rounded-lg border border-slate-300 p-3"
            />
          </label>
          {mutation.isError && (
            <p role="alert" className="text-sm text-rose-700">
              {mutation.error instanceof ApiClientError
                ? mutation.error.message
                : 'The action failed. Please try again.'}
            </p>
          )}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              disabled={mutation.isPending}
              onClick={() => setAction(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              disabled={mutation.isPending || (action === 'reject' && !reason.trim())}
              className="rounded-lg bg-primary-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {mutation.isPending ? 'Saving…' : 'Confirm'}
            </button>
          </div>
        </form>
      </Modal>
    </>
  )
}

function HeaderValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-[#021631]/55">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium">{value}</dd>
    </div>
  )
}
