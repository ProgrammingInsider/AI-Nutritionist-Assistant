import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'

import { DataTable, type DataTableColumn } from '../../components/data-table/data-table'
import { tableActionClass } from '../../components/data-table/data-table-toolbar'
import { WeightChart } from '../../components/progress/weight-chart'
import { Modal } from '../../components/ui/modal'
import { ApiClientError } from '../../lib/api-client'
import type { WeightEntry } from '../patients/patient-progress-api'
import { getMyWeights, saveMyWeight } from './patient-weights-api'

function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
function initialRange() {
  const end = new Date()
  const start = new Date(end)
  start.setDate(start.getDate() - 29)
  return { from: localDate(start), to: localDate(end) }
}
const errorText = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'Could not load the records. Please try again.'
const fieldClass =
  'h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-100'

export function PatientWeights() {
  const [dates, setDates] = useState(initialRange)
  const [input, setInput] = useState(dates)
  const [error, setError] = useState('')
  const [editDate, setEditDate] = useState<string | null>(null)
  const [saved, setSaved] = useState('')
  const query = useQuery({ queryKey: ['my-weights', dates], queryFn: () => getMyWeights(dates) })
  const entries = [...(query.data ?? [])].sort((a, b) => a.recordedDate.localeCompare(b.recordedDate))
  const columns: DataTableColumn<WeightEntry>[] = [
    { id: 'date', header: 'Date', width: '30%', cell: (entry) => entry.recordedDate },
    { id: 'weight', header: 'Weight', width: '25%', cell: (entry) => `${entry.weightKg} kg` },
    { id: 'note', header: 'Note', visibleFrom: 'md', cell: (entry) => entry.note || 'No note' },
    {
      id: 'edit',
      header: 'Action',
      width: 85,
      cell: (entry) => (
        <button
          type="button"
          onClick={() => {
            setSaved('')
            setEditDate(entry.recordedDate)
          }}
          className="text-primary-700 hover:underline"
        >
          Edit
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
  return (
    <section className="mx-auto max-w-5xl space-y-6 pb-10">
      <header>
        <h1 className="text-2xl font-semibold text-[#021631]">Weight and progress</h1>
        <p className="mt-2 text-sm text-slate-500">Record your weight and review your entries over time.</p>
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
        <p role="status" className="rounded-lg bg-primary-50 p-3 text-sm text-primary-800">
          Weight saved for {saved}.
          {saved < dates.from || saved > dates.to ? ' Adjust the date filter to view this entry.' : ''}
        </p>
      )}
      {query.isSuccess && entries.length > 0 && <WeightChart entries={entries} />}
      <DataTable
        toolbar={{
          title: 'Weight history',
          actions: (
            <button
              type="button"
              className={tableActionClass}
              onClick={() => {
                setSaved('')
                setEditDate(localDate())
              }}
            >
              Add weight
            </button>
          ),
        }}
        columns={columns}
        rows={[...entries].reverse()}
        getRowId={(entry) => entry.id}
        isLoading={query.isPending}
        loadingTitle="Loading weight entries…"
        errorTitle="Unable to load weight history"
        error={query.isError ? errorText(query.error) : null}
        emptyTitle="No weight entries"
        emptyDescription="Add a weight entry or choose a different date range."
      />
      {query.isError && (
        <button type="button" onClick={() => void query.refetch()} className="text-sm font-medium text-primary-700">
          Try again
        </button>
      )}
      {editDate && (
        <WeightEntryModal
          initialDate={editDate}
          onClose={() => setEditDate(null)}
          onSaved={(date) => {
            setEditDate(null)
            setSaved(date)
          }}
        />
      )}
    </section>
  )
}

export function WeightEntryModal({
  initialDate,
  onClose,
  onSaved,
}: {
  initialDate: string
  onClose: () => void
  onSaved: (date: string) => void
}) {
  const client = useQueryClient()
  const [date, setDate] = useState(initialDate)
  const query = useQuery({
    queryKey: ['my-weight-date', date],
    queryFn: () => getMyWeights({ from: date, to: date }),
    enabled: !!date,
  })
  const existing = query.data?.find((entry) => entry.recordedDate === date)
  const mutation = useMutation({
    mutationFn: (input: { weightKg: number; note: string }) => saveMyWeight(date, input),
    onSuccess: async (_, variables) => {
      void variables
      await Promise.all([
        client.invalidateQueries({ queryKey: ['my-weights'] }),
        client.invalidateQueries({ queryKey: ['my-weight-date'] }),
        client.invalidateQueries({ queryKey: ['patient-weights'] }),
        client.invalidateQueries({ queryKey: ['dashboard'] }),
      ])
      onSaved(date)
    },
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    mutation.mutate({ weightKg: Number(form.get('weightKg')), note: String(form.get('note') ?? '').trim() })
  }
  return (
    <Modal open title="Record weight" onClose={onClose} busy={mutation.isPending}>
      <label className="grid gap-2 text-sm font-medium">
        Date
        <input
          className={fieldClass}
          type="date"
          required
          max={localDate()}
          value={date}
          disabled={mutation.isPending}
          onChange={(event) => {
            setDate(event.target.value)
            mutation.reset()
          }}
        />
      </label>
      {!date ? (
        <p className="mt-4 text-sm text-slate-500">Choose a date.</p>
      ) : query.isPending ? (
        <p className="mt-4 text-sm text-slate-500">Checking saved weight…</p>
      ) : query.isError ? (
        <p role="alert" className="mt-4 text-sm text-rose-700">
          {errorText(query.error)}{' '}
          <button type="button" onClick={() => void query.refetch()} className="underline">
            Retry
          </button>
        </p>
      ) : (
        <form key={`${date}:${existing?.id ?? 'new'}`} onSubmit={submit} className="mt-4 space-y-4">
          <p className="text-sm text-slate-500">
            {existing
              ? 'An entry exists for this date. Saving updates that entry.'
              : 'One weight entry is stored for each date.'}
          </p>
          <label className="grid gap-2 text-sm font-medium">
            Weight (kg)
            <input
              name="weightKg"
              className={fieldClass}
              type="number"
              min="20"
              max="500"
              step="0.01"
              required
              defaultValue={existing?.weightKg ?? ''}
              disabled={mutation.isPending}
            />
          </label>
          <label className="grid gap-2 text-sm font-medium">
            Note (optional)
            <textarea
              name="note"
              className="rounded-lg border border-slate-300 p-3 text-sm"
              rows={3}
              maxLength={1000}
              defaultValue={existing?.note ?? ''}
              disabled={mutation.isPending}
            />
          </label>
          {mutation.isError && (
            <p role="alert" className="text-sm text-rose-700">
              {errorText(mutation.error)}
            </p>
          )}
          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={mutation.isPending}
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button disabled={mutation.isPending} className={tableActionClass}>
              {mutation.isPending ? 'Saving…' : existing ? 'Update weight' : 'Save weight'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}
