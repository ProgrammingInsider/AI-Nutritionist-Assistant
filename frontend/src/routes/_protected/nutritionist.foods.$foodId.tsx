import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'

import { TagList } from '../../components/patient-profile/profile-section'
import { getFood, type FoodDetail } from '../../features/foods/foods-api'
import { FoodFormModal } from '../../features/foods/food-form-modal'
import { ApiClientError } from '../../lib/api-client'

export const Route = createFileRoute('/_protected/nutritionist/foods/$foodId')({ component: FoodDetailPage })

const showNutrient = (value: number | null, unit: string) => (value === null ? 'Not available' : `${value} ${unit}`)

function FoodDetailPage() {
  const { foodId } = Route.useParams()
  const query = useQuery({
    queryKey: ['food', foodId],
    queryFn: () => getFood(foodId),
    retry: (count, error) => !(error instanceof ApiClientError && error.status === 404) && count < 2,
  })

  return (
    <section className="mx-auto w-full max-w-[1200px] pb-10 text-[#021631]">
      <Link to="/nutritionist/foods" className="text-sm font-semibold text-primary-700 hover:text-primary-900">
        Back to food library
      </Link>
      {query.isPending ? (
        <p className="mt-8 text-slate-600" role="status">
          Loading food details…
        </p>
      ) : query.isError ? (
        <div className="mt-8 rounded-2xl border border-rose-200 bg-white p-6" role="alert">
          <h1 className="font-semibold text-slate-950">
            {query.error instanceof ApiClientError && query.error.status === 404
              ? 'Food not found'
              : 'Unable to load food details'}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {query.error instanceof ApiClientError ? query.error.message : 'Please try again.'}
          </p>
          {!(query.error instanceof ApiClientError && query.error.status === 404) && (
            <button
              type="button"
              onClick={() => void query.refetch()}
              className="mt-4 text-sm font-semibold text-primary-700"
            >
              Try again
            </button>
          )}
        </div>
      ) : (
        <FoodDetails food={query.data} />
      )}
    </section>
  )
}

function FoodDetails({ food }: { food: FoodDetail }) {
  const [editOpen, setEditOpen] = useState(false)
  const basis =
    food.nutrientBasis === 'per_100g' ? 'per 100 g' : `per serving (${food.servingSize} ${food.servingUnit})`
  const price =
    food.estimatedPrice === null
      ? 'Not available'
      : `${food.estimatedPrice}${food.currency ? ` ${food.currency}` : ' (currency not recorded)'}`
  return (
    <>
      <header className="mt-5 flex flex-wrap items-start justify-between gap-5 rounded-lg bg-white p-6 sm:p-8">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3">
            <p className="text-xs font-medium text-[#021631]/50">Food record</p>
            <span className="rounded-full bg-primary-50 px-2.5 py-1 text-xs font-medium capitalize text-primary-800">
              {food.source}
            </span>
          </div>
          <h1 className="mt-2 break-words text-2xl font-semibold tracking-tight">{food.name}</h1>
          {food.brand && <p className="mt-2 text-sm text-[#021631]/60">{food.brand}</p>}
        </div>
        <button
          type="button"
          onClick={() => setEditOpen(true)}
          className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-primary-700 px-4 text-sm font-semibold text-white hover:bg-primary-800"
        >
          <svg
            className="size-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15Z" />
          </svg>
          Edit food
        </button>
      </header>
      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <section className="rounded-lg bg-white p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold tracking-tight">Nutrition</h2>
              <span className="rounded-lg bg-primary-50 px-3 py-1.5 text-xs font-medium text-primary-800">{basis}</span>
            </div>
            <div className="mt-6 border-b border-slate-100 pb-6">
              <p className="text-sm text-[#021631]/60">Calories</p>
              <p className="mt-1 text-3xl font-semibold tracking-tight">{showNutrient(food.caloriesKcal, 'kcal')}</p>
            </div>
            <dl className="mt-6 grid grid-cols-2 gap-6">
              {(
                [
                  ['Protein', food.proteinG],
                  ['Carbohydrates', food.carbohydratesG],
                  ['Fat', food.fatG],
                  ['Fibre', food.fibreG],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm text-[#021631]/60">{label}</dt>
                  <dd className="mt-1 text-lg font-medium">{showNutrient(value, 'g')}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="rounded-lg bg-white p-6 sm:p-8">
            <h2 className="text-xl font-semibold tracking-tight">Description and dietary tags</h2>
            <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-7 text-[#021631]/70">
              {food.description || 'No description recorded.'}
            </p>
            <div className="mt-5">
              <TagList items={food.dietaryTags} emptyLabel="No dietary tags recorded" />
            </div>
          </section>
        </div>
        <aside className="min-w-0 rounded-lg bg-white p-6 sm:p-8">
          <h2 className="text-xl font-semibold tracking-tight">Record information</h2>
          <dl className="mt-6 space-y-5">
            {[
              ['Serving size', `${food.servingSize} ${food.servingUnit}`],
              ['Nutrient basis', basis],
              ['Estimated price', price],
              ['Data quality', food.dataQuality],
              ['Source', food.source],
              ['Source ID', food.sourceId ?? 'Not recorded'],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-[#021631]/60">{label}</dt>
                <dd className="mt-1 break-words text-sm font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        </aside>
      </div>
      <FoodFormModal open={editOpen} onClose={() => setEditOpen(false)} food={food} />
    </>
  )
}
