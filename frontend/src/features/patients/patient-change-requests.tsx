import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'

import { DataTable, type DataTableColumn } from '../../components/data-table/data-table'
import { Modal } from '../../components/ui/modal'
import { ApiClientError } from '../../lib/api-client'
import type { PatientDetail } from './patients-api'
import {
  getPatientChangeRequests,
  reviewPatientChangeRequest,
  type PatientChangeRequest,
} from './patient-change-requests-api'

const labels: Record<string, string> = {
  heightCm: 'Height (cm)',
  currentWeightKg: 'Current weight (kg)',
  dateOfBirth: 'Date of birth',
  sex: 'Sex',
  goals: 'Goals',
  activityLevel: 'Activity level',
  healthNotes: 'Health notes',
  allergies: 'Allergies',
  prohibitedFoods: 'Prohibited foods',
  dietaryRestrictions: 'Dietary restrictions',
  preferences: 'Preferences',
  weeklyBudget: 'Weekly budget',
  mealsPerDay: 'Meals per day',
}
function display(value: unknown): string {
  if (value === null || value === undefined || value === '') return 'Not set'
  if (Array.isArray(value)) return value.length ? value.map(String).join(', ') : 'None recorded'
  return typeof value === 'object' ? JSON.stringify(value) : String(value).replace(/_/g, ' ')
}
function dateTime(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}
const errorText = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'The request failed. Please try again.'

export function PatientChangeRequests({ patient }: { patient: PatientDetail }) {
  const query = useQuery({
    queryKey: ['patient-change-requests', patient.id],
    queryFn: () => getPatientChangeRequests(patient.id),
  })
  const [selected, setSelected] = useState<PatientChangeRequest | null>(null)
  const [message, setMessage] = useState('')
  const columns: DataTableColumn<PatientChangeRequest>[] = [
    {
      id: 'date',
      header: 'Submitted',
      visibleFrom: 'md',
      width: '25%',
      cell: (request) => dateTime(request.createdAt),
    },
    {
      id: 'fields',
      header: 'Proposed fields',
      cell: (request) =>
        Object.keys(request.requestedChanges)
          .map((field) => labels[field] ?? field)
          .join(', '),
    },
    {
      id: 'status',
      header: 'Status',
      width: 120,
      cell: (request) => (
        <span
          className={`rounded-full px-2 py-1 text-xs font-medium capitalize ${request.status === 'pending' ? 'bg-amber-50 text-amber-800' : request.status === 'approved' ? 'bg-primary-50 text-primary-800' : 'bg-rose-50 text-rose-700'}`}
        >
          {request.status}
        </span>
      ),
    },
    {
      id: 'action',
      header: 'Action',
      width: 100,
      cell: (request) => (
        <button
          type="button"
          onClick={() => {
            setMessage('')
            setSelected(request)
          }}
          className="text-sm font-medium text-primary-700 hover:underline"
        >
          {request.status === 'pending' ? 'Review' : 'View'}
        </button>
      ),
    },
  ]
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold">Patient change requests</h2>
        <p className="mt-2 text-sm text-slate-500">Review proposed assessment changes before they take effect.</p>
      </div>
      {message && (
        <p role="status" className="rounded-lg bg-primary-50 p-3 text-sm text-primary-800">
          {message}
        </p>
      )}
      <DataTable
        columns={columns}
        rows={query.data ?? []}
        getRowId={(request) => request.id}
        isLoading={query.isPending}
        loadingTitle="Loading change requests…"
        errorTitle="Unable to load change requests"
        error={query.isError ? errorText(query.error) : null}
        emptyTitle="No change requests"
        emptyDescription="Assessment changes proposed by this patient will appear here."
        onRowClick={(request) => {
          setMessage('')
          setSelected(request)
        }}
      />
      {query.isError && (
        <button type="button" onClick={() => void query.refetch()} className="text-sm font-medium text-primary-700">
          Try again
        </button>
      )}
      {selected && (
        <ReviewRequest
          key={selected.id}
          request={selected}
          patient={patient}
          onClose={() => setSelected(null)}
          onReviewed={(decision) => {
            setSelected(null)
            setMessage(
              decision === 'approve'
                ? 'Request approved and patient assessment updated.'
                : 'Request rejected. The proposed changes were not applied.',
            )
          }}
        />
      )}
    </section>
  )
}

