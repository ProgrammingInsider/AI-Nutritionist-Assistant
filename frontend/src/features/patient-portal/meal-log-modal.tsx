import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Modal } from '../../components/ui/modal'
import { ApiClientError } from '../../lib/api-client'
import { saveMyMealLog, type MealLogInput, type MealStatus, type PatientMealLog } from './patient-plan-api'

const labels: Record<MealStatus, string> = {
  completed: 'Completed',
  skipped: 'Skipped',
  partial: 'Partial',
  substituted: 'Substituted',
}
const errorText = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'The request failed. Please try again.'

export function MealLogModal({
  date,
  mealId,
  title,
  log,
  onClose,
  onSaved,
}: {
  date: string
  mealId: string
  title: string
  log?: PatientMealLog
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [status, setStatus] = useState<MealStatus>(log?.status ?? 'completed')
  const [percent, setPercent] = useState(log?.status === 'partial' ? String(log.consumedPercent ?? '') : '')
  const [note, setNote] = useState(log?.note ?? '')
  const mutation = useMutation({
    mutationFn: (data: MealLogInput) => saveMyMealLog(date, mealId, data),
    onSuccess: onSaved,
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    mutation.mutate({
      status,
      ...(status === 'partial' ? { consumedPercent: Number(percent) } : {}),
      note: note.trim(),
    })
  }
  return (
    <Modal open title={`Record ${title}`} onClose={onClose} busy={mutation.isPending}>
      <form onSubmit={submit} className="space-y-4">
        <label className="grid gap-2 text-sm font-medium">
          Meal status
          <select
            disabled={mutation.isPending}
            value={status}
            onChange={(event) => setStatus(event.target.value as MealStatus)}
            className="rounded-lg border border-slate-300 p-2.5"
          >
            {Object.entries(labels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {status === 'partial' && (
          <label className="grid gap-2 text-sm font-medium">
            Percentage consumed
            <input
              type="number"
              min="1"
              max="99"
              step="0.01"
              required
              value={percent}
              disabled={mutation.isPending}
              onChange={(event) => setPercent(event.target.value)}
              className="rounded-lg border border-slate-300 p-2.5"
            />
          </label>
        )}
        <label className="grid gap-2 text-sm font-medium">
          {status === 'substituted' ? 'What did you eat instead? (optional)' : 'Note (optional)'}
          <textarea
            maxLength={1000}
            rows={3}
            value={note}
            disabled={mutation.isPending}
            onChange={(event) => setNote(event.target.value)}
            className="rounded-lg border border-slate-300 p-3"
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
          <button
            type="submit"
            disabled={mutation.isPending}
            className="rounded-lg bg-primary-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {mutation.isPending ? 'Saving…' : 'Save meal record'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
