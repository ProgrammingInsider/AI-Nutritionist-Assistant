import { useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { WeightChart } from '../../components/progress/weight-chart'

import { DataTable, type DataTableColumn } from '../../components/data-table/data-table'
import { ApiClientError } from '../../lib/api-client'
import { getPatientMealLogs, getPatientWeights, type MealLog, type WeightEntry } from './patient-progress-api'

function defaultDates() {
  const today = new Date()
  const format = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  const start = new Date(today)
  start.setDate(start.getDate() - 13)
  return { from: format(start), to: format(today) }
}
const statusColor: Record<string, string> = {
  completed: 'bg-primary-50 text-primary-800',
  skipped: 'bg-slate-100 text-slate-700',
  partial: 'bg-amber-50 text-amber-800',
  substituted: 'bg-indigo-50 text-indigo-800',
}
const mealColumns: DataTableColumn<MealLog>[] = [
  { id: 'date', header: 'Date', width: '18%', cell: (log) => log.actualDate },
  {
    id: 'meal',
    header: 'Meal',
    cell: (log) => (
      <div title={log.mealPlanMeal.title ?? log.mealPlanMeal.mealType}>
        <p className="text-sm font-medium">{log.mealPlanMeal.title || log.mealPlanMeal.mealType}</p>
        <p className="text-xs capitalize text-slate-500">{log.mealPlanMeal.mealType}</p>
      </div>
    ),
  },
  {
    id: 'status',
    header: 'Status',
    width: '22%',
    cell: (log) => (
      <span
        className={`rounded-full px-2 py-1 text-xs font-medium capitalize ${statusColor[log.status] ?? 'bg-slate-100'}`}
      >
        {log.status}
      </span>
    ),
  },
  {
    id: 'percent',
    header: 'Consumed',
    visibleFrom: 'md',
    width: '15%',
    cell: (log) => (log.consumedPercent === null ? 'Not recorded' : `${log.consumedPercent}%`),
  },
  { id: 'note', header: 'Note', visibleFrom: 'lg', cell: (log) => log.note || 'No note' },
]
const weightColumns: DataTableColumn<WeightEntry>[] = [
  { id: 'date', header: 'Date', width: '30%', cell: (entry) => entry.recordedDate },
  { id: 'weight', header: 'Weight', width: '25%', cell: (entry) => `${entry.weightKg} kg` },
  { id: 'note', header: 'Note', cell: (entry) => entry.note || 'No note' },
]
const errorMessage = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'Could not load the records. Please try again.'

export function PatientProgress({ patientId }: { patientId: string }) {
  const [dates, setDates] = useState(defaultDates)
  const [input, setInput] = useState(dates)
  const [error, setError] = useState('')
  const logs = useQuery({
    queryKey: ['patient-meal-logs', patientId, dates],
    queryFn: () => getPatientMealLogs(patientId, dates),
  })
  const weights = useQuery({
    queryKey: ['patient-weights', patientId, dates],
    queryFn: () => getPatientWeights(patientId, dates),
  })
  const sortedWeights = [...(weights.data ?? [])].sort((a, b) => a.recordedDate.localeCompare(b.recordedDate))
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (input.from > input.to) {
      setError('The start date must be on or before the end date.')
      return
    }
    setError('')
    setDates({ ...input })
  }
  return (
    <div className="space-y-6">
      <form onSubmit={apply} className="flex flex-wrap items-end gap-4 rounded-lg bg-white p-5">
        <label className="grid gap-2 text-sm text-slate-600">
          From
          <input
            required
            type="date"
            value={input.from}
            onChange={(event) => setInput({ ...input, from: event.target.value })}
            className="h-10 rounded-lg border border-slate-300 px-3"
          />
        </label>
        <label className="grid gap-2 text-sm text-slate-600">
          To
          <input
            required
            type="date"
            value={input.to}
            onChange={(event) => setInput({ ...input, to: event.target.value })}
            className="h-10 rounded-lg border border-slate-300 px-3"
          />
        </label>
        <button
          type="submit"
          className="h-10 rounded-[10px] bg-primary-700 px-4 text-sm font-semibold text-white hover:bg-primary-800"
        >
          Apply dates
        </button>
        {error && (
          <p role="alert" className="w-full text-sm text-rose-700">
            {error}
          </p>
        )}
      </form>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Weight trend</h2>
        {weights.isPending ? (
          <p role="status" className="text-sm text-slate-500">
            Loading weight entries…
          </p>
        ) : weights.isError ? (
          <p role="alert" className="text-sm text-rose-700">
            {errorMessage(weights.error)}{' '}
            <button type="button" onClick={() => void weights.refetch()} className="underline">
              Retry
            </button>
          </p>
        ) : (
          <>
            {sortedWeights.length > 0 && <WeightChart entries={sortedWeights} />}
            <DataTable
              columns={weightColumns}
              rows={[...sortedWeights].reverse()}
              getRowId={(entry) => entry.id}
              emptyTitle="No weight entries"
              emptyDescription="No weights were recorded in this date range."
            />
          </>
        )}
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Meal logs</h2>
        <p className="text-sm text-slate-500">
          Patient-reported records for the selected dates. Missing records are not treated as skipped meals.
        </p>
        <DataTable
          columns={mealColumns}
          rows={logs.data ?? []}
          getRowId={(log) => log.id}
          isLoading={logs.isPending}
          loadingTitle="Loading meal logs…"
          errorTitle="Unable to load meal logs"
          error={logs.isError ? errorMessage(logs.error) : null}
          emptyTitle="No meal logs"
          emptyDescription="No meals were recorded in this date range."
        />
        {logs.isError && (
          <button type="button" onClick={() => void logs.refetch()} className="text-sm font-medium text-primary-700">
            Try again
          </button>
        )}
      </section>
    </div>
  )
}
