import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { DataTable, type DataTableColumn } from '../../components/data-table/data-table'
import { tableActionClass } from '../../components/data-table/data-table-toolbar'
import { ApiClientError } from '../../lib/api-client'
import { getPatients } from '../patients/patients-api'
import {
  assessPatientEnergy,
  getEnergyProposals,
  type EnergyAssessmentResult,
  type EnergyProposalSummary,
  type ProposalStatus,
} from './adaptive-reviews-api'
import { ProposalDetails } from './proposal-details'

const fieldClass =
  'h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-100'
const statuses: ProposalStatus[] = ['pending', 'approved', 'rejected', 'deferred']
const errorText = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'Could not load the records. Please try again.'
const kcal = (value: number) => `${value.toLocaleString()} kcal`

export function AdaptiveReviews({
  initialPatientId,
  initialProposalId,
}: {
  initialPatientId?: string
  initialProposalId?: string
}) {
  const assessmentBusy = useIsMutating({ mutationKey: ['energy-assessment'] }) > 0
  const patients = useQuery({ queryKey: ['patients'], queryFn: () => getPatients() })
  const [patientId, setPatientId] = useState(initialPatientId ?? '')
  const selected = patients.data?.find((patient) => patient.id === patientId)

  return (
    <section className="mx-auto max-w-6xl space-y-6 pb-10">
      <header>
        <h1 className="text-2xl font-semibold text-[#021631]">Adaptive reviews</h1>
        <p className="mt-2 text-sm text-slate-500">
          Select a patient to see their energy-target proposals and review statuses.
        </p>
      </header>
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <label className="grid max-w-xl gap-2 text-sm font-medium text-slate-700">
          Patient
          <select
            className={fieldClass}
            value={patientId}
            disabled={assessmentBusy || patients.isPending || patients.isError || patients.data?.length === 0}
            onChange={(event) => setPatientId(event.target.value)}
          >
            <option value="">{patients.isPending ? 'Loading patients...' : 'Select a patient'}</option>
            {patients.data?.map((patient) => (
              <option key={patient.id} value={patient.id}>
                {patient.user.displayName} ({patient.user.email})
              </option>
            ))}
          </select>
        </label>
        {patients.isPending && (
          <p role="status" className="mt-3 text-sm text-slate-500">
            Loading your patients...
          </p>
        )}
        {patients.isError && (
          <p role="alert" className="mt-3 text-sm text-rose-700">
            {errorText(patients.error)}{' '}
            <button type="button" onClick={() => void patients.refetch()} className="underline">
              Retry
            </button>
          </p>
        )}
        {patients.isSuccess && patients.data.length === 0 && (
          <p className="mt-3 text-sm text-slate-500">
            No patients yet. Create a patient from the Patients page to get started.
          </p>
        )}
      </div>
      {selected && !patients.isError ? (
        <ProposalList
          key={selected.id}
          patientId={selected.id}
          patientName={selected.user.displayName}
          initialProposalId={selected.id === initialPatientId ? initialProposalId : undefined}
        />
      ) : patients.isSuccess && patients.data.length > 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <h2 className="font-medium text-slate-800">Choose a patient</h2>
          <p className="mt-2 text-sm text-slate-500">Their existing proposals will appear here.</p>
        </div>
      ) : null}
    </section>
  )
}

