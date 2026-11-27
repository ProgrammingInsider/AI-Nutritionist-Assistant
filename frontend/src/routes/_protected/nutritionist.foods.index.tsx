import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { DataTable, type DataTableColumn } from '../../components/data-table/data-table'
import { RowActions } from '../../components/data-table/row-actions'
import { getFood } from '../../features/foods/foods-api'
import { tableActionClass } from '../../components/data-table/data-table-toolbar'
import { getFoods, type FoodSummary } from '../../features/foods/foods-api'
import { FoodFormModal } from '../../features/foods/food-form-modal'
import { UsdaImportModal } from '../../features/foods/usda-import-modal'
import { ApiClientError } from '../../lib/api-client'

export const Route = createFileRoute('/_protected/nutritionist/foods/')({ component: FoodList })

const nutrient = (value: number | null, unit: string) => (value === null ? 'Not available' : `${value} ${unit}`)

const baseColumns: DataTableColumn<FoodSummary>[] = [
  {
    id: 'name',
    header: 'Food',
    cell: (food) => (
      <div>
        <p className="font-semibold text-slate-950">{food.name}</p>
        {food.brand && <p className="mt-1 text-xs text-slate-500">{food.brand}</p>}
      </div>
    ),
  },
  { id: 'serving', header: 'Serving size', cell: (food) => `${food.servingSize} ${food.servingUnit}` },
  {
    id: 'basis',
    header: 'Nutrients based on',
    cell: (food) => (food.nutrientBasis === 'per_100g' ? '100 g' : 'Serving size'),
  },
  { id: 'energy', header: 'Calories', cell: (food) => nutrient(food.caloriesKcal, 'kcal') },
  { id: 'protein', header: 'Protein', cell: (food) => nutrient(food.proteinG, 'g') },
  { id: 'carbohydrates', header: 'Carbohydrates', cell: (food) => nutrient(food.carbohydratesG, 'g') },
  { id: 'fat', header: 'Fat', cell: (food) => nutrient(food.fatG, 'g') },
  { id: 'source', header: 'Source', cell: (food) => <span className="capitalize">{food.source}</span> },
]

function FoodList() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const editQuery = useQuery({ queryKey: ['food', editId], queryFn: () => getFood(editId!), enabled: !!editId })
  const columns: DataTableColumn<FoodSummary>[] = [
    ...baseColumns.map((column): DataTableColumn<FoodSummary> => ({
      ...column,
      ...(column.id === 'energy'
        ? { visibleFrom: 'sm', width: '11%' }
        : column.id === 'serving'
          ? { visibleFrom: 'md', width: '12%' }
          : column.id === 'basis'
            ? { visibleFrom: 'lg', width: '14%' }
            : ['protein', 'carbohydrates', 'fat'].includes(column.id)
              ? { visibleFrom: 'xl', width: '10%' }
              : column.id === 'source'
                ? { visibleFrom: 'lg', width: '10%' }
                : {}),
    })),
    {
      id: 'actions',
      header: 'Actions',
      width: 90,
      cell: (food) => (
        <RowActions
          label={food.name}
          actions={[
            {
              label: 'View details',
              kind: 'view',
              onClick: () => void navigate({ to: '/nutritionist/foods/$foodId', params: { foodId: food.id } }),
            },
            { label: 'Edit food', kind: 'edit', onClick: () => setEditId(food.id) },
          ]}
        />
      ),
    },
  ]
  const [submittedSearch, setSubmittedSearch] = useState('')
  useEffect(() => {
    const timeout = window.setTimeout(() => setSubmittedSearch(search.trim()), 300)
    return () => window.clearTimeout(timeout)
  }, [search])

  const query = useQuery({
    queryKey: ['foods', submittedSearch],
    queryFn: () => getFoods(submittedSearch || undefined),
  })
  const error = query.error instanceof ApiClientError ? query.error.message : query.isError ? 'Please try again.' : null

  return (
    <section>
      <p className="mt-6 text-sm text-slate-500">Nutrient values use the basis shown for each food.</p>
      <div className="mt-3">
        <DataTable
          toolbar={{
            title: 'Foods',
            search: { value: search, onChange: setSearch, placeholder: 'Search name or brand' },
            actions: (
              <>
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="inline-flex h-10 items-center rounded-[10px] border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Import from USDA
                </button>
                <button type="button" onClick={() => setAddOpen(true)} className={tableActionClass}>
                  <span aria-hidden="true">＋</span>Add food
                </button>
              </>
            ),
          }}
          columns={columns}
          rows={query.data ?? []}
          getRowId={(food) => food.id}
          isLoading={query.isPending}
          error={error}
          loadingTitle="Loading foods…"
          errorTitle="Unable to load foods"
          emptyTitle={submittedSearch ? 'No matching foods' : 'No foods yet'}
          emptyDescription={submittedSearch ? 'Try a different search.' : 'Food records will appear here when added.'}
          onRowClick={(food) => void navigate({ to: '/nutritionist/foods/$foodId', params: { foodId: food.id } })}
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
      <FoodFormModal open={addOpen} onClose={() => setAddOpen(false)} />
      <UsdaImportModal open={importOpen} onClose={() => setImportOpen(false)} />
      {editId && editQuery.isPending && (
        <p role="status" className="mt-3 text-sm">
          Loading food…
        </p>
      )}
      {editId && editQuery.isError && (
        <p role="alert" className="mt-3 text-sm text-rose-700">
          Could not load food.{' '}
          <button type="button" onClick={() => void editQuery.refetch()} className="underline">
            Retry
          </button>{' '}
          <button type="button" onClick={() => setEditId(null)} className="underline">
            Dismiss
          </button>
        </p>
      )}
      {editId && editQuery.data && <FoodFormModal open onClose={() => setEditId(null)} food={editQuery.data} />}
    </section>
  )
}
