import { useQuery } from '@tanstack/react-query'

import { DataTable, type DataTableColumn } from '../data-table/data-table'
import { getPatientMealPlans, type MealPlanSummary } from '../../features/meal-plans/meal-plans-api'
import { ApiClientError } from '../../lib/api-client'
import { MealPlanStatus } from '../meal-plans/meal-plan-status'

const columns: DataTableColumn<MealPlanSummary>[] = [
  { id: 'status', header: 'Status', cell: (plan) => <MealPlanStatus status={plan.status} /> },
  { id: 'start', header: 'Start date', cell: (plan) => plan.startDate ?? 'Not set' },
  { id: 'end', header: 'Effective until', cell: (plan) => plan.effectiveUntil ?? 'Not set' },
  {
    id: 'days',
    header: 'Duration',
    cell: (plan) => `${plan.numberOfDays} ${plan.numberOfDays === 1 ? 'day' : 'days'}`,
  },
  { id: 'energy', header: 'Daily target', cell: (plan) => `${plan.dailyEnergyKcal} kcal` },
]

export function MealPlanHistory({ patientId }: { patientId: string }) {
  const query = useQuery({ queryKey: ['patient-meal-plans', patientId], queryFn: () => getPatientMealPlans(patientId) })
  const error = query.error instanceof ApiClientError ? query.error.message : query.isError ? 'Please try again.' : null

  return (
    <section className="mt-6" aria-labelledby="meal-plan-history-heading">
      <div className="mb-4">
        <h2 id="meal-plan-history-heading" className="text-lg font-semibold text-slate-950">
          Meal-plan history
        </h2>
        <p className="mt-1 text-sm text-slate-600">Plans created for this patient, including their current status.</p>
      </div>
      <DataTable
        columns={columns}
        rows={query.data ?? []}
        getRowId={(plan) => plan.id}
        isLoading={query.isPending}
        error={error}
        emptyTitle="No meal plans yet"
        emptyDescription="Plans created for this patient will appear here."
        loadingTitle="Loading meal plans…"
        errorTitle="Unable to load meal plans"
      />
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
