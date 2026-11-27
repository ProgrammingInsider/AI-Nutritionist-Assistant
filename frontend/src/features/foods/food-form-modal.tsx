import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'

import { Modal } from '../../components/ui/modal'
import { ApiClientError } from '../../lib/api-client'
import { createFood, updateFood, type FoodDetail, type FoodInput } from './foods-api'

const inputClass =
  'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-primary-600 focus:ring-2 focus:ring-primary-100'
type FormValues = Record<
  | 'name'
  | 'description'
  | 'brand'
  | 'servingSize'
  | 'servingUnit'
  | 'caloriesKcal'
  | 'proteinG'
  | 'carbohydratesG'
  | 'fatG'
  | 'fibreG'
  | 'dietaryTags'
  | 'estimatedPrice'
  | 'currency',
  string
> & { nutrientBasis: 'per_serving' | 'per_100g' }
const blank: FormValues = {
  name: '',
  description: '',
  brand: '',
  servingSize: '100',
  servingUnit: 'g',
  nutrientBasis: 'per_100g',
  caloriesKcal: '',
  proteinG: '',
  carbohydratesG: '',
  fatG: '',
  fibreG: '',
  dietaryTags: '',
  estimatedPrice: '',
  currency: '',
}

export function FoodFormModal({ open, onClose, food }: { open: boolean; onClose: () => void; food?: FoodDetail }) {
  const client = useQueryClient()
  const [values, setValues] = useState<FormValues>(blank)
  const [validation, setValidation] = useState('')
  useEffect(() => {
    if (!open) return
    setValidation('')
    setValues(
      food
        ? {
            name: food.name,
            description: food.description ?? '',
            brand: food.brand ?? '',
            servingSize: String(food.servingSize),
            servingUnit: food.servingUnit,
            nutrientBasis: food.nutrientBasis,
            caloriesKcal: food.caloriesKcal?.toString() ?? '',
            proteinG: food.proteinG?.toString() ?? '',
            carbohydratesG: food.carbohydratesG?.toString() ?? '',
            fatG: food.fatG?.toString() ?? '',
            fibreG: food.fibreG?.toString() ?? '',
            dietaryTags: food.dietaryTags.join(', '),
            estimatedPrice: food.estimatedPrice?.toString() ?? '',
            currency: food.currency ?? '',
          }
        : blank,
    )
  }, [open, food])
  const mutation = useMutation({
    mutationFn: (input: FoodInput) => (food ? updateFood(food.id, input) : createFood(input)),
    onSuccess: async (saved) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['foods'] }),
        client.invalidateQueries({ queryKey: ['food', saved.id] }),
      ])
      onClose()
    },
  })
  const change = (field: keyof FormValues, value: string) => setValues((current) => ({ ...current, [field]: value }))

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setValidation('')
    if (!values.name.trim() || !values.servingUnit.trim()) {
      setValidation('Name and serving unit are required.')
      return
    }
    if (values.currency.trim() && !/^[a-zA-Z]{3}$/.test(values.currency.trim())) {
      setValidation('Currency must be a three-letter code.')
      return
    }
    const optionalNumber = (value: string) => (value.trim() === '' ? null : Number(value))
    const input: FoodInput = {
      name: values.name.trim(),
      description: values.description.trim() || null,
      brand: values.brand.trim() || null,
      servingSize: Number(values.servingSize),
      servingUnit: values.servingUnit.trim(),
      nutrientBasis: values.nutrientBasis,
      caloriesKcal: optionalNumber(values.caloriesKcal),
      proteinG: optionalNumber(values.proteinG),
      carbohydratesG: optionalNumber(values.carbohydratesG),
      fatG: optionalNumber(values.fatG),
      fibreG: optionalNumber(values.fibreG),
      dietaryTags: values.dietaryTags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
      estimatedPrice: optionalNumber(values.estimatedPrice),
      currency: values.currency.trim().toUpperCase() || null,
    }
    mutation.mutate(input)
  }

  const field = (key: keyof FormValues, label: string, type = 'text', required = false) => (
    <label className="grid gap-1.5 text-sm font-medium text-slate-700" key={key}>
      {label}
      <input
        className={inputClass}
        type={type}
        value={values[key]}
        onChange={(event) => change(key, event.target.value)}
        required={required}
        min={type === 'number' ? (key === 'servingSize' ? '0.01' : '0') : undefined}
        step={type === 'number' ? '0.01' : undefined}
      />
    </label>
  )
  const error =
    validation ||
    (mutation.error instanceof ApiClientError
      ? mutation.error.message
      : mutation.isError
        ? 'Could not save the food. Please try again.'
        : '')
  return (
    <Modal open={open} onClose={onClose} busy={mutation.isPending} title={food ? 'Edit food' : 'Add food'}>
      {food?.source === 'usda' && (
        <p className="mb-4 rounded-lg bg-blue-50 p-3 text-sm text-blue-800">
          Changes affect the saved copy, not the USDA record.
        </p>
      )}
      <form onSubmit={submit} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          {field('name', 'Food name', 'text', true)}
          {field('brand', 'Brand')}
          {field('servingSize', 'Serving size', 'number', true)}
          {field('servingUnit', 'Serving unit', 'text', true)}
          <label className="grid gap-1.5 text-sm font-medium text-slate-700">
            Nutrient basis
            <select
              className={inputClass}
              value={values.nutrientBasis}
              onChange={(event) => change('nutrientBasis', event.target.value)}
            >
              <option value="per_100g">Per 100 g</option>
              <option value="per_serving">Per serving</option>
            </select>
          </label>
          {field('caloriesKcal', 'Calories (kcal)', 'number')}
          {field('proteinG', 'Protein (g)', 'number')}
          {field('carbohydratesG', 'Carbohydrates (g)', 'number')}
          {field('fatG', 'Fat (g)', 'number')}
          {field('fibreG', 'Fibre (g)', 'number')}
          {field(
            'estimatedPrice',
            values.nutrientBasis === 'per_100g'
              ? 'Estimated price per 100 g'
              : `Estimated price per serving${values.servingSize ? ` (${values.servingSize} ${values.servingUnit})` : ''}`,
            'number',
          )}
          {field('currency', 'Currency (e.g. USD)')}
        </div>
        {field('dietaryTags', 'Dietary tags (comma-separated)')}
        {field('description', 'Description')}
        <p className="text-xs text-slate-500">
          Leave unknown nutrients blank. Nutrient values must match the selected basis.
        </p>
        {error && (
          <p role="alert" className="text-sm text-rose-700">
            {error}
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
            className="rounded-lg bg-primary-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {mutation.isPending ? 'Saving…' : 'Save food'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
