import type { ReactNode } from 'react'
import { DataTableToolbar, type TableToolbar } from './data-table-toolbar'

export type DataTableColumn<Row> = {
  id: string
  header: string
  cell: (row: Row) => ReactNode
  className?: string
  width?: number | string
  visibleFrom?: 'sm' | 'md' | 'lg' | 'xl'
}

const visibility = {
  sm: 'hidden sm:table-cell',
  md: 'hidden md:table-cell',
  lg: 'hidden lg:table-cell',
  xl: 'hidden xl:table-cell',
}

type DataTableProps<Row> = {
  columns: DataTableColumn<Row>[]
  rows: Row[]
  getRowId: (row: Row) => string
  isLoading?: boolean
  error?: string | null
  emptyTitle: string
  emptyDescription: string
  loadingTitle?: string
  errorTitle?: string
  onRowClick?: (row: Row) => void
  toolbar?: TableToolbar
}

export function DataTable<Row>({
  columns,
  rows,
  getRowId,
  isLoading = false,
  error = null,
  emptyTitle,
  emptyDescription,
  loadingTitle = 'Loading patients…',
  errorTitle = 'Unable to load patients',
  onRowClick,
  toolbar,
}: DataTableProps<Row>) {
  return (
    <div className="overflow-hidden rounded-xl border border-[#e1e7ef] bg-white text-[#021631] shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
      {toolbar && <DataTableToolbar {...toolbar} />}
      <div className="overflow-x-auto">
        <table className="w-full table-fixed caption-bottom text-sm">
          <thead className="bg-[#f0fdfa]">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.id}
                  scope="col"
                  style={column.width ? { width: column.width } : undefined}
                  className={`h-11 overflow-hidden text-ellipsis whitespace-nowrap px-3 sm:px-5 text-left align-middle text-sm font-medium text-[#021631]/80 ${column.visibleFrom ? visibility[column.visibleFrom] : ''} ${column.className ?? ''}`}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {isLoading && <TableMessage colSpan={columns.length} title={loadingTitle} />}
            {!isLoading && error && (
              <TableMessage colSpan={columns.length} title={errorTitle} description={error} isError />
            )}
            {!isLoading && !error && rows.length === 0 && (
              <TableMessage colSpan={columns.length} title={emptyTitle} description={emptyDescription} />
            )}
            {!isLoading &&
              !error &&
              rows.map((row) => (
                <tr
                  key={getRowId(row)}
                  className={`border-b border-[#0f766e]/19 transition-colors last:border-0 hover:bg-[#0f766e]/5 ${onRowClick ? 'cursor-pointer focus-within:bg-[#0f766e]/5' : ''}`}
                  onClick={(event) => {
                    if ((event.target as HTMLElement).closest('a, button, input, select, textarea, [data-row-action]'))
                      return
                    onRowClick?.(row)
                  }}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return
                    if (onRowClick && (event.key === 'Enter' || event.key === ' ')) {
                      event.preventDefault()
                      onRowClick(row)
                    }
                  }}
                  tabIndex={onRowClick ? 0 : undefined}
                >
                  {columns.map((column) => (
                    <td
                      key={column.id}
                      className={`h-[3.75rem] overflow-hidden text-ellipsis whitespace-nowrap px-3 sm:px-5 py-2.5 align-middle text-sm ${column.visibleFrom ? visibility[column.visibleFrom] : ''} ${column.className ?? ''}`}
                    >
                      <CellContent>{column.cell(row)}</CellContent>
                    </td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function CellContent({ children }: { children: ReactNode }) {
  return (
    <div
      className="truncate [&_p]:truncate"
      title={typeof children === 'string' || typeof children === 'number' ? String(children) : undefined}
    >
      {children}
    </div>
  )
}

function TableMessage({
  colSpan,
  title,
  description,
  isError = false,
}: {
  colSpan: number
  title: string
  description?: string
  isError?: boolean
}) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-5 py-12 text-center">
        <p className={`font-medium ${isError ? 'text-rose-700' : 'text-slate-800'}`}>{title}</p>
        {description && <p className="mt-2 text-sm text-slate-500">{description}</p>}
      </td>
    </tr>
  )
}
