import { useEffect, useState } from 'react'
import { ApiClientError } from '../../lib/api-client'

const localDate = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
export function useTodayDate() {
  const [date, setDate] = useState(localDate)
  useEffect(() => {
    const timer = window.setInterval(() => setDate(localDate()), 60000)
    return () => window.clearInterval(timer)
  }, [])
  return date
}

export function DashboardLoading() {
  return (
    <div
      role="status"
      aria-label="Loading dashboard"
      className="grid animate-pulse gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="h-32 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="h-3 w-2/3 rounded bg-slate-100" />
          <div className="mt-5 h-7 w-1/3 rounded bg-slate-100" />
        </div>
      ))}
      <span className="sr-only">Loading dashboard...</span>
    </div>
  )
}

export function DashboardError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">
      <p className="font-semibold">Unable to load the dashboard</p>
      <p className="mt-1">{error instanceof ApiClientError ? error.message : 'Please try again.'}</p>
      <button type="button" onClick={retry} className="mt-3 font-semibold underline">
        Retry
      </button>
    </div>
  )
}

export const dashboardLinkClass =
  'block rounded-2xl outline-none transition hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2'
export const secondaryActionClass =
  'inline-flex items-center justify-center rounded-[10px] border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-primary-600'
