import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import type { CalendarPlan } from '../../components/meal-plans/plan-calendar'
import { MealCard } from '../../components/meal-plans/meal-card'
import { Modal } from '../../components/ui/modal'
import { ApiClientError } from '../../lib/api-client'
import { MealLogModal } from './meal-log-modal'
import { completeMyDay, getMyMealLogs, getMyMenu, type MealStatus } from './patient-plan-api'

const labels: Record<MealStatus, string> = {
  completed: 'Completed',
  skipped: 'Skipped',
  partial: 'Partial',
  substituted: 'Substituted',
}
const errorText = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'Could not load meal records. Please try again.'
function localToday() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function CalendarMealRecords({
  plan,
  date,
  day,
}: {
  plan: CalendarPlan
  date: string
  day: CalendarPlan['days'][number]
}) {
  const client = useQueryClient()
  const future = date > localToday()
  const potentiallyEditable = plan.status === 'active' && !future
  const logs = useQuery({ queryKey: ['my-meal-logs', date], queryFn: () => getMyMealLogs(date), enabled: !future })
  const menu = useQuery({
    queryKey: ['my-menu', date],
    queryFn: () => getMyMenu(date),
    enabled: potentiallyEditable,
    retry: false,
  })
  const [mealId, setMealId] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [wholeDay, setWholeDay] = useState(false)
  const matchesMenu = menu.data?.mealPlan.id === plan.id && menu.data.templateDay.id === day.id
  const canEdit = potentiallyEditable && menu.isSuccess && matchesMenu && logs.isSuccess
  const selected = day.meals.find((meal) => meal.id === mealId)
  const findLog = (id: string) => logs.data?.find((log) => log.mealPlan.id === plan.id && log.mealPlanMeal.id === id)
  const noMenu = menu.error instanceof ApiClientError && menu.error.status === 404
  const completed = day.meals.filter((meal) => findLog(meal.id)?.status === 'completed').length
  async function refreshed() {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['my-meal-logs', date] }),
      client.invalidateQueries({ queryKey: ['my-meal-history'] }),
      client.invalidateQueries({ queryKey: ['patient-meal-logs'] }),
    ])
    setMealId(null)
    setSaved(true)
  }
  const bulk = useMutation({
    mutationFn: () => completeMyDay(date),
    retry: false,
    onSuccess: async () => {
      await refreshed()
      setWholeDay(false)
    },
  })
  return (
    <div className="mt-5 space-y-4">
      <p className="text-xs leading-5 text-slate-500">
        {future
          ? 'Future meals are read-only. Record them on or after this date.'
          : plan.status !== 'active'
            ? 'This plan is read-only. Only the current active plan can be logged.'
            : 'Record what you consumed on this date. Each record is saved for this date, including when the plan repeats.'}
      </p>
      {saved && (
        <p role="status" className="text-sm text-primary-800">
          Meal record saved for {date}.
        </p>
      )}
      {potentiallyEditable && day.meals.length > 0 && (
        <div className="space-y-3 rounded-lg bg-primary-50 p-4">
          <p className="text-sm text-primary-900">
            {logs.isSuccess ? `${completed} of ${day.meals.length} meals completed` : 'Loading saved statuses'}
          </p>
          <button
            type="button"
            disabled={!canEdit || bulk.isPending || completed === day.meals.length}
            onClick={() => {
              setSaved(false)
              bulk.reset()
              setWholeDay(true)
            }}
            className="w-full rounded-lg bg-primary-700 px-3 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {completed === day.meals.length && logs.isSuccess ? 'Day completed' : 'Mark whole day completed'}
          </button>
        </div>
      )}
      {!future && logs.isPending && (
        <p role="status" className="text-sm text-slate-500">
          Loading meal statuses...
        </p>
      )}
      {!future && logs.isError && (
        <p role="alert" className="text-sm text-rose-700">
          {errorText(logs.error)}{' '}
          <button type="button" onClick={() => void logs.refetch()} className="underline">
            Retry records
          </button>
        </p>
      )}
      {potentiallyEditable && menu.isPending && (
        <p role="status" className="text-sm text-slate-500">
          Checking the active plan for this date...
        </p>
      )}
      {potentiallyEditable && menu.isError && (
        <p role={noMenu ? 'status' : 'alert'} className="text-sm text-slate-600">
          {noMenu ? 'No current active plan covers this date. These meals are read-only.' : errorText(menu.error)}{' '}
          <button type="button" onClick={() => void menu.refetch()} className="underline">
            Check again
          </button>
        </p>
      )}
      {potentiallyEditable && menu.isSuccess && !matchesMenu && (
        <p className="text-sm text-amber-800">
          The active schedule has changed. These meals are read-only; reload My plan to see the latest plan.
        </p>
      )}
      {day.meals.length === 0 && <p className="text-sm text-slate-500">No meals are scheduled for this day.</p>}
      {day.meals.map((meal) => {
        const log = findLog(meal.id)
        const scheduled = menu.data?.templateDay.meals.some((entry) => entry.id === meal.id)
        return (
          <MealCard
            key={meal.id}
            meal={meal}
            badge={
              <span className="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-600">
                {future
                  ? 'Upcoming'
                  : logs.isPending
                    ? 'Loading...'
                    : logs.isError
                      ? 'Status unavailable'
                      : log
                        ? labels[log.status]
                        : 'Not recorded'}
              </span>
            }
          >
            {log && !future && (
              <div className="mt-3 text-sm text-slate-600">
                {log.status === 'partial' && <p>Consumed: {log.consumedPercent}%</p>}
                {log.note && <p className="mt-1 whitespace-pre-wrap break-words">{log.note}</p>}
              </div>
            )}
            {potentiallyEditable && (
              <button
                type="button"
                disabled={!canEdit || !scheduled || bulk.isPending}
                onClick={() => {
                  setSaved(false)
                  setMealId(meal.id)
                }}
                className="mt-4 rounded-lg border border-primary-700 px-3 py-2 text-sm font-medium text-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {log ? 'Update meal record' : 'Record meal'}
              </button>
            )}
          </MealCard>
        )
      })}
      {selected && canEdit && (
        <MealLogModal
          key={`${date}:${selected.id}`}
          date={date}
          mealId={selected.id}
          title={selected.title || selected.mealType}
          log={findLog(selected.id)}
          onClose={() => setMealId(null)}
          onSaved={refreshed}
        />
      )}
      <Modal
        open={wholeDay}
        title={`Complete meals for ${date}`}
        onClose={() => setWholeDay(false)}
        busy={bulk.isPending}
      >
        <p className="text-sm leading-6 text-slate-600">
          This marks all {day.meals.length} scheduled meals for <strong>{date}</strong> as completed. Existing statuses
          and notes for this date will be replaced. Other dates are unchanged.
        </p>
        {bulk.isError && (
          <p role="alert" className="mt-3 text-sm text-rose-700">
            {errorText(bulk.error)}
          </p>
        )}
        {!canEdit && (
          <p role="alert" className="mt-3 text-sm text-amber-800">
            This date can no longer be updated. Close this window and check the active plan.
          </p>
        )}
        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            disabled={bulk.isPending}
            onClick={() => setWholeDay(false)}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={bulk.isPending || !canEdit}
            onClick={() => bulk.mutate()}
            className="rounded-lg bg-primary-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {bulk.isPending ? 'Saving...' : 'Confirm completion'}
          </button>
        </div>
      </Modal>
    </div>
  )
}
