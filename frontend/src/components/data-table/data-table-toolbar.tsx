import type { ReactNode } from 'react'

export type TableToolbar = {
  title: string
  search?: { value: string; onChange: (value: string) => void; placeholder: string }
  filters?: ReactNode
  actions?: ReactNode
}

export const tableActionClass =
  'inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#0f766e] px-5 text-sm font-semibold text-white shadow-md transition-colors hover:bg-[#0f766e]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f766e]/30'

export function DataTableToolbar({ title, search, filters, actions }: TableToolbar) {
  return (
    <div className="flex flex-wrap items-center gap-3 p-5">
      <h2 className="w-full text-lg font-semibold text-[#021631] sm:w-auto">{title}</h2>
      {search && (
        <div className="relative w-full sm:w-64">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#021631]/60"
            aria-hidden="true"
          >
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="m16 16 4 4" />
          </svg>
          <input
            type="search"
            aria-label={search.placeholder}
            placeholder={search.placeholder}
            value={search.value}
            onChange={(event) => search.onChange(event.target.value)}
            className="h-10 w-full rounded-lg border border-[#021631]/21 bg-white py-2 pl-9 pr-3 text-sm text-[#021631] placeholder:text-[#021631]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f766e]/30"
          />
        </div>
      )}
      {filters}
      {actions && <div className="flex w-full flex-wrap items-center gap-3 sm:ml-auto sm:w-auto">{actions}</div>}
    </div>
  )
}