function ReviewRequest({
  request,
  patient,
  onClose,
  onReviewed,
}: {
  request: PatientChangeRequest
  patient: PatientDetail
  onClose: () => void
  onReviewed: (decision: 'approve' | 'reject') => void
}) {
  const client = useQueryClient()
  const [decision, setDecision] = useState<'approve' | 'reject'>('approve')
  const [reason, setReason] = useState('')
  const mutation = useMutation({
    mutationFn: ({ decision, reason }: { decision: 'approve' | 'reject'; reason: string }) =>
      reviewPatientChangeRequest(request.id, decision, reason),
    onSuccess: async (_, variables) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['patient-change-requests', patient.id] }),
        client.invalidateQueries({ queryKey: ['patient', patient.id] }),
        client.invalidateQueries({ queryKey: ['patients'] }),
      ])
      onReviewed(variables.decision)
    },
    onError: () => {
      void client.invalidateQueries({ queryKey: ['patient-change-requests', patient.id] })
    },
  })
  const pending = request.status === 'pending'
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    mutation.mutate({ decision, reason: reason.trim() })
  }
  return (
    <Modal
      open
      title={pending ? 'Review assessment changes' : 'Assessment change request'}
      onClose={onClose}
      busy={mutation.isPending}
    >
      <p className="text-sm text-slate-500">
        Submitted {dateTime(request.createdAt)} · <span className="capitalize">{request.status}</span>
      </p>
      <p className="mt-3 text-xs leading-5 text-slate-500">
        Current values reflect the patient profile now. They are not a historical snapshot of the submission date.
      </p>
      <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="bg-primary-50">
            <tr>
              <th scope="col" className="w-1/4 p-3 font-medium">
                Field
              </th>
              <th scope="col" className="p-3 font-medium">
                Current
              </th>
              <th scope="col" className="p-3 font-medium">
                Proposed
              </th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(request.requestedChanges).map(([field, value]) => (
              <tr key={field} className="border-t border-slate-100">
                <th scope="row" className="break-words p-3 align-top font-medium">
                  {labels[field] ?? field}
                </th>
                <td className="whitespace-pre-wrap break-words p-3 align-top text-slate-600">
                  {display(field in patient ? patient[field as keyof PatientDetail] : undefined)}
                </td>
                <td className="whitespace-pre-wrap break-words p-3 align-top text-primary-900">{display(value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pending ? (
        <form onSubmit={submit} className="mt-5 space-y-4">
          <fieldset disabled={mutation.isPending} className="space-y-4">
            <legend className="mb-2 text-sm font-medium">Decision</legend>
            <div className="flex gap-5 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="decision"
                  checked={decision === 'approve'}
                  onChange={() => setDecision('approve')}
                />
                Approve
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="decision"
                  checked={decision === 'reject'}
                  onChange={() => setDecision('reject')}
                />
                Reject
              </label>
            </div>
            <label className="grid gap-2 text-sm font-medium">
              Review reason (optional)
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={1000}
                rows={3}
                className="rounded-lg border border-slate-300 p-3 text-sm"
              />
            </label>
          </fieldset>
          {mutation.isError && (
            <p role="alert" className="text-sm text-rose-700">
              {errorText(mutation.error)}
            </p>
          )}
          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={mutation.isPending}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${decision === 'approve' ? 'bg-primary-700 hover:bg-primary-800' : 'bg-rose-700 hover:bg-rose-800'}`}
            >
              {mutation.isPending ? 'Saving…' : decision === 'approve' ? 'Confirm approval' : 'Confirm rejection'}
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-5 space-y-2 text-sm">
          <p>Reviewed: {request.reviewedAt ? dateTime(request.reviewedAt) : 'Not recorded'}</p>
          <p className="whitespace-pre-wrap break-words text-slate-600">
            Review reason: {request.decisionReason || 'Not recorded'}
          </p>
        </div>
      )}
    </Modal>
  )
}
