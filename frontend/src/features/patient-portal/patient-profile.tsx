import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { DataTable, type DataTableColumn } from '../../components/data-table/data-table'
import { tableActionClass } from '../../components/data-table/data-table-toolbar'
import { DetailGrid, ProfileSection, TagList } from '../../components/patient-profile/profile-section'
import { Modal } from '../../components/ui/modal'
import { ApiClientError } from '../../lib/api-client'
import { EditAssessmentModal } from '../patients/edit-assessment-modal'
import type { PatientAssessmentInput } from '../patients/patients-api'
import type { PatientChangeRequest } from '../patients/patient-change-requests-api'
import { getMyProfile, getMyProfileRequests, submitMyProfileRequest } from './patient-profile-api'
import { PatientDifficulties } from '../monitoring/monitoring-panels'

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
  preferences: 'Food preferences',
  weeklyBudget: 'Weekly budget',
  mealsPerDay: 'Meals per day',
}
const errorText = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'Could not load your details. Please try again.'
function display(value: unknown): string {
  if (value === null || value === undefined || value === '') return 'Not set'
  if (Array.isArray(value)) return value.length ? value.join(', ') : 'None recorded'
  return String(value).replace(/_/g, ' ')
}
const dateTime = (value: string) => new Date(value).toLocaleString()

