import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { MealCard } from '../../components/meal-plans/meal-card'
import { Modal } from '../../components/ui/modal'
import { ApiClientError } from '../../lib/api-client'
import { completeMyDay, getMyMealLogs, getMyMenu, type MealStatus, type ScheduledMenu } from './patient-plan-api'

import { MealLogModal } from './meal-log-modal'

const errorText = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'The request failed. Please try again.'
const labels: Record<MealStatus, string> = {
  completed: 'Completed',
  skipped: 'Skipped',
  partial: 'Partial',
  substituted: 'Substituted',
}

export function TodayPlan({ date }: { date: string }) {
  const menu = useQuery({ queryKey: ['my-menu', date], queryFn: () => getMyMenu(date) })
  return (
    <section className="mx-auto w-full max-w-5xl space-y-6 pb-10">
      <header>
        <p className="text-sm font-medium text-primary-700">
          {new Intl.DateTimeFormat(undefined, { dateStyle: 'full' }).format(new Date(`${date}T12:00:00`))}
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-[#021631]">Today's plan</h1>
      </header>
      {menu.isPending ? (
        <p role="status" className="text-sm text-slate-500">
          Loading today's meals…
        </p>
      ) : menu.isError ? (
        <div className="rounded-xl bg-white p-6">
          <h2 className="font-semibold">
            {menu.error instanceof ApiClientError && menu.error.status === 404
              ? 'No active plan for today'
              : 'Unable to load your plan'}
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            {menu.error instanceof ApiClientError && menu.error.status === 404
              ? 'Your nutritionist has not activated a plan for this date. Check with them for your next plan.'
              : errorText(menu.error)}
          </p>
          <button
            type="button"
            onClick={() => void menu.refetch()}
            className="mt-4 text-sm font-medium text-primary-700"
          >
            Check again
          </button>
        </div>
      ) : (
        <TodayMeals key={`${date}:${menu.data.mealPlan.id}`} date={date} menu={menu.data} />
      )}
    </section>
  )
}

function TodayMeals({ date, menu }: { date: string; menu: ScheduledMenu }) {
  const client = useQueryClient()
  const logs = useQuery({ queryKey: ['my-meal-logs', date], queryFn: () => getMyMealLogs(date) })
  const [mealId, setMealId] = useState<string | null>(null)
  const [wholeDay, setWholeDay] = useState(false)
  const [message, setMessage] = useState('')
  const meals = menu.templateDay.meals
  const findLog = (id: string) =>
    logs.data?.find((log) => log.mealPlanMeal.id === id && log.mealPlan.id === menu.mealPlan.id)
  const completed = meals.filter((meal) => findLog(meal.id)?.status === 'completed').length
  async function refreshed() {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['my-meal-logs', date] }),
      client.invalidateQueries({ queryKey: ['my-meal-history'] }),
      client.invalidateQueries({ queryKey: ['patient-meal-logs'] }),
      client.invalidateQueries({ queryKey: ['dashboard'] }),
    ])
    setMessage('Meal records saved.')
  }
  const bulk = useMutation({
    mutationFn: () => completeMyDay(date),
    onSuccess: async () => {
      await refreshed()
      setWholeDay(false)
    },
  })
  const selectedMeal = meals.find((meal) => meal.id === mealId)
  const blocked = logs.isPending || logs.isError || bulk.isPending
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-white p-5">
        <div>
          <p className="font-medium text-[#021631]">
            Plan day {menu.templateDay.dayNumber} · {menu.mealPlan.dailyEnergyKcal} kcal daily target
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {logs.isSuccess ? `${completed} of ${meals.length} meals completed` : 'Loading saved statuses'}
          </p>
        </div>
        <button
          type="button"
          disabled={blocked || meals.length === 0 || completed === meals.length}
          onClick={() => {
            bulk.reset()
            setWholeDay(true)
          }}
          className="rounded-[10px] bg-primary-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          Mark whole day completed
        </button>
      </div>
      {message && (
        <p role="status" className="text-sm text-primary-800">
          {message}
        </p>
      )}
      {logs.isError && (
        <p role="alert" className="text-sm text-rose-700">
          Could not load saved meal statuses. {errorText(logs.error)}{' '}
          <button type="button" onClick={() => void logs.refetch()} className="underline">
            Retry
          </button>
        </p>
      )}
      {meals.length === 0 && (
        <p className="rounded-xl bg-white p-6 text-sm text-slate-600">No meals are scheduled for this day.</p>
      )}
      <div className="grid items-start gap-5 md:grid-cols-2">
        {meals.map((meal) => {
          const log = findLog(meal.id)
          return (
            <MealCard
              key={meal.id}
              meal={meal}
              badge={
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-medium ${log?.status === 'completed' ? 'bg-primary-50 text-primary-800' : 'bg-slate-100 text-slate-600'}`}
                >
                  {logs.isPending
                    ? 'Loading…'
                    : logs.isError
                      ? 'Status unavailable'
                      : log
                        ? labels[log.status]
                        : 'Not recorded'}
                </span>
              }
            >
              {log && (
                <div className="mt-3 text-sm text-slate-600">
                  {log.status === 'partial' && <p>Consumed: {log.consumedPercent}%</p>}
                  {log.note && <p className="mt-1 whitespace-pre-wrap break-words">{log.note}</p>}
                </div>
              )}
              <button
                type="button"
                disabled={blocked}
                onClick={() => {
                  setMessage('')
                  setMealId(meal.id)
                }}
                className="mt-4 rounded-lg border border-primary-700 px-4 py-2 text-sm font-medium text-primary-700 hover:bg-primary-50 disabled:opacity-50"
              >
                {log ? 'Update meal record' : 'Record meal'}
              </button>
            </MealCard>
          )
        })}
      </div>
      {selectedMeal && (
        <MealLogModal
          key={selectedMeal.id}
          date={date}
          mealId={selectedMeal.id}
          title={selectedMeal.title || selectedMeal.mealType}
          log={findLog(selectedMeal.id)}
          onClose={() => setMealId(null)}
          onSaved={async () => {
            await refreshed()
            setMealId(null)
          }}
        />
      )}
      <Modal open={wholeDay} title="Complete today's meals" onClose={() => setWholeDay(false)} busy={bulk.isPending}>
        <p className="text-sm leading-6 text-slate-600">
          This marks every scheduled meal for today as completed. Existing statuses and notes for today will be
          replaced.
        </p>
        {bulk.isError && (
          <p role="alert" className="mt-3 text-sm text-rose-700">
            {errorText(bulk.error)}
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
            disabled={bulk.isPending}
            onClick={() => bulk.mutate()}
            className="rounded-lg bg-primary-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {bulk.isPending ? 'Saving…' : 'Confirm completion'}
          </button>
        </div>
      </Modal>
    </>
  )
}
