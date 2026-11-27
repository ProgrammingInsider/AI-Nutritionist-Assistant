import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'

import { DataTable, type DataTableColumn } from '../../components/data-table/data-table'
import { tableActionClass } from '../../components/data-table/data-table-toolbar'
import { Modal } from '../../components/ui/modal'
import { ApiClientError } from '../../lib/api-client'
import { MealLogModal } from './meal-log-modal'
import { getMyMealHistory, getMyMenu, type MealStatus, type PatientMealLog } from './patient-plan-api'

const labels: Record<MealStatus, string> = {
  completed: 'Completed',
  skipped: 'Skipped',
  partial: 'Partial',
  substituted: 'Substituted',
}
const fieldClass =
  'h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-100'
const errorText = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'Could not load the records. Please try again.'
function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
function initialRange() {
  const end = new Date()
  const start = new Date(end)
  start.setDate(start.getDate() - 13)
  return { from: localDate(start), to: localDate(end) }
}

export function PatientMealHistory() {
  const client = useQueryClient()
  const [dates, setDates] = useState(initialRange)
  const [input, setInput] = useState(dates)
  const [status, setStatus] = useState('all')
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<PatientMealLog | null>(null)
  const [saved, setSaved] = useState(false)
  const query = useQuery({ queryKey: ['my-meal-history', dates], queryFn: () => getMyMealHistory(dates) })
  const rows = (query.data ?? []).filter((log) => status === 'all' || log.status === status)
  const columns: DataTableColumn<PatientMealLog>[] = [
    { id: 'date', header: 'Date', width: 130, cell: (log) => log.actualDate },
    {
      id: 'meal',
      header: 'Meal',
      cell: (log) => (
        <div>
          <p className="font-medium">{log.mealPlanMeal.title || log.mealPlanMeal.mealType}</p>
          <p className="mt-1 text-xs capitalize text-slate-500">{log.mealPlanMeal.mealType}</p>
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      width: 140,
      cell: (log) => (
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-medium ${log.status === 'completed' ? 'bg-primary-50 text-primary-800' : 'bg-slate-100 text-slate-600'}`}
        >
          {labels[log.status]}
        </span>
      ),
    },
    {
      id: 'percent',
      header: 'Consumed',
      width: 110,
      visibleFrom: 'lg',
      cell: (log) => (log.consumedPercent === null ? 'Not specified' : `${log.consumedPercent}%`),
    },
    { id: 'note', header: 'Note', visibleFrom: 'md', cell: (log) => log.note || 'No note' },
    {
      id: 'action',
      header: 'Action',
      width: 85,
      cell: (log) => (
        <button
          type="button"
          onClick={() => setSelected(log)}
          className="text-primary-700 hover:underline"
          aria-label={`View ${log.mealPlanMeal.mealType} record for ${log.actualDate}`}
        >
          View
        </button>
      ),
    },
  ]
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (input.from > input.to) {
      setError('Start date must be on or before end date.')
      return
    }
    setError('')
    setDates({ ...input })
  }
  async function refreshed() {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['my-meal-history'] }),
      client.invalidateQueries({ queryKey: ['my-meal-logs'] }),
      client.invalidateQueries({ queryKey: ['patient-meal-logs'] }),
    ])
    setSelected(null)
    setSaved(true)
  }
  return (
    <section className="mx-auto max-w-6xl space-y-6 pb-10">
      <header>
        <h1 className="text-2xl font-semibold text-[#021631]">Meal history</h1>
        <p className="mt-2 text-sm text-slate-500">
          Review your recorded meals by the date you ate them. Unrecorded meals do not appear here.
        </p>
      </header>
      <form onSubmit={apply} className="flex flex-wrap items-end gap-4 rounded-lg bg-white p-5">
        <label className="grid gap-2 text-sm text-slate-600">
          From
          <input
            className={fieldClass}
            type="date"
            required
            value={input.from}
            onChange={(event) => setInput({ ...input, from: event.target.value })}
          />
        </label>
        <label className="grid gap-2 text-sm text-slate-600">
          To
          <input
            className={fieldClass}
            type="date"
            required
            value={input.to}
            onChange={(event) => setInput({ ...input, to: event.target.value })}
          />
        </label>
        <button type="submit" className={tableActionClass}>
          Apply dates
        </button>
        {error && (
          <p role="alert" className="w-full text-sm text-rose-700">
            {error}
          </p>
        )}
      </form>
      {saved && (
        <p role="status" className="text-sm text-primary-800">
          Meal record updated.
        </p>
      )}
      <DataTable
        toolbar={{
          title: 'Meal records',
          filters: (
            <select
              aria-label="Filter meal status"
              className={fieldClass}
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="all">All statuses</option>
              {Object.entries(labels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          ),
        }}
        columns={columns}
        rows={rows}
        getRowId={(log) => log.id}
        isLoading={query.isPending}
        loadingTitle="Loading meal history..."
        errorTitle="Unable to load meal history"
        error={query.isError ? errorText(query.error) : null}
        emptyTitle="No meal records"
        emptyDescription="Choose another date range or status, or record a meal on Today's plan."
        onRowClick={setSelected}
      />
      {query.isError && (
        <button type="button" onClick={() => void query.refetch()} className="text-sm font-medium text-primary-700">
          Try again
        </button>
      )}
      {selected && (
        <MealRecordDetails key={selected.id} log={selected} onClose={() => setSelected(null)} onSaved={refreshed} />
      )}
    </section>
  )
}

function MealRecordDetails({
  log,
  onClose,
  onSaved,
}: {
  log: PatientMealLog
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const menu = useQuery({
    queryKey: ['my-menu', log.actualDate],
    queryFn: () => getMyMenu(log.actualDate),
    retry: false,
  })
  const editable =
    menu.data?.mealPlan.id === log.mealPlan.id &&
    menu.data.templateDay.meals.some((meal) => meal.id === log.mealPlanMeal.id)
  if (editing && editable)
    return (
      <MealLogModal
        date={log.actualDate}
        mealId={log.mealPlanMeal.id}
        title={log.mealPlanMeal.title || log.mealPlanMeal.mealType}
        log={log}
        onClose={onClose}
        onSaved={onSaved}
      />
    )
  const noActiveMenu = menu.error instanceof ApiClientError && menu.error.status === 404
  return (
    <Modal open title={log.mealPlanMeal.title || log.mealPlanMeal.mealType} onClose={onClose}>
      <dl className="grid grid-cols-2 gap-4 text-sm">
        <div>
          <dt className="text-slate-500">Date consumed</dt>
          <dd className="mt-1 font-medium">{log.actualDate}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Meal</dt>
          <dd className="mt-1 capitalize">{log.mealPlanMeal.mealType}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Status</dt>
          <dd className="mt-1">{labels[log.status]}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Consumed</dt>
          <dd className="mt-1">{log.consumedPercent === null ? 'Not specified' : `${log.consumedPercent}%`}</dd>
        </div>
      </dl>
      <div className="mt-5 text-sm">
        <p className="text-slate-500">Note</p>
        <p className="mt-1 whitespace-pre-wrap break-words">{log.note || 'No note added.'}</p>
      </div>
      <div className="mt-5 border-t border-slate-100 pt-4">
        {menu.isPending ? (
          <p role="status" className="text-sm text-slate-500">
            Checking whether this record can be updated...
          </p>
        ) : menu.isError && !noActiveMenu ? (
          <p role="alert" className="text-sm text-rose-700">
            {errorText(menu.error)}{' '}
            <button type="button" className="underline" onClick={() => void menu.refetch()}>
              Retry
            </button>
          </p>
        ) : !editable ? (
          <p className="text-sm text-slate-500">
            This record is read-only because its plan is no longer active for this date.
          </p>
        ) : (
          <button type="button" className={tableActionClass} onClick={() => setEditing(true)}>
            Update meal record
          </button>
        )}
      </div>
    </Modal>
  )
}
