import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'

import { generatePlan, type GeneratePlanInput, type GenerationResult } from '../../features/meal-plans/meal-plans-api'
import { getPatients } from '../../features/patients/patients-api'
import { ApiClientError } from '../../lib/api-client'

export const Route = createFileRoute('/_protected/nutritionist/meal-plans/generate')({ component: GeneratePlanPage })

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-primary-600 focus:ring-4 focus:ring-primary-100'
type Fields = {
  patientId: string
  numberOfDays: string
  startDate: string
  effectiveUntil: string
  dailyEnergyKcal: string
  dailyProteinG: string
  dailyCarbohydratesG: string
  dailyFatG: string
  dailyFibreG: string
  dailyBudget: string
  currency: string
  cuisinePreference: string
  isRecurring: boolean
}
const initial: Fields = {
  patientId: '',
  numberOfDays: '7',
  startDate: '',
  effectiveUntil: '',
  dailyEnergyKcal: '',
  dailyProteinG: '',
  dailyCarbohydratesG: '',
  dailyFatG: '',
  dailyFibreG: '',
  dailyBudget: '',
  currency: '',
  cuisinePreference: '',
  isRecurring: false,
}

function GeneratePlanPage() {
  const navigate = useNavigate()
  const client = useQueryClient()
  const patients = useQuery({ queryKey: ['patients', ''], queryFn: () => getPatients() })
  const [fields, setFields] = useState(initial)
  const [error, setError] = useState('')
  const [escalation, setEscalation] = useState<Extract<GenerationResult, { outcome: 'escalated' }> | null>(null)
  const mutation = useMutation({
    mutationFn: ({ patientId, input }: { patientId: string; input: GeneratePlanInput }) =>
      generatePlan(patientId, input),
    onSuccess: async (result) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['meal-plans'] }),
        client.invalidateQueries({ queryKey: ['patient-meal-plans', fields.patientId] }),
      ])
      if (result.outcome === 'validated')
        await navigate({ to: '/nutritionist/meal-plans/$planId', params: { planId: result.plan.id } })
      else setEscalation(result)
    },
  })
  const change = (name: keyof Fields, value: string | boolean) =>
    setFields((current) => ({ ...current, [name]: value }))
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setEscalation(null)
    if (fields.isRecurring && !fields.effectiveUntil) {
      setError('Choose an end date for a recurring plan.')
      return
    }
    if (fields.dailyBudget && !/^[a-zA-Z]{3}$/.test(fields.currency.trim())) {
      setError('Enter a three-letter currency when using a budget.')
      return
    }
    const input: GeneratePlanInput = {
      numberOfDays: Number(fields.numberOfDays),
      dailyEnergyKcal: Number(fields.dailyEnergyKcal),
      isRecurring: fields.isRecurring,
      ...(fields.startDate ? { startDate: fields.startDate } : {}),
      ...(fields.isRecurring ? { effectiveUntil: fields.effectiveUntil } : {}),
      ...(fields.cuisinePreference.trim() ? { cuisinePreference: fields.cuisinePreference.trim() } : {}),
    }
    for (const key of ['dailyProteinG', 'dailyCarbohydratesG', 'dailyFatG', 'dailyFibreG', 'dailyBudget'] as const)
      if (fields[key] !== '') input[key] = Number(fields[key])
    if (fields.dailyBudget) input.currency = fields.currency.trim().toUpperCase()
    mutation.mutate({ patientId: fields.patientId, input })
  }
  const numeric = (
    key: 'dailyEnergyKcal' | 'dailyProteinG' | 'dailyCarbohydratesG' | 'dailyFatG' | 'dailyFibreG' | 'dailyBudget',
    label: string,
    required = false,
  ) => (
    <label className="grid gap-2 text-sm font-medium text-slate-700" key={key}>
      {label}
      <input
        className={inputClass}
        type="number"
        min={required ? '1' : '0'}
        step="0.01"
        required={required}
        value={fields[key]}
        onChange={(event) => change(key, event.target.value)}
      />
    </label>
  )
  return (
    <section className="max-w-4xl">
      <Link to="/nutritionist/meal-plans" className="text-sm font-semibold text-primary-700">
        Back to meal plans
      </Link>
      <h1 className="mt-5 text-3xl font-bold text-slate-950">Generate meal plan</h1>
      <p className="mt-2 text-slate-600">
        The plan will be optimized and validated, then remain subject to your review.
      </p>
      <form onSubmit={submit} className="mt-6 space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <label className="grid gap-2 text-sm font-medium text-slate-700">
          Patient
          <select
            required
            className={inputClass}
            value={fields.patientId}
            onChange={(event) => change('patientId', event.target.value)}
            disabled={patients.isPending || patients.isError}
          >
            <option value="">{patients.isPending ? 'Loading patients…' : 'Select a patient'}</option>
            {patients.data?.map((patient) => (
              <option key={patient.id} value={patient.id}>
                {patient.user.displayName} ({patient.user.email})
              </option>
            ))}
          </select>
        </label>
        {patients.isError && (
          <p role="alert" className="text-sm text-rose-700">
            Could not load patients.{' '}
            <button type="button" onClick={() => void patients.refetch()} className="underline">
              Try again
            </button>
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-2 text-sm font-medium text-slate-700">
            Number of days
            <input
              className={inputClass}
              type="number"
              min="1"
              max="14"
              step="1"
              required
              value={fields.numberOfDays}
              onChange={(event) => change('numberOfDays', event.target.value)}
            />
          </label>
          <label className="grid gap-2 text-sm font-medium text-slate-700">
            Start date (optional)
            <input
              className={inputClass}
              type="date"
              value={fields.startDate}
              onChange={(event) => change('startDate', event.target.value)}
            />
          </label>
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={fields.isRecurring}
              onChange={(event) => change('isRecurring', event.target.checked)}
            />
            Repeat plan
          </label>
          {fields.isRecurring && (
            <label className="grid gap-2 text-sm font-medium text-slate-700">
              Effective until
              <input
                className={inputClass}
                type="date"
                required
                min={fields.startDate || undefined}
                value={fields.effectiveUntil}
                onChange={(event) => change('effectiveUntil', event.target.value)}
              />
            </label>
          )}
        </div>
        <p className="text-sm text-slate-500">
          If omitted, the start date defaults to today. A non-recurring plan ends after its final day.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {numeric('dailyEnergyKcal', 'Daily energy (kcal)', true)}
          {numeric('dailyProteinG', 'Protein (g)')}
          {numeric('dailyCarbohydratesG', 'Carbohydrates (g)')}
          {numeric('dailyFatG', 'Fat (g)')}
          {numeric('dailyFibreG', 'Fibre minimum (g)')}
          {numeric('dailyBudget', 'Daily budget (optional)')}
          <label className="grid gap-2 text-sm font-medium text-slate-700">
            Currency (e.g. USD)
            <input
              className={inputClass}
              maxLength={3}
              value={fields.currency}
              onChange={(event) => change('currency', event.target.value)}
            />
          </label>
          <label className="grid gap-2 text-sm font-medium text-slate-700">
            Cuisine preference (optional)
            <input
              className={inputClass}
              maxLength={80}
              value={fields.cuisinePreference}
              onChange={(event) => change('cuisinePreference', event.target.value)}
            />
          </label>
        </div>
        {(error || mutation.isError) && (
          <p role="alert" className="text-sm text-rose-700">
            {error ||
              (mutation.error instanceof ApiClientError
                ? mutation.error.message
                : 'Could not generate a plan. Please try again.')}
          </p>
        )}
        {escalation && (
          <div role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-semibold">Generation escalated after {escalation.attemptsUsed} attempts</p>
            <p className="mt-1">{escalation.escalation.reason}</p>
            <ul className="mt-2 list-inside list-disc">
              {escalation.escalation.attempts.map((attempt) => (
                <li key={attempt.attempt}>
                  Attempt {attempt.attempt}: {attempt.reason}
                </li>
              ))}
            </ul>
          </div>
        )}
        <button
          type="submit"
          disabled={mutation.isPending || patients.isError || patients.isPending}
          className="rounded-xl bg-primary-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
        >
          {mutation.isPending ? 'Generating and validating…' : 'Generate plan'}
        </button>
      </form>
    </section>
  )
}
