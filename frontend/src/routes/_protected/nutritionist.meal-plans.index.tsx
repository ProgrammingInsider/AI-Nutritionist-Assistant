import { Link, Navigate, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { useAuthStore } from '../../auth/auth-store'
import { DataTable, type DataTableColumn } from '../../components/data-table/data-table'
import { RowActions } from '../../components/data-table/row-actions'
import { tableActionClass } from '../../components/data-table/data-table-toolbar'
import { MealPlanStatus } from '../../components/meal-plans/meal-plan-status'
import { getMealPlans, type NutritionistMealPlanSummary } from '../../features/meal-plans/meal-plans-api'
import { ApiClientError } from '../../lib/api-client'

const statuses = [
  'draft',
  'pending_validation',
  'validated',
  'approved',
  'active',
  'expired',
  'deactivated',
  'superseded',
  'rejected',
]
export const Route = createFileRoute('/_protected/nutritionist/meal-plans/')({
  component: MealPlansPage,
  validateSearch: (search: Record<string, unknown>): { status?: string } => ({
    status: typeof search.status === 'string' && statuses.includes(search.status) ? search.status : undefined,
  }),
})

function MealPlansPage() {
  const user = useAuthStore((state) => state.user)
  if (user?.role !== 'nutritionist') return <Navigate to="/patient" />
  return <MealPlanList />
}

const baseColumns: DataTableColumn<NutritionistMealPlanSummary>[] = [
  {
    id: 'patient',
    header: 'Patient',
    cell: (plan) => <span className="font-semibold text-slate-950">{plan.patient.displayName}</span>,
  },
  { id: 'status', header: 'Status', cell: (plan) => <MealPlanStatus status={plan.status} /> },
  { id: 'start', header: 'Start date', cell: (plan) => plan.startDate ?? 'Not set' },
  { id: 'end', header: 'Effective until', cell: (plan) => plan.effectiveUntil ?? 'Not set' },
  {
    id: 'days',
    header: 'Plan length',
    cell: (plan) => `${plan.numberOfDays} ${plan.numberOfDays === 1 ? 'day' : 'days'}`,
  },
  { id: 'recurring', header: 'Repeats', cell: (plan) => (plan.isRecurring ? 'Yes' : 'No') },
  { id: 'energy', header: 'Daily target', cell: (plan) => `${plan.dailyEnergyKcal} kcal` },
]

function MealPlanList() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const { status = 'all' } = Route.useSearch()
  const setStatus = (status: string) => {
    void navigate({ to: '/nutritionist/meal-plans', search: { status: status === 'all' ? undefined : status } })
  }
  const columns: DataTableColumn<NutritionistMealPlanSummary>[] = [
    ...baseColumns.map((column): DataTableColumn<NutritionistMealPlanSummary> => ({
      ...column,
      ...(column.id === 'status'
        ? { width: '17%' }
        : column.id === 'start'
          ? { visibleFrom: 'md', width: '14%' }
          : column.id === 'end'
            ? { visibleFrom: 'lg', width: '15%' }
            : column.id === 'days'
              ? { visibleFrom: 'xl', width: '11%' }
              : column.id === 'recurring'
                ? { visibleFrom: 'xl', width: '9%' }
                : column.id === 'energy'
                  ? { visibleFrom: 'sm', width: '14%' }
                  : {}),
    })),
    {
      id: 'actions',
      header: 'Actions',
      width: 90,
      cell: (plan) => (
        <RowActions
          label={`plan for ${plan.patient.displayName}`}
          actions={[
            {
              label: 'View plan',
              kind: 'view',
              onClick: () => void navigate({ to: '/nutritionist/meal-plans/$planId', params: { planId: plan.id } }),
            },
          ]}
        />
      ),
    },
  ]
  const query = useQuery({ queryKey: ['meal-plans'], queryFn: getMealPlans })
  const term = search.trim().toLowerCase()
  const rows = (query.data ?? []).filter(
    (plan) => plan.patient.displayName.toLowerCase().includes(term) && (status === 'all' || plan.status === status),
  )
  const error = query.error instanceof ApiClientError ? query.error.message : query.isError ? 'Please try again.' : null
  const filtering = Boolean(term) || status !== 'all'

  return (
    <section>
      <div className="mt-6">
        <DataTable
          toolbar={{
            title: 'Meal plans',
            search: { value: search, onChange: setSearch, placeholder: 'Search patient name' },
            filters: (
              <select
                aria-label="Filter by status"
                value={status}
                onChange={(event) => setStatus(event.target.value)}
                className="h-10 rounded-[10px] border border-slate-300 bg-slate-50/50 px-3 text-sm text-slate-700 outline-none focus:border-primary-600"
              >
                <option value="all">All statuses</option>
                {statuses.map((value) => (
                  <option key={value} value={value}>
                    {value.replace(/_/g, ' ').replace(/^./, (letter) => letter.toUpperCase())}
                  </option>
                ))}
              </select>
            ),
            actions: (
              <Link to="/nutritionist/meal-plans/generate" className={tableActionClass}>
                <span aria-hidden="true">＋</span>Generate meal plan
              </Link>
            ),
          }}
          columns={columns}
          rows={rows}
          getRowId={(plan) => plan.id}
          isLoading={query.isPending}
          error={error}
          loadingTitle="Loading meal plans…"
          errorTitle="Unable to load meal plans"
          emptyTitle={filtering ? 'No matching meal plans' : 'No meal plans yet'}
          emptyDescription={
            filtering ? 'Try a different patient name or status.' : 'Plans created for your patients will appear here.'
          }
          onRowClick={(plan) => void navigate({ to: '/nutritionist/meal-plans/$planId', params: { planId: plan.id } })}
        />
      </div>
      {query.isError && (
        <button
          type="button"
          onClick={() => void query.refetch()}
          className="mt-3 text-sm font-semibold text-primary-700 hover:text-primary-900"
        >
          Try again
        </button>
      )}
    </section>
  )
}
