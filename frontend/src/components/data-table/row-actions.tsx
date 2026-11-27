import { useId, useRef } from 'react'

export function RowActions({
  label,
  actions,
}: {
  label: string
  actions: Array<{ label: string; onClick: () => void; kind: 'view' | 'edit' }>
}) {
  const id = useId()
  const ref = useRef<HTMLDivElement>(null)
  return (
    <div data-row-action>
      <button
        type="button"
        aria-label={`Actions for ${label}`}
        popoverTarget={id}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          if (ref.current) {
            ref.current.style.left = `${Math.max(8, Math.min(rect.right - 192, window.innerWidth - 200))}px`
            ref.current.style.top = `${Math.min(rect.bottom + 4, window.innerHeight - 110)}px`
          }
        }}
        className="inline-flex size-8 items-center justify-center rounded-lg text-[#021631]/60 hover:bg-[#021631]/5"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="19" cy="12" r="2" />
        </svg>
      </button>
      <div
        ref={ref}
        id={id}
        popover="auto"
        className="fixed m-0 w-48 rounded-lg border border-slate-200 bg-white p-1 text-sm text-[#021631] shadow-lg"
      >
        {actions.map((action) => (
          <button
            key={action.label}
            type="button"
            onClick={() => {
              ref.current?.hidePopover()
              action.onClick()
            }}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left hover:bg-slate-100 focus-visible:bg-slate-100"
          >
            <svg
              viewBox="0 0 24 24"
              className="size-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              {action.kind === 'view' ? (
                <>
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                  <circle cx="12" cy="12" r="3" />
                </>
              ) : (
                <>
                  <path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15Z" />
                </>
              )}
            </svg>
            {action.label}
          </button>
        ))}
      </div>
    </div>
  )
}
