import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { useAuthStore } from '../../auth/auth-store'
import { DataTable, type DataTableColumn } from '../../components/data-table/data-table'
import { tableActionClass } from '../../components/data-table/data-table-toolbar'
import { DetailGrid, ProfileSection } from '../../components/patient-profile/profile-section'
import { Modal } from '../../components/ui/modal'
import { ApiClientError } from '../../lib/api-client'
import {
  monitoringOverview,
  myDifficulties,
  reportDifficulty,
  reviewRecord,
  saveProgressSettings,
  scheduleFollowUp,
  type DifficultyReport,
  type MonitoringRecord,
} from './monitoring-api'

const field =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-primary-600 focus:outline-none focus:ring-1 focus:ring-primary-600'
const errorText = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'The request failed. Please try again.'
const label = (value: string) => value.replace(/_/g, ' ')
const stamp = (value: string) => new Date(value).toLocaleString()

export function PatientDifficulties() {
  const userId = useAuthStore((state) => state.user?.id)
  const client = useQueryClient()
  const key = ['monitoring', userId, 'my-difficulties']
  const query = useQuery({ queryKey: key, queryFn: myDifficulties })
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<DifficultyReport | null>(null)
  const mutation = useMutation({
    mutationFn: ({ category, note }: { category: string; note: string }) => reportDifficulty(category, note),
    onSuccess: async () => {
      setOpen(false)
      await client.invalidateQueries({ queryKey: key })
    },
  })
  const columns: DataTableColumn<DifficultyReport>[] = [
    { id: 'date', header: 'Reported', cell: (row) => stamp(row.createdAt), visibleFrom: 'md' },
    { id: 'category', header: 'Difficulty', cell: (row) => label(row.category || 'other') },
    { id: 'status', header: 'Status', cell: (row) => row.status, width: 110 },
    {
      id: 'action',
      header: 'Action',
      cell: (row) => (
        <button type="button" className="text-primary-700 hover:underline" onClick={() => setSelected(row)}>
          View
        </button>
      ),
      width: 80,
    },
  ]
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    mutation.mutate({ category: String(data.get('category')), note: String(data.get('note')) })
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Difficulties following your plan</h2>
          <p className="mt-1 text-sm text-slate-500">
            Tell your nutritionist what is difficult. This form is not monitored for urgent assistance.
          </p>
        </div>
        <button
          type="button"
          className={tableActionClass}
          onClick={() => {
            mutation.reset()
            setOpen(true)
          }}
        >
          Report a difficulty
        </button>
      </div>
      {mutation.isSuccess && (
        <p role="status" className="text-sm text-primary-800">
          Report sent to your nutritionist.
        </p>
      )}
      <DataTable
        toolbar={{ title: 'Your reports' }}
        columns={columns}
        rows={query.data ?? []}
        getRowId={(row) => row.id}
        onRowClick={setSelected}
        isLoading={query.isPending}
        loadingTitle="Loading reports..."
        errorTitle="Unable to load reports"
        error={query.isError ? errorText(query.error) : null}
        emptyTitle="No reports yet"
        emptyDescription="Your reports and nutritionist review notes will appear here."
      />
      <button type="button" onClick={() => void query.refetch()} className="text-sm text-primary-700 hover:underline">
        Refresh reports
      </button>
      <Modal open={open} title="Report a difficulty" busy={mutation.isPending} onClose={() => setOpen(false)}>
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-sm">
            Category
            <select name="category" className={field}>
              <option value="hunger">Hunger</option>
              <option value="food_unavailable">Food unavailable</option>
              <option value="following_plan">Difficulty following the plan</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label className="block text-sm">
            What is difficult?
            <textarea name="note" required maxLength={1000} rows={4} className={field} />
          </label>
          {mutation.isError && (
            <p role="alert" className="text-sm text-rose-700">
              {errorText(mutation.error)}
            </p>
          )}
          <button disabled={mutation.isPending} className={tableActionClass}>
            {mutation.isPending ? 'Sending...' : 'Send report'}
          </button>
        </form>
      </Modal>
      <Modal open={Boolean(selected)} title="Difficulty report" onClose={() => setSelected(null)}>
        {selected && (
          <div className="space-y-4 text-sm">
            <p className="capitalize">
              {label(selected.category || 'other')} · {selected.status}
            </p>
            <p className="whitespace-pre-wrap break-words">{selected.note}</p>
            <p className="text-slate-500">Reported {stamp(selected.createdAt)}</p>
            {selected.reviewedAt && (
              <div className="rounded-lg bg-primary-50 p-4">
                <p>Reviewed {stamp(selected.reviewedAt)}</p>
                <p className="mt-2 whitespace-pre-wrap break-words">
                  {selected.reviewNote || 'Your nutritionist has reviewed this report.'}
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}

function Evidence({ evidence }: { evidence: Record<string, unknown> }) {
  const value = (key: string) =>
    typeof evidence[key] === 'number' || typeof evidence[key] === 'string' ? String(evidence[key]) : 'Not available'
  return (
    <div className="space-y-4">
      <DetailGrid
        items={[
          { label: 'Observation dates', value: `${value('observationStartDate')} to ${value('observationEndDate')}` },
          { label: 'Completed days', value: `${value('completeDays')} / ${value('expectedDays')}` },
          { label: 'Expected change', value: `${value('expectedWeeklyChange')} kg/week` },
          { label: 'Tolerance', value: `${value('tolerance')} kg/week` },
          {
            label: 'Observed weekly trends',
            value: Array.isArray(evidence.weeklyTrendsKg)
              ? evidence.weeklyTrendsKg.join(', ') + ' kg/week'
              : 'Not available',
          },
        ]}
      />
      {typeof evidence.uncertainty === 'string' && <p className="text-sm text-slate-500">{evidence.uncertainty}</p>}
    </div>
  )
}

function MonitoringExplanation({ record }: { record: MonitoringRecord }) {
  const summary = record.summary
  if (!summary)
    return (
      <p role="status" className="text-sm text-slate-500">
        {record.status !== 'open'
          ? 'No explanation was generated before this record was closed.'
          : record.kind === 'follow_up'
            ? 'An explanation will appear after this follow-up becomes overdue and the scheduled worker processes it.'
            : 'An explanation is being prepared by the scheduled worker. You can review the original record now.'}
      </p>
    )
  return (
    <section
      className="space-y-3 rounded-lg border border-primary-100 bg-primary-50 p-4"
      aria-label="Monitoring explanation"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-slate-900">Summary and suggested next steps</h3>
        <span className="text-xs text-slate-500">
          {summary.source === 'gemini' ? 'Gemini summary' : 'Standard explanation (Gemini unavailable)'}
        </span>
      </div>
      <p className="whitespace-pre-wrap break-words">{summary.summary}</p>
      <ol className="list-decimal space-y-1 pl-5">
        {summary.suggestedNextSteps.map((step, index) => (
          <li key={index} className="break-words">
            {step}
          </li>
        ))}
      </ol>
      <p className="text-xs text-slate-500">
        Prepared {stamp(summary.generatedAt)}. Suggestions require your review. Weight trends and self-reported intake
        have uncertainty; missing data alone is not non-adherence.
      </p>
    </section>
  )
}

export function NutritionistMonitoring({ patientId }: { patientId: string }) {
  const userId = useAuthStore((state) => state.user?.id)
  const key = ['monitoring', userId, patientId]
  const client = useQueryClient()
  const query = useQuery({
    queryKey: key,
    queryFn: () => monitoringOverview(patientId),
    refetchInterval: (query) =>
      query.state.data?.records.some(
        (row) =>
          row.status === 'open' &&
          !row.summary &&
          (row.kind !== 'follow_up' || (row.dueDate && row.dueDate < new Date().toISOString().slice(0, 10))),
      )
        ? 10000
        : false,
  })
  const [dialog, setDialog] = useState<'follow_up' | 'settings' | null>(null)
  const [selectedRow, setSelected] = useState<MonitoringRecord | null>(null)
  const selected = query.data?.records.find((row) => row.id === selectedRow?.id) ?? selectedRow
  const [filter, setFilter] = useState('all')
  const mutation = useMutation({
    mutationFn: (operation: () => Promise<unknown>) => operation(),
    onSuccess: async () => {
      setDialog(null)
      setSelected(null)
      await client.invalidateQueries({ queryKey: key })
    },
  })
  function openDialog(value: 'follow_up' | 'settings') {
    mutation.reset()
    setDialog(value)
  }
  const columns: DataTableColumn<MonitoringRecord>[] = [
    { id: 'kind', header: 'Type', cell: (row) => label(row.kind) },
    {
      id: 'date',
      header: 'Due / reported',
      cell: (row) => row.dueDate ?? row.createdAt.slice(0, 10),
      visibleFrom: 'md',
    },
    { id: 'status', header: 'Status', cell: (row) => row.status, width: 110 },
    {
      id: 'action',
      header: 'Action',
      cell: (row) => (
        <button
          type="button"
          className="text-primary-700 hover:underline"
          onClick={() => {
            mutation.reset()
            setSelected(row)
          }}
        >
          View
        </button>
      ),
      width: 80,
    },
  ]
  function schedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    mutation.mutate(() => scheduleFollowUp(patientId, String(data.get('dueDate')), String(data.get('note'))))
  }
  function configure(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const expected = String(data.get('expected')).trim()
    mutation.mutate(() =>
      saveProgressSettings(patientId, expected === '' ? null : Number(expected), Number(data.get('tolerance'))),
    )
  }
  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected) return
    const data = new FormData(event.currentTarget)
    const id = selected.id
    mutation.mutate(() => reviewRecord(patientId, id, String(data.get('note'))))
  }
  if (query.isPending)
    return (
      <p role="status" className="text-sm text-slate-500">
        Loading monitoring...
      </p>
    )
  if (query.isError)
    return (
      <div role="alert" className="text-sm text-rose-700">
        {errorText(query.error)}{' '}
        <button type="button" onClick={() => void query.refetch()} className="underline">
          Retry
        </button>
      </div>
    )
  const { records, settings, assessment } = query.data
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={tableActionClass} onClick={() => openDialog('follow_up')}>
          Schedule follow-up
        </button>
        <button type="button" className={tableActionClass} onClick={() => openDialog('settings')}>
          Progress settings
        </button>
        <button type="button" className="ml-auto text-sm text-primary-700" onClick={() => void query.refetch()}>
          Refresh
        </button>
      </div>
      {mutation.isSuccess && (
        <p role="status" className="text-sm text-primary-800">
          Saved successfully.
        </p>
      )}
      <ProfileSection
        title={
          assessment.outcome === 'review'
            ? 'Progress review suggested'
            : assessment.outcome === 'deferred'
              ? 'Progress monitoring deferred'
              : 'Progress monitoring'
        }
      >
        <p className="mb-4 text-sm text-slate-600">{assessment.reason}</p>
        {Object.keys(assessment.evidence).length > 0 && <Evidence evidence={assessment.evidence} />}
        <Link
          to="/nutritionist/patients/$patientId"
          params={{ patientId }}
          search={{ tab: 'progress' }}
          className="mt-4 inline-block text-sm text-primary-700 hover:underline"
        >
          View meal logs and weight chart
        </Link>
      </ProfileSection>
      <label className="block text-sm">
        Records
        <select value={filter} onChange={(event) => setFilter(event.target.value)} className={`${field} sm:max-w-xs`}>
          <option value="all">All records</option>
          <option value="open">Open records</option>
          <option value="difficulty">Difficulties</option>
          <option value="follow_up">Follow-ups</option>
          <option value="progress">Progress alerts</option>
        </select>
      </label>
      <DataTable
        toolbar={{ title: 'Monitoring history' }}
        columns={columns}
        rows={records.filter((row) => filter === 'all' || row.status === filter || row.kind === filter)}
        getRowId={(row) => row.id}
        onRowClick={(row) => {
          mutation.reset()
          setSelected(row)
        }}
        emptyTitle="No matching records"
        emptyDescription="Reports, follow-ups and progress review flags will appear here."
      />
      <Modal
        open={dialog !== null}
        title={dialog === 'follow_up' ? 'Schedule follow-up' : 'Progress monitoring settings'}
        busy={mutation.isPending}
        onClose={() => setDialog(null)}
      >
        {dialog === 'follow_up' ? (
          <form onSubmit={schedule} className="space-y-4">
            <label className="block text-sm">
              Follow-up date
              <input type="date" name="dueDate" required className={field} />
            </label>
            <label className="block text-sm">
              Note
              <textarea name="note" maxLength={1000} className={field} rows={3} />
            </label>
            {mutation.isError && (
              <p role="alert" className="text-sm text-rose-700">
                {errorText(mutation.error)}
              </p>
            )}
            <button disabled={mutation.isPending} className={tableActionClass}>
              Schedule
            </button>
          </form>
        ) : (
          dialog === 'settings' && (
            <form onSubmit={configure} className="space-y-4">
              <p className="text-sm text-slate-500">
                Choose the expected trend and deviation tolerance for this patient. These rules request review; they
                never change targets. Leave expected change blank to disable alerts.
              </p>
              <label className="block text-sm">
                Expected change (kg/week)
                <input
                  type="number"
                  step="0.01"
                  min={-5}
                  max={5}
                  name="expected"
                  defaultValue={settings?.expectedWeeklyChange ?? ''}
                  className={field}
                />
                <span className="mt-1 block text-xs text-slate-500">
                  Negative for loss; positive for gain; zero for maintenance.
                </span>
              </label>
              <label className="block text-sm">
                Deviation tolerance (kg/week)
                <input
                  type="number"
                  step="0.01"
                  min={0.01}
                  max={5}
                  required
                  name="tolerance"
                  defaultValue={settings?.tolerance ?? ''}
                  className={field}
                />
              </label>
              {mutation.isError && (
                <p role="alert" className="text-sm text-rose-700">
                  {errorText(mutation.error)}
                </p>
              )}
              <button disabled={mutation.isPending} className={tableActionClass}>
                Save settings
              </button>
            </form>
          )
        )}
      </Modal>
      <Modal
        open={selected !== null}
        title={selected ? label(selected.kind) : 'Monitoring record'}
        busy={mutation.isPending}
        onClose={() => setSelected(null)}
      >
        {selected && (
          <div className="space-y-5 text-sm">
            <DetailGrid
              items={[
                { label: 'Status', value: selected.status },
                { label: 'Reported', value: stamp(selected.createdAt) },
                { label: 'Due date', value: selected.dueDate || 'Not applicable' },
                { label: 'Category', value: label(selected.category || selected.kind) },
              ]}
            />
            <p className="whitespace-pre-wrap break-words">{selected.note || 'No note recorded.'}</p>
            {selected.evidence && <Evidence evidence={selected.evidence} />}
            <MonitoringExplanation record={selected} />
            {selected.reviewedAt && (
              <p className="whitespace-pre-wrap break-words">
                Reviewed {stamp(selected.reviewedAt)}
                {selected.reviewNote ? `: ${selected.reviewNote}` : ''}
              </p>
            )}
            {selected.status === 'open' && (
              <form onSubmit={review} className="space-y-4">
                <label className="block text-sm">
                  Review note {selected.kind === 'difficulty' && '(shared with patient)'}
                  <textarea name="note" rows={3} maxLength={1000} className={field} />
                </label>
                {mutation.isError && (
                  <p role="alert" className="text-rose-700">
                    {errorText(mutation.error)}
                  </p>
                )}
                <button disabled={mutation.isPending} className={tableActionClass}>
                  {mutation.isPending
                    ? 'Saving...'
                    : selected.kind === 'follow_up'
                      ? 'Mark follow-up completed'
                      : 'Mark reviewed'}
                </button>
              </form>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