function ProposalList({
  patientId,
  patientName,
  initialProposalId,
}: {
  patientId: string
  patientName: string
  initialProposalId?: string
}) {
  const client = useQueryClient()
  const assessmentBusy = useIsMutating({ mutationKey: ['energy-assessment'] }) > 0
  const query = useQuery({ queryKey: ['energy-proposals', patientId], queryFn: () => getEnergyProposals(patientId) })
  const [status, setStatus] = useState<ProposalStatus | 'all'>('all')
  const [selectedId, setSelectedId] = useState<string | null>(initialProposalId ?? null)
  const selected = query.data?.find((proposal) => proposal.id === selectedId)
  const assessment = useMutation({
    mutationKey: ['energy-assessment', patientId],
    mutationFn: (bypassWeightChangeCheck: boolean) => assessPatientEnergy(patientId, bypassWeightChangeCheck),
    retry: false,
    onSuccess: (result) => {
      if (result.outcome === 'proposal') setStatus('all')
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['energy-proposals', patientId] }),
  })
  const pendingProposal = query.data?.some((proposal) => proposal.status === 'pending')
  const assessmentProposalId = assessment.data?.outcome === 'proposal' ? assessment.data.proposal.id : null
  const assessmentAlreadyReviewed = query.data?.some(
    (proposal) => proposal.id === assessmentProposalId && proposal.status !== 'pending',
  )
  const rows = (query.data ?? []).filter((proposal) => status === 'all' || proposal.status === status)
  const columns: DataTableColumn<EnergyProposalSummary>[] = [
    {
      id: 'submitted',
      header: 'Submitted',
      visibleFrom: 'md',
      cell: (proposal) => new Date(proposal.createdAt).toLocaleString(),
    },
    { id: 'current', header: 'Current / day', width: '23%', cell: (proposal) => kcal(proposal.currentEnergyKcal) },
    { id: 'proposed', header: 'Proposed / day', width: '23%', cell: (proposal) => kcal(proposal.proposedEnergyKcal) },
    {
      id: 'adjustment',
      header: 'Change / day',
      visibleFrom: 'lg',
      width: '15%',
      cell: (proposal) => `${proposal.adjustmentKcal > 0 ? '+' : ''}${kcal(proposal.adjustmentKcal)}`,
    },
    {
      id: 'view',
      header: 'Details',
      width: 75,
      cell: (proposal) => (
        <button
          type="button"
          aria-label={`View proposal from ${new Date(proposal.createdAt).toLocaleDateString()}`}
          onClick={() => setSelectedId(proposal.id)}
          className="font-medium text-primary-700 hover:underline"
        >
          View
        </button>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      width: '19%',
      cell: (proposal) => (
        <span
          className={`rounded-full px-2 py-1 text-xs font-medium capitalize ${proposal.status === 'pending' ? 'bg-amber-50 text-amber-800' : proposal.status === 'approved' ? 'bg-primary-50 text-primary-800' : proposal.status === 'rejected' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'}`}
        >
          {proposal.status}
        </span>
      ),
    },
  ]
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="font-medium text-slate-900">Assess energy needs</h2>
          <p className="mt-1 text-sm text-slate-500">Check recorded progress against the current plan.</p>
        </div>
        <button
          type="button"
          disabled={assessmentBusy || query.isPending || query.isError || pendingProposal}
          onClick={() => assessment.mutate(false)}
          className={`${tableActionClass} disabled:cursor-not-allowed disabled:opacity-50`}
        >
          {assessment.isPending ? 'Assessing...' : 'Run assessment'}
        </button>
        {pendingProposal && !assessment.isPending && (
          <p className="w-full text-sm text-amber-800">
            A pending proposal already exists. Review it before requesting another proposal.
          </p>
        )}
      </div>
      {assessment.isPending && (
        <p role="status" className="text-sm text-slate-500">
          Checking progress for {patientName}. The explanation may take a moment to generate.
        </p>
      )}
      {assessment.isError && (
        <p role="alert" className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">
          Assessment could not be completed. {errorText(assessment.error)}
        </p>
      )}
      {assessment.isSuccess && !assessmentAlreadyReviewed && (
        <AssessmentResult
          result={assessment.data}
          onContinue={() => assessment.mutate(true)}
          continueDisabled={assessmentBusy || query.isPending || query.isError || Boolean(pendingProposal)}
        />
      )}
      <p className="text-sm text-slate-500">
        Proposals for <span className="font-medium text-slate-700">{patientName}</span>. A proposed calorie target
        remains inactive until the review and meal-plan approval steps are completed.
      </p>
      <DataTable
        toolbar={{
          title: 'Energy proposals',
          filters: (
            <select
              aria-label="Filter proposal status"
              className={fieldClass}
              value={status}
              onChange={(event) => setStatus(event.target.value as ProposalStatus | 'all')}
            >
              <option value="all">All statuses</option>
              {statuses.map((value) => (
                <option key={value} value={value}>
                  {value.charAt(0).toUpperCase() + value.slice(1)}
                </option>
              ))}
            </select>
          ),
        }}
        columns={columns}
        rows={rows}
        getRowId={(proposal) => proposal.id}
        isLoading={query.isPending}
        loadingTitle="Loading proposals..."
        errorTitle="Unable to load proposals"
        error={query.isError ? errorText(query.error) : null}
        emptyTitle={status === 'all' ? 'No proposals yet' : 'No matching proposals'}
        emptyDescription={
          status === 'all'
            ? 'This patient has no saved energy-target proposals.'
            : 'Choose another status to see more proposals.'
        }
      />
      {query.isError && (
        <button
          type="button"
          onClick={() => void query.refetch()}
          className="text-sm font-medium text-primary-700 underline"
        >
          Retry proposals
        </button>
      )}
      {selected && (
        <ProposalDetails
          proposal={selected}
          patientId={patientId}
          patientName={patientName}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  )
}

function AssessmentResult({
  result,
  onContinue,
  continueDisabled,
}: {
  result: EnergyAssessmentResult
  onContinue: () => void
  continueDisabled: boolean
}) {
  const deferred = result.outcome === 'deferred'
  const evidence = deferred ? result.evidence : result.proposal.evidence
  const uncertainty = deferred ? result.uncertainty : result.proposal.uncertainty
  const metrics: Array<{ label: string; value: string }> = []
  if (typeof evidence.observationDays === 'number')
    metrics.push({ label: 'Observation period', value: `${evidence.observationDays} days` })
  if (typeof evidence.weightEntryCount === 'number')
    metrics.push({ label: 'Weight entries', value: String(evidence.weightEntryCount) })
  if (typeof evidence.dayCompleteness === 'number')
    metrics.push({ label: 'Completed-day completeness', value: `${Math.round(evidence.dayCompleteness * 100)}%` })
  if (typeof evidence.usableDays === 'number' && typeof evidence.expectedDays === 'number')
    metrics.push({ label: 'Completed days', value: `${evidence.usableDays} of ${evidence.expectedDays}` })
  return (
    <section
      role="status"
      className={`space-y-3 rounded-xl border p-5 ${deferred ? 'border-amber-200 bg-amber-50' : 'border-primary-100 bg-primary-50'}`}
    >
      <h2 className="font-semibold text-slate-900">
        {deferred ? 'Assessment deferred' : 'Proposal created for review'}
      </h2>
      {deferred ? (
        <p className="text-sm text-amber-900">{result.reason}</p>
      ) : (
        <>
          <p className="font-medium text-primary-900">
            {kcal(result.proposal.currentEnergyKcal)} → {kcal(result.proposal.proposedEnergyKcal)} per day
          </p>
          <p className="whitespace-pre-wrap break-words text-sm text-slate-700">{result.proposal.explanation}</p>
          <p className="text-sm text-primary-900">The proposal is pending review. The active plan has not changed.</p>
        </>
      )}
      {metrics.length > 0 && (
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          {metrics.map((metric) => (
            <div key={metric.label}>
              <dt className="text-slate-500">{metric.label}</dt>
              <dd className="mt-1 font-medium text-slate-800">{metric.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {uncertainty.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-xs leading-5 text-slate-600">
          {uncertainty.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      )}
      {deferred && (
        <p className="text-xs text-slate-600">No proposal was created and the active plan remains unchanged.</p>
      )}
      {deferred && evidence.dataQualityCheck === 'abrupt_weight_change' && (
        <button
          type="button"
          disabled={continueDisabled}
          onClick={onContinue}
          className={`${tableActionClass} disabled:cursor-not-allowed disabled:opacity-50`}
        >
          Continue anyway
        </button>
      )}
    </section>
  )
}
