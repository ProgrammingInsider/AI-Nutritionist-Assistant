import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'

import { Modal } from '../../components/ui/modal'
import { ApiClientError } from '../../lib/api-client'
import { ActivityLevelSelect, SexSelect } from './patient-options'
import { createPatient, type CreatePatientInput } from './patients-api'

const fieldClass =
  'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-primary-600 focus:ring-2 focus:ring-primary-100'

export function CreatePatientModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  onCreated: () => void
}) {
  const client = useQueryClient()
  const [error, setError] = useState('')
  const mutation = useMutation({
    mutationFn: createPatient,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['patients'] })
      setError('')
      onClose()
      onCreated()
    },
  })
  function close() {
    if (!mutation.isPending) {
      setError('')
      mutation.reset()
      onClose()
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const data = new FormData(event.currentTarget)
    const value = (name: string) => String(data.get(name) ?? '').trim()
    const displayName = value('displayName')
    if (!displayName) {
      setError('Enter a patient name.')
      return
    }
    const input: CreatePatientInput = {
      displayName,
      email: value('email'),
      password: String(data.get('password') ?? ''),
    }
    for (const key of ['heightCm', 'currentWeightKg', 'weeklyBudget', 'mealsPerDay'] as const)
      if (value(key)) input[key] = Number(value(key))
    for (const key of ['dateOfBirth', 'sex', 'activityLevel', 'healthNotes'] as const)
      if (value(key)) input[key] = value(key)
    for (const key of ['goals', 'allergies', 'prohibitedFoods', 'dietaryRestrictions', 'preferences'] as const)
      if (value(key))
        input[key] = value(key)
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
    mutation.mutate(input)
  }
  const apiError = mutation.error instanceof ApiClientError ? mutation.error : null
  const responseMessage =
    apiError && typeof apiError.body === 'object' && apiError.body !== null && 'message' in apiError.body
      ? apiError.body.message
      : null
  const errorMessage =
    error ||
    (Array.isArray(responseMessage) ? responseMessage.join(' · ') : apiError?.message) ||
    (mutation.isError ? 'Could not create the patient. Please try again.' : '')
  const textField = (
    name: string,
    label: string,
    options: {
      type?: string
      required?: boolean
      min?: string
      max?: string
      step?: string
      minLength?: number
      maxLength?: number
      autoComplete?: string
    } = {},
  ) => (
    <label className="grid gap-1.5 text-sm font-medium text-slate-700">
      {label}
      <input name={name} className={fieldClass} {...options} />
    </label>
  )
  return (
    <Modal open={open} title="Add patient" onClose={close} busy={mutation.isPending}>
      {open && (
        <form onSubmit={submit} className="space-y-6">
          <div>
            <h3 className="font-semibold text-slate-900">Account details</h3>
            <p className="mt-1 text-sm text-slate-500">The patient can use these credentials to sign in.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {textField('displayName', 'Full name', { required: true, maxLength: 120, autoComplete: 'name' })}
              {textField('email', 'Email', { type: 'email', required: true, autoComplete: 'email' })}
              {textField('password', 'Initial password (at least 8 characters)', {
                type: 'password',
                required: true,
                minLength: 8,
                autoComplete: 'new-password',
              })}
            </div>
          </div>
          <div>
            <h3 className="font-semibold text-slate-900">
              Assessment <span className="font-normal text-slate-500">(optional)</span>
            </h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {textField('heightCm', 'Height (cm)', { type: 'number', min: '40', max: '260', step: '0.1' })}
              {textField('currentWeightKg', 'Current weight (kg)', {
                type: 'number',
                min: '20',
                max: '500',
                step: '0.1',
              })}
              {textField('dateOfBirth', 'Date of birth', { type: 'date' })}
              <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                Sex
                <SexSelect className={fieldClass} />
              </label>
              <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                Activity level
                <ActivityLevelSelect className={fieldClass} />
              </label>
              {textField('mealsPerDay', 'Meals per day', { type: 'number', min: '1', max: '12', step: '1' })}
              {textField('weeklyBudget', 'Weekly budget', { type: 'number', min: '0', max: '100000', step: '0.01' })}
            </div>
          </div>
          <div>
            <h3 className="font-semibold text-slate-900">Goals and food context</h3>
            <p className="mt-1 text-sm text-slate-500">Separate multiple items with commas.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {textField('goals', 'Goals')}
              {textField('allergies', 'Allergies')}
              {textField('prohibitedFoods', 'Prohibited foods')}
              {textField('dietaryRestrictions', 'Dietary restrictions')}
              {textField('preferences', 'Food preferences')}
            </div>
            <label className="mt-4 grid gap-1.5 text-sm font-medium text-slate-700">
              Health notes
              <textarea name="healthNotes" maxLength={2000} rows={3} className={fieldClass} />
            </label>
          </div>
          {errorMessage && (
            <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
              {errorMessage}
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
              {mutation.isPending ? 'Creating…' : 'Create patient'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}