export function PatientProfile() {
  const client = useQueryClient()
  const profile = useQuery({ queryKey: ['my-profile'], queryFn: getMyProfile })
  const requests = useQuery({ queryKey: ['my-profile-requests'], queryFn: getMyProfileRequests })
  const [editing, setEditing] = useState(false)
  const [selected, setSelected] = useState<PatientChangeRequest | null>(null)
  const [saved, setSaved] = useState(false)
  const patient = profile.data
  async function propose(input: PatientAssessmentInput) {
    if (!patient) throw new Error('Reload your profile before submitting changes.')
    const changes = Object.fromEntries(
      Object.entries(input).filter(
        ([key, value]) => JSON.stringify(value) !== JSON.stringify(patient[key as keyof PatientAssessmentInput]),
      ),
    ) as Partial<PatientAssessmentInput>
    if (!Object.keys(changes).length) throw new Error('Change at least one field before submitting your request.')
    return submitMyProfileRequest(changes)
  }
  const columns: DataTableColumn<PatientChangeRequest>[] = [
    {
      id: 'date',
      header: 'Submitted',
      width: '25%',
      visibleFrom: 'md',
      cell: (request) => dateTime(request.createdAt),
    },
    {
      id: 'fields',
      header: 'Requested changes',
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
          className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${request.status === 'pending' ? 'bg-amber-50 text-amber-800' : request.status === 'approved' ? 'bg-primary-50 text-primary-800' : 'bg-rose-50 text-rose-700'}`}
        >
          {request.status}
        </span>
      ),
    },
    {
      id: 'action',
      header: 'Action',
      width: 85,
      cell: (request) => (
        <button type="button" onClick={() => setSelected(request)} className="text-primary-700 hover:underline">
          View
        </button>
      ),
    },
  ]
  return (
    <section className="mx-auto max-w-6xl space-y-6 pb-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#021631]">My profile</h1>
          <p className="mt-2 text-sm text-slate-500">
            Your current assessment and dietary information. Proposed changes require nutritionist approval.
          </p>
        </div>
        <button
          type="button"
          className={tableActionClass}
          disabled={!patient || profile.isError}
          onClick={() => {
            setSaved(false)
            setEditing(true)
          }}
        >
          Propose changes
        </button>
      </header>
      {saved && (
        <p role="status" className="rounded-lg bg-primary-50 p-4 text-sm text-primary-800">
          Request submitted for nutritionist review. Your current profile stays unchanged until approval.
        </p>
      )}
      {profile.isPending ? (
        <p role="status" className="text-sm text-slate-500">
          Loading your profile...
        </p>
      ) : profile.isError ? (
        <div role="alert" className="rounded-xl bg-white p-5 text-sm text-rose-700">
          {errorText(profile.error)}{' '}
          <button type="button" className="underline" onClick={() => void profile.refetch()}>
            Retry
          </button>
        </div>
      ) : (
        patient && (
          <>
            <ProfileSection title="Personal details">
              <DetailGrid
                items={[
                  { label: 'Name', value: patient.user.displayName },
                  { label: 'Email', value: patient.user.email },
                  { label: 'Height', value: patient.heightCm === null ? 'Not set' : `${patient.heightCm} cm` },
                  {
                    label: 'Current assessment weight',
                    value: patient.currentWeightKg === null ? 'Not set' : `${patient.currentWeightKg} kg`,
                  },
                  { label: 'Date of birth', value: display(patient.dateOfBirth) },
                  { label: 'Sex', value: display(patient.sex) },
                  { label: 'Activity level', value: display(patient.activityLevel) },
                  { label: 'Meals per day', value: display(patient.mealsPerDay) },
                  { label: 'Weekly budget', value: display(patient.weeklyBudget) },
                ]}
              />
            </ProfileSection>
            <div className="grid items-start gap-5 md:grid-cols-2">
              <ProfileSection title="Goals">
                <TagList items={patient.goals} />
              </ProfileSection>
              <ProfileSection title="Food preferences">
                <TagList items={patient.preferences} />
              </ProfileSection>
              <ProfileSection title="Allergies">
                <TagList items={patient.allergies} tone="danger" />
              </ProfileSection>
              <ProfileSection title="Prohibited foods">
                <TagList items={patient.prohibitedFoods} tone="danger" />
              </ProfileSection>
              <ProfileSection title="Dietary restrictions">
                <TagList items={patient.dietaryRestrictions} />
              </ProfileSection>
              <ProfileSection title="Health notes">
                <p className="whitespace-pre-wrap break-words text-sm text-slate-600">
                  {patient.healthNotes || 'No health notes recorded.'}
                </p>
              </ProfileSection>
            </div>
          </>
        )
      )}
      <PatientDifficulties />
      <DataTable
        toolbar={{ title: 'Change requests' }}
        columns={columns}
        rows={requests.data ?? []}
        getRowId={(request) => request.id}
        isLoading={requests.isPending}
        loadingTitle="Loading change requests..."
        errorTitle="Unable to load change requests"
        error={requests.isError ? errorText(requests.error) : null}
        emptyTitle="No change requests"
        emptyDescription="Your proposed profile changes and review decisions will appear here."
        onRowClick={setSelected}
      />
      {requests.isError && (
        <button type="button" className="text-sm font-medium text-primary-700" onClick={() => void requests.refetch()}>
          Retry change requests
        </button>
      )}
      {editing && patient && (
        <EditAssessmentModal
          patient={patient}
          open
          onClose={() => setEditing(false)}
          submitAssessment={propose}
          title="Propose profile changes"
          description="Edit the information you want your nutritionist to review. Only changed fields will be submitted. Clear a field to request its removal. Your profile changes only after approval."
          submitLabel="Submit for review"
          onSaved={async () => {
            setSaved(true)
            await client.invalidateQueries({ queryKey: ['my-profile-requests'] })
          }}
        />
      )}
      {selected && (
        <Modal open title="Profile change request" onClose={() => setSelected(null)}>
          <p className="text-sm text-slate-500">
            Submitted {dateTime(selected.createdAt)} · <span className="capitalize">{selected.status}</span>
          </p>
          <dl className="mt-5 space-y-4">
            {Object.entries(selected.requestedChanges).map(([key, value]) => (
              <div key={key} className="border-b border-slate-100 pb-3">
                <dt className="text-sm font-medium">{labels[key] ?? key}</dt>
                <dd className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-600">{display(value)}</dd>
              </div>
            ))}
          </dl>
          {selected.status === 'pending' ? (
            <p className="mt-5 text-sm text-amber-800">Awaiting nutritionist review.</p>
          ) : (
            <div className="mt-5 space-y-2 text-sm">
              <p>Reviewed: {selected.reviewedAt ? dateTime(selected.reviewedAt) : 'Not recorded'}</p>
              <p className="whitespace-pre-wrap break-words text-slate-600">
                Decision reason: {selected.decisionReason || 'No reason provided.'}
              </p>
            </div>
          )}
        </Modal>
      )}
    </section>
  )
}
