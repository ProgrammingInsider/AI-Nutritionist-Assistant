import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent } from 'react'

import { Modal } from '../../components/ui/modal'
import { ApiClientError } from '../../lib/api-client'
import { ActivityLevelSelect, SexSelect } from './patient-options'
import { updatePatientAssessment, type PatientAssessmentInput, type PatientDetail } from './patients-api'

const fieldClass =
  'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-primary-600 focus:ring-2 focus:ring-primary-100'

export function EditAssessmentModal({
  patient,
  open,
  onClose,
  onSaved,
  submitAssessment,
  title = 'Edit patient assessment',
  description,
  submitLabel = 'Save assessment',
}: {
  patient: PatientDetail
  open: boolean
  onClose: () => void
  onSaved: () => void | Promise<void>
  submitAssessment?: (input: PatientAssessmentInput) => Promise<unknown>
  title?: string
  description?: string
  submitLabel?: string
}) {
  const client = useQueryClient()
  const mutation = useMutation({
    mutationFn: (input: PatientAssessmentInput) =>
      submitAssessment ? submitAssessment(input) : updatePatientAssessment(patient.id, input),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['patient', patient.id] }),
        client.invalidateQueries({ queryKey: ['patients'] }),
      ])
      await onSaved()
      onClose()
    },
  })
  function close() {
    if (!mutation.isPending) {
      mutation.reset()
      onClose()
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const value = (key: string) => String(data.get(key) ?? '').trim()
    const number = (key: string) => (value(key) === '' ? null : Number(value(key)))
    const list = (key: string) =>
      value(key)
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    mutation.mutate({
      heightCm: number('heightCm'),
      currentWeightKg: number('currentWeightKg'),
      dateOfBirth: value('dateOfBirth') || null,
      sex: value('sex') || null,
      activityLevel: value('activityLevel') || null,
      healthNotes: value('healthNotes') || null,
      weeklyBudget: number('weeklyBudget'),
      mealsPerDay: number('mealsPerDay'),
      goals: list('goals'),
      allergies: list('allergies'),
      prohibitedFoods: list('prohibitedFoods'),
      dietaryRestrictions: list('dietaryRestrictions'),
      preferences: list('preferences'),
    })
  }
  const apiError = mutation.error instanceof ApiClientError ? mutation.error : null
  const bodyMessage =
    apiError && typeof apiError.body === 'object' && apiError.body !== null && 'message' in apiError.body
      ? apiError.body.message
      : null
  const error = Array.isArray(bodyMessage)
    ? bodyMessage.join(' · ')
    : mutation.error instanceof Error
      ? mutation.error.message
      : mutation.isError
        ? 'Could not submit the assessment.'
        : ''
  const field = (
    name: string,
    label: string,
    defaultValue: string | number | null,
    options: { type?: string; min?: string; max?: string; step?: string; maxLength?: number } = {},
  ) => (
    <label className="grid gap-1.5 text-sm font-medium text-slate-700">
      {label}
      <input name={name} defaultValue={defaultValue ?? ''} className={fieldClass} {...options} />
    </label>
  )
  return (
    <Modal open={open} title={title} onClose={close} busy={mutation.isPending}>
      {open && (
        <form onSubmit={submit} className="space-y-6">
          <p className="text-sm text-slate-500">
            {description ??
              `Update assessment information for ${patient.user.displayName}. Clear a field to remove its saved value.`}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {field('heightCm', 'Height (cm)', patient.heightCm, { type: 'number', min: '40', max: '260', step: '0.1' })}
            {field('currentWeightKg', 'Current weight (kg)', patient.currentWeightKg, {
              type: 'number',
              min: '20',
              max: '500',
              step: '0.1',
            })}
            {field('dateOfBirth', 'Date of birth', patient.dateOfBirth, { type: 'date' })}
            <label className="grid gap-1.5 text-sm font-medium text-slate-700">
              Sex
              <SexSelect className={fieldClass} defaultValue={patient.sex} />
            </label>
            <label className="grid gap-1.5 text-sm font-medium text-slate-700">
              Activity level
              <ActivityLevelSelect className={fieldClass} defaultValue={patient.activityLevel} />
            </label>
            {field('mealsPerDay', 'Meals per day', patient.mealsPerDay, {
              type: 'number',
              min: '1',
              max: '12',
              step: '1',
            })}
            {field('weeklyBudget', 'Weekly budget', patient.weeklyBudget, {
              type: 'number',
              min: '0',
              max: '100000',
              step: '0.01',
            })}
          </div>
          <div>
            <h3 className="font-semibold text-slate-900">Goals and food context</h3>
            <p className="mt-1 text-sm text-slate-500">Separate multiple items with commas.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {field('goals', 'Goals', patient.goals.join(', '))}
              {field('allergies', 'Allergies', patient.allergies.join(', '))}
              {field('prohibitedFoods', 'Prohibited foods', patient.prohibitedFoods.join(', '))}
              {field('dietaryRestrictions', 'Dietary restrictions', patient.dietaryRestrictions.join(', '))}
              {field('preferences', 'Food preferences', patient.preferences.join(', '))}
            </div>
            <label className="mt-4 grid gap-1.5 text-sm font-medium text-slate-700">
              Health notes
              <textarea
                name="healthNotes"
                defaultValue={patient.healthNotes ?? ''}
                maxLength={2000}
                rows={3}
                className={fieldClass}
              />
            </label>
          </div>
          {error && (
            <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={close}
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
              {mutation.isPending ? 'Saving…' : submitLabel}
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}
