import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'

import { Modal } from '../../components/ui/modal'
import { ApiClientError } from '../../lib/api-client'
import { getUsdaDraft, importUsda, searchUsda, type UsdaDraft, type UsdaSearchResult } from './foods-api'

const inputClass =
  'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-primary-600 focus:ring-2 focus:ring-primary-100'
const message = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'Something went wrong. Please try again.'

export function UsdaImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const client = useQueryClient()
  const [term, setTerm] = useState('')
  const [results, setResults] = useState<UsdaSearchResult[] | null>(null)
  const [draft, setDraft] = useState<UsdaDraft | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [tags, setTags] = useState('')
  const [price, setPrice] = useState('')
  const [currency, setCurrency] = useState('')
  const [validation, setValidation] = useState('')
  useEffect(() => {
    if (open) {
      setTerm('')
      setResults(null)
      setDraft(null)
      setSelectedId(null)
      setTags('')
      setPrice('')
      setCurrency('')
      setValidation('')
    }
  }, [open])
  const search = useMutation({
    mutationFn: searchUsda,
    onSuccess: (data) => {
      setResults(data)
      setDraft(null)
      setSelectedId(null)
    },
  })
  const load = useMutation({
    mutationFn: getUsdaDraft,
    onSuccess: (data, id) => {
      setDraft(data)
      setSelectedId(id)
    },
  })
  const save = useMutation({
    mutationFn: () =>
      importUsda(selectedId!, {
        dietaryTags: tags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
        ...(price.trim() ? { estimatedPrice: Number(price) } : {}),
        ...(currency.trim() ? { currency: currency.trim().toUpperCase() } : {}),
      }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['foods'] })
      onClose()
    },
  })
  const busy = search.isPending || load.isPending || save.isPending
  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (term.trim().length >= 2) search.mutate(term.trim())
  }
  function submitImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setValidation('')
    if (currency.trim() && !/^[a-zA-Z]{3}$/.test(currency.trim())) {
      setValidation('Currency must be a three-letter code.')
      return
    }
    save.mutate()
  }
  const error =
    validation ||
    (save.isError
      ? message(save.error)
      : load.isError
        ? message(load.error)
        : search.isError
          ? message(search.error)
          : '')
  return (
    <Modal open={open} onClose={onClose} busy={busy} title="Import from USDA">
      <form onSubmit={submitSearch} className="flex gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Search USDA foods</span>
          <input
            className={inputClass}
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Search USDA foods"
            minLength={2}
            required
          />
        </label>
        <button
          disabled={busy}
          className="rounded-lg bg-primary-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {search.isPending ? 'Searching…' : 'Search'}
        </button>
      </form>
      {results && !draft && (
        <div className="mt-4 max-h-56 overflow-y-auto rounded-lg border border-slate-200">
          {results.length ? (
            results.map((item) => (
              <button
                key={item.fdcId}
                type="button"
                disabled={busy}
                onClick={() => load.mutate(item.fdcId)}
                className="block w-full border-b border-slate-100 px-4 py-3 text-left text-sm hover:bg-slate-50"
              >
                <span className="font-medium text-slate-900">{item.description}</span>
                <span className="mt-1 block text-xs text-slate-500">
                  {item.brand ?? item.dataType ?? 'USDA'} · FDC {item.fdcId}
                </span>
              </button>
            ))
          ) : (
            <p className="p-4 text-sm text-slate-500">No foods found. Try another search.</p>
          )}
        </div>
      )}
      {load.isPending && <p className="mt-4 text-sm text-slate-500">Loading food details…</p>}
      {draft && (
        <form onSubmit={submitImport} className="mt-5 space-y-4">
          <div className="rounded-xl bg-slate-50 p-4">
            <h3 className="font-semibold text-slate-950">{draft.name}</h3>
            <p className="mt-1 text-sm text-slate-600">
              {draft.brand ?? 'USDA'} · Serving: {draft.servingSize} {draft.servingUnit}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Nutrients {draft.nutrientBasis === 'per_100g' ? 'per 100 g' : 'per serving'} · Data quality:{' '}
              {draft.dataQuality}
            </p>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
              {(
                [
                  ['Calories', draft.caloriesKcal, 'kcal'],
                  ['Protein', draft.proteinG, 'g'],
                  ['Carbohydrates', draft.carbohydratesG, 'g'],
                  ['Fat', draft.fatG, 'g'],
                  ['Fibre', draft.fibreG, 'g'],
                ] as const
              ).map(([label, value, unit]) => (
                <div key={label}>
                  <dt className="text-slate-500">{label}</dt>
                  <dd className="font-medium">{value === null ? 'Not available' : `${value} ${unit}`}</dd>
                </div>
              ))}
            </dl>
          </div>
          <label className="block text-sm font-medium text-slate-700">
            Dietary tags (comma-separated)
            <input className={`${inputClass} mt-1`} value={tags} onChange={(event) => setTags(event.target.value)} />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700">
              Estimated price per 100 g
              <input
                className={`${inputClass} mt-1`}
                type="number"
                min="0"
                step="0.01"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Currency (e.g. USD)
              <input
                className={`${inputClass} mt-1`}
                value={currency}
                onChange={(event) => setCurrency(event.target.value)}
              />
            </label>
          </div>
          <div className="flex justify-between gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => {
                setDraft(null)
                setSelectedId(null)
              }}
              disabled={busy}
              className="text-sm font-medium text-slate-600"
            >
              Back to results
            </button>
            <button
              disabled={busy}
              className="rounded-lg bg-primary-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {save.isPending ? 'Importing…' : 'Import food'}
            </button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="mt-4 text-sm text-rose-700">
          {error}
        </p>
      )}
    </Modal>
  )
}
