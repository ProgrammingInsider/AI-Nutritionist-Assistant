import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'

import { DataTable, type DataTableColumn } from '../../components/data-table/data-table'
import { RowActions } from '../../components/data-table/row-actions'
import { EditAssessmentModal } from '../../features/patients/edit-assessment-modal'
import { getPatient } from '../../features/patients/patients-api'
import { tableActionClass } from '../../components/data-table/data-table-toolbar'
import { getPatients, type PatientSummary } from '../../features/patients/patients-api'
import { CreatePatientModal } from '../../features/patients/create-patient-modal'
import { ApiClientError } from '../../lib/api-client'

export const Route = createFileRoute('/_protected/nutritionist/patients/')({ component: PatientsTable })

const baseColumns: DataTableColumn<PatientSummary>[] = [
  {
    id: 'patient',
    header: 'Patient',
    cell: (patient) => (
      <div className="flex min-w-0 flex-col">
        <p className="truncate text-sm font-medium text-[#021631]">{patient.user.displayName}</p>
        <p className="truncate text-xs text-[#021631]/60">{patient.user.email}</p>
      </div>
    ),
  },
  {
    id: 'goals',
    header: 'Goals',
    cell: (patient) =>
      patient.goals.length ? patient.goals.join(', ') : <span className="text-slate-400">Not set</span>,
  },
  {
    id: 'activity',
    header: 'Activity',
    cell: (patient) => patient.activityLevel ?? <span className="text-slate-400">Not set</span>,
  },
  {
    id: 'weight',
    header: 'Current weight',
    cell: (patient) =>
      patient.currentWeightKg === null ? (
        <span className="text-slate-400">Not set</span>
      ) : (
        `${patient.currentWeightKg} kg`
      ),
  },
  {
    id: 'meals',
    header: 'Meals/day',
    cell: (patient) => patient.mealsPerDay ?? <span className="text-slate-400">Not set</span>,
  },
]

function PatientsTable() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [created, setCreated] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [updated, setUpdated] = useState(false)
  const editQuery = useQuery({ queryKey: ['patient', editId], queryFn: () => getPatient(editId!), enabled: !!editId })
  const columns: DataTableColumn<PatientSummary>[] = [
    ...baseColumns.map((column): DataTableColumn<PatientSummary> => ({
      ...column,
      ...(column.id === 'goals'
        ? { visibleFrom: 'md' }
        : column.id === 'activity'
          ? { visibleFrom: 'xl' }
          : column.id === 'weight'
            ? { visibleFrom: 'sm', width: 160 }
            : column.id === 'meals'
              ? { visibleFrom: 'lg', width: 130 }
              : {}),
    })),
    {
      id: 'actions',
      header: 'Actions',
      width: 90,
      cell: (patient) => (
        <RowActions
          label={patient.user.displayName}
          actions={[
            {
              label: 'View profile',
              kind: 'view',
              onClick: () =>
                void navigate({ to: '/nutritionist/patients/$patientId', params: { patientId: patient.id } }),
            },
            {
              label: 'Edit assessment',
              kind: 'edit',
              onClick: () => {
                setUpdated(false)
                setEditId(patient.id)
              },
            },
          ]}
        />
      ),
    },
  ]
  const trimmedSearch = search.trim()
  const query = useQuery({
    queryKey: ['patients', trimmedSearch],
    queryFn: () => getPatients(trimmedSearch || undefined),
  })
  const error = query.error instanceof ApiClientError ? query.error.message : query.isError ? 'Please try again.' : null

  return (
    <section>
      {created && (
        <p role="status" className="mt-5 rounded-xl bg-primary-50 p-3 text-sm text-primary-800">
          Patient created successfully.
        </p>
      )}
      {updated && (
        <p role="status" className="mt-5 text-sm text-primary-800">
          Assessment updated successfully.
        </p>
      )}
      {editId && editQuery.isPending && (
        <p role="status" className="mt-4 text-sm">
          Loading assessment…
        </p>
      )}
      {editId && editQuery.isError && (
        <p role="alert" className="mt-4 text-sm text-rose-700">
          Could not load assessment.{' '}
          <button type="button" onClick={() => void editQuery.refetch()} className="underline">
            Retry
          </button>{' '}
          <button type="button" onClick={() => setEditId(null)} className="underline">
            Dismiss
          </button>
        </p>
      )}
      <div className="mt-6">
        <DataTable
          toolbar={{
            title: 'Patients',
            search: { value: search, onChange: setSearch, placeholder: 'Search name or email' },
            actions: (
              <button
                type="button"
                onClick={() => {
                  setCreated(false)
                  setCreateOpen(true)
                }}
                className={tableActionClass}
              >
                <span aria-hidden="true">＋</span>Add patient
              </button>
            ),
          }}
          columns={columns}
          rows={query.data ?? []}
          getRowId={(patient) => patient.id}
          isLoading={query.isPending}
          error={error}
          emptyTitle={trimmedSearch ? 'No matching patients' : 'No patients yet'}
          emptyDescription={
            trimmedSearch ? 'Try a different name or email address.' : 'Create a patient to begin nutrition planning.'
          }
          onRowClick={(patient) =>
            void navigate({ to: '/nutritionist/patients/$patientId', params: { patientId: patient.id } })
          }
        />
      </div>
      <CreatePatientModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => {
          setSearch('')
          setCreated(true)
        }}
      />
      {editId && editQuery.data && (
        <EditAssessmentModal
          patient={editQuery.data}
          open
          onClose={() => setEditId(null)}
          onSaved={() => setUpdated(true)}
        />
      )}
    </section>
  )
}
