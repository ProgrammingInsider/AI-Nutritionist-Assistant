import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'

import { MealPlanHistory } from '../../components/patient-profile/meal-plan-history'
import { TagList } from '../../components/patient-profile/profile-section'
import { getPatient } from '../../features/patients/patients-api'
import { EditAssessmentModal } from '../../features/patients/edit-assessment-modal'
import { PatientProgress } from '../../features/patients/patient-progress'
import { PatientChangeRequests } from '../../features/patients/patient-change-requests'
import { ApiClientError } from '../../lib/api-client'
import { NutritionistMonitoring } from '../../features/monitoring/monitoring-panels'

type PatientTab = 'overview' | 'progress' | 'change-requests' | 'monitoring'
export const Route = createFileRoute('/_protected/nutritionist/patients/$patientId')({
  component: PatientDetailPage,
  validateSearch: (search: Record<string, unknown>): { tab?: PatientTab } => ({
    tab: ['overview', 'progress', 'change-requests', 'monitoring'].includes(String(search.tab))
      ? (search.tab as PatientTab)
      : undefined,
  }),
})

function PatientDetailPage() {
  const { patientId } = Route.useParams()
  const [editOpen, setEditOpen] = useState(false)
  const [saved, setSaved] = useState(false)
  const { tab = 'overview' } = Route.useSearch()
  const navigate = useNavigate()
  const setTab = (next: PatientTab) => {
    void navigate({ to: '/nutritionist/patients/$patientId', params: { patientId }, search: { tab: next } })
  }
  const query = useQuery({ queryKey: ['patient', patientId], queryFn: () => getPatient(patientId) })
  const backLink = (
    <Link
      to="/nutritionist/patients"
      className="inline-flex items-center gap-2 text-sm font-medium text-primary-700 hover:text-primary-900"
    >
      <span aria-hidden="true">←</span>Back to patients
    </Link>
  )
  if (query.isPending)
    return (
      <section>
        {backLink}
        <p role="status" className="mt-6 text-sm text-slate-500">
          Loading patient profile…
        </p>
      </section>
    )
  if (query.isError)
    return (
      <section>
        {backLink}
        <div role="alert" className="mt-6 rounded-lg bg-white p-8">
          <h1 className="font-semibold text-slate-950">Unable to load patient profile</h1>
          <p className="mt-2 text-sm text-slate-600">
            {query.error instanceof ApiClientError ? query.error.message : 'Please try again.'}
          </p>
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="mt-4 text-sm font-medium text-primary-700"
          >
            Try again
          </button>
        </div>
      </section>
    )

  const patient = query.data
  const initials = patient.user.displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
  const edit = () => {
    setSaved(false)
    setEditOpen(true)
  }
  const sex = patient.sex ? patient.sex.replace(/_/g, ' ').replace(/^./, (letter) => letter.toUpperCase()) : 'Not set'
  return (
    <section className="mx-auto w-full max-w-[1200px] space-y-6 pb-10 text-[#021631]">
      {backLink}
      {saved && (
        <p role="status" className="rounded-lg bg-primary-50 p-3 text-sm text-primary-800">
          Assessment updated successfully.
        </p>
      )}

      <header className="flex flex-col gap-5 rounded-lg bg-white p-6 sm:flex-row sm:items-center sm:p-8">
        <div
          className="grid size-16 shrink-0 place-items-center rounded-full bg-primary-100 text-xl font-semibold text-primary-800"
          aria-hidden="true"
        >
          {initials || 'P'}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-[#021631]/50">Patient profile</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{patient.user.displayName}</h1>
          <p className="mt-1 break-all text-sm text-[#021631]/60">{patient.user.email}</p>
        </div>
        <button
          type="button"
          onClick={edit}
          className="inline-flex h-10 items-center justify-center gap-2 self-start rounded-[10px] bg-primary-700 px-4 text-sm font-semibold text-white hover:bg-primary-800 sm:self-auto"
        >
          <PencilIcon />
          Edit assessment
        </button>
      </header>

      <div
        role="tablist"
        aria-label="Patient sections"
        className="flex gap-1 overflow-x-auto border-b border-slate-200"
      >
        {(['overview', 'progress', 'change-requests', 'monitoring'] as const).map((value) => (
          <button
            key={value}
            id={`patient-${value}-tab`}
            type="button"
            role="tab"
            aria-selected={tab === value}
            aria-controls={`patient-${value}-panel`}
            onClick={() => setTab(value)}
            className={`shrink-0 border-b-2 px-5 py-3 text-sm font-medium capitalize ${tab === value ? 'border-primary-700 text-primary-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
          >
            {value.replace('-', ' ')}
          </button>
        ))}
      </div>
      {tab === 'overview' ? (
        <div id="patient-overview-panel" role="tabpanel" aria-labelledby="patient-overview-tab" className="space-y-6">
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 space-y-6">
              <DetailCard
                title="Patient details"
                action={
                  <button
                    type="button"
                    onClick={edit}
                    aria-label="Edit patient assessment"
                    className="rounded-md p-2 text-primary-700 hover:bg-primary-50"
                  >
                    <PencilIcon />
                  </button>
                }
              >
                <dl className="grid gap-x-6 gap-y-7 sm:grid-cols-2 2xl:grid-cols-3">
                  <DetailItem label="Height" value={patient.heightCm === null ? 'Not set' : `${patient.heightCm} cm`} />
                  <DetailItem
                    label="Current weight"
                    value={patient.currentWeightKg === null ? 'Not set' : `${patient.currentWeightKg} kg`}
                  />
                  <DetailItem label="Date of birth" value={patient.dateOfBirth ?? 'Not set'} />
                  <DetailItem label="Sex" value={sex} />
                  <DetailItem label="Activity level" value={patient.activityLevel ?? 'Not set'} />
                  <DetailItem label="Meals per day" value={patient.mealsPerDay ?? 'Not set'} />
                  <DetailItem label="Weekly budget" value={patient.weeklyBudget ?? 'Not set'} />
                </dl>
              </DetailCard>

              <DetailCard title="Goals and preferences">
                <div className="space-y-6">
                  <LabelledTags label="Goals" items={patient.goals} emptyLabel="No goals recorded" />
                  <LabelledTags
                    label="Food preferences"
                    items={patient.preferences}
                    emptyLabel="No preferences recorded"
                  />
                </div>
              </DetailCard>
              <DetailCard title="Health notes">
                <p className="whitespace-pre-wrap break-words text-sm leading-7 text-[#021631]/75">
                  {patient.healthNotes || 'No health notes recorded.'}
                </p>
              </DetailCard>
            </div>

            <aside className="min-w-0">
              <DetailCard title="Dietary restrictions">
                <div className="space-y-7">
                  <LabelledTags label="Allergies" items={patient.allergies} emptyLabel="No allergies recorded" danger />
                  <LabelledTags
                    label="Prohibited foods"
                    items={patient.prohibitedFoods}
                    emptyLabel="No prohibited foods recorded"
                    danger
                  />
                  <LabelledTags
                    label="Dietary requirements"
                    items={patient.dietaryRestrictions}
                    emptyLabel="No dietary requirements recorded"
                  />
                </div>
              </DetailCard>
            </aside>
          </div>

          <MealPlanHistory patientId={patientId} />
        </div>
      ) : tab === 'progress' ? (
        <div id="patient-progress-panel" role="tabpanel" aria-labelledby="patient-progress-tab">
          <PatientProgress key={patientId} patientId={patientId} />
        </div>
      ) : tab === 'monitoring' ? (
        <div id="patient-monitoring-panel" role="tabpanel" aria-labelledby="patient-monitoring-tab">
          <NutritionistMonitoring key={patientId} patientId={patientId} />
        </div>
      ) : (
        <div id="patient-change-requests-panel" role="tabpanel" aria-labelledby="patient-change-requests-tab">
          <PatientChangeRequests key={patientId} patient={patient} />
        </div>
      )}
      <EditAssessmentModal
        patient={patient}
        open={editOpen}
        onClose={() => setEditOpen(false)}
        onSaved={() => setSaved(true)}
      />
    </section>
  )
}

function DetailCard({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="min-w-0 rounded-lg bg-white p-6 sm:p-8">
      <div className="mb-6 flex items-center justify-between gap-3">
        <h2 className="text-xl font-semibold leading-7 tracking-tight">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

function DetailItem({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm font-medium leading-6 text-[#021631]/60">{label}</dt>
      <dd className="mt-1 break-words text-base font-medium leading-6">{value}</dd>
    </div>
  )
}

function LabelledTags({
  label,
  items,
  emptyLabel,
  danger = false,
}: {
  label: string
  items: string[]
  emptyLabel: string
  danger?: boolean
}) {
  return (
    <div>
      <h3 className={`mb-3 text-sm font-medium ${danger && items.length ? 'text-rose-700' : 'text-[#021631]/60'}`}>
        {label}
      </h3>
      <TagList items={items} emptyLabel={emptyLabel} tone={danger ? 'danger' : 'default'} />
    </div>
  )
}

function PencilIcon() {
  return (
    <svg
      className="size-4 shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15Z" />
    </svg>
  )
}
