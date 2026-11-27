import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query'
import { useRouterState } from '@tanstack/react-router'
import { useEffect, useId, useRef, useState } from 'react'

import type { AuthUser } from '../../auth/auth-store'
import {
  getMyNotifications,
  getMyUnreadCount,
  markNotificationRead,
  type NotificationFilter,
  type NotificationPage,
} from '../../features/notifications/notifications-api'
import { ApiClientError } from '../../lib/api-client'
import { NotificationLink } from './notification-link'

const errorText = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'The request failed. Please try again.'
function timeLabel(value: string) {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? date.toLocaleString() : 'Time unavailable'
}

export function NotificationBell({ user }: { user: AuthUser }) {
  const client = useQueryClient()
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState<NotificationFilter>('all')
  const href = useRouterState({ select: (state) => state.location.href })
  const prefix = ['notifications', user.id]
  const count = useQuery({
    queryKey: [...prefix, 'unread-count'],
    queryFn: getMyUnreadCount,
    refetchInterval: 60_000,
    staleTime: 15_000,
  })
  const list = useInfiniteQuery({
    queryKey: [...prefix, 'list', filter],
    queryFn: ({ pageParam }) => getMyNotifications(filter, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.reduce((sum, page) => sum + page.items.length, 0)
      return lastPage.items.length && loaded < lastPage.total ? loaded : undefined
    },
    enabled: open,
    refetchInterval: open ? 60_000 : false,
  })
  const mark = useMutation({
    mutationFn: markNotificationRead,
    retry: false,
    onSuccess: (updated) =>
      client.setQueriesData<InfiniteData<NotificationPage>>({ queryKey: [...prefix, 'list'] }, (old) =>
        old
          ? {
              ...old,
              pages: old.pages.map((page) => ({
                ...page,
                items: page.items.map((item) => (item.id === updated.id ? updated : item)),
              })),
            }
          : old,
      ),
    onSettled: () => client.invalidateQueries({ queryKey: prefix }),
  })
  const items = [
    ...new Map((list.data?.pages.flatMap((page) => page.items) ?? []).map((item) => [item.id, item])).values(),
  ]
  const unread = count.isError ? undefined : count.data?.count

  function position() {
    if (!button.current || !panel.current) return
    const rect = button.current.getBoundingClientRect()
    const width = Math.min(384, window.innerWidth - 24)
    const top = Math.max(12, Math.min(rect.bottom + 8, window.innerHeight - 120))
    panel.current.style.width = `${width}px`
    panel.current.style.left = `${Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12))}px`
    panel.current.style.top = `${top}px`
    panel.current.style.maxHeight = `${Math.max(80, Math.min(544, window.innerHeight - top - 12))}px`
  }
  function close() {
    panel.current?.hidePopover()
  }
  useEffect(() => {
    panel.current?.hidePopover()
  }, [href])
  useEffect(() => {
    if (!open) return
    window.addEventListener('resize', position)
    return () => window.removeEventListener('resize', position)
  }, [open])

  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        aria-controls={id}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          count.isError
            ? 'Notifications, unread count unavailable'
            : `Notifications${unread ? `, ${unread} unread` : ''}`
        }
        onClick={() => {
          position()
          void client.invalidateQueries({ queryKey: [...prefix, 'unread-count'] })
        }}
        className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-full text-slate-600 transition hover:bg-primary-50 hover:text-primary-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          className="size-5"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"
          />
        </svg>
        {unread !== undefined && unread > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-primary-700 px-1 text-center text-[10px] font-semibold leading-5 text-white"
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        role="dialog"
        aria-labelledby={`${id}-title`}
        tabIndex={-1}
        onToggle={(event) => {
          const next = event.newState === 'open'
          setOpen(next)
          if (next) {
            position()
            panel.current?.focus()
            if (!mark.isPending) mark.reset()
          }
        }}
        className="fixed m-0 max-h-[75dvh] w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl outline-none"
      >
        <div className="flex max-h-[inherit] flex-col">
          <div className="shrink-0 border-b border-slate-100 px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <h2 id={`${id}-title`} className="text-base font-semibold">
                Notifications
              </h2>
              <button
                type="button"
                onClick={close}
                className="rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-slate-100"
              >
                Close
              </button>
            </div>
            <div className="mt-3 flex items-center gap-2">
              {(['all', 'unread'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${filter === value ? 'bg-primary-100 text-primary-900' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                  {value === 'all' ? 'All' : 'Unread'}
                </button>
              ))}
              <button
                type="button"
                disabled={list.isFetching || count.isFetching}
                onClick={() => {
                  void list.refetch()
                  void count.refetch()
                }}
                className="ml-auto text-xs font-medium text-primary-700 disabled:opacity-50"
              >
                Refresh
              </button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {count.isError && (
              <p role="alert" className="px-4 pt-3 text-xs text-rose-700">
                Unread count unavailable. Use Refresh to retry.
              </p>
            )}
            {mark.isError && (
              <p role="alert" className="px-4 pt-3 text-xs text-rose-700">
                Could not mark the notification read. {errorText(mark.error)}
              </p>
            )}
            {list.isPending ? (
              <p role="status" className="p-6 text-center text-sm text-slate-500">
                Loading notifications...
              </p>
            ) : list.isError && !list.isFetchNextPageError ? (
              <div role="alert" className="p-5 text-sm text-rose-700">
                <p>{errorText(list.error)}</p>
                <button type="button" onClick={() => void list.refetch()} className="mt-2 font-medium underline">
                  Try again
                </button>
              </div>
            ) : (
              <>
                {items.length === 0 ? (
                  <div className="p-7 text-center">
                    <p className="text-sm font-medium text-slate-800">
                      {filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
                    </p>
                    <p className="mt-2 text-xs leading-5 text-slate-500">
                      Reminders and review updates will appear here.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {items.map((item) => (
                      <li
                        key={item.id}
                        className={`relative p-4 transition-colors hover:bg-primary-100/60 ${item.readAt ? 'bg-white' : 'bg-primary-50/60'}`}
                      >
                        <div className="flex items-start gap-2">
                          {!item.readAt && (
                            <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary-600">
                              <span className="sr-only">Unread</span>
                            </span>
                          )}
                          <NotificationLink
                            item={item}
                            role={user.role}
                            onOpen={() => {
                              if (!item.readAt) mark.mutate(item.id)
                              close()
                            }}
                          />
                        </div>
                        <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-5 text-slate-600">
                          {item.message}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                          <time dateTime={item.createdAt} className="text-xs text-slate-400">
                            {timeLabel(item.createdAt)}
                          </time>
                          {!item.readAt && (
                            <button
                              type="button"
                              disabled={mark.isPending}
                              onClick={() => mark.mutate(item.id)}
                              className="relative z-10 text-xs font-medium text-primary-700 hover:underline disabled:opacity-50"
                            >
                              {mark.isPending && mark.variables === item.id ? 'Saving...' : 'Mark as read'}
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {list.isFetchNextPageError && (
                  <p role="alert" className="px-4 pt-3 text-xs text-rose-700">
                    Could not load more notifications. Try again below.
                  </p>
                )}
                {list.hasNextPage && (
                  <div className="p-3 text-center">
                    <button
                      type="button"
                      disabled={list.isFetching}
                      onClick={() => void list.fetchNextPage()}
                      className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-primary-700 disabled:opacity-50"
                    >
                      {list.isFetchingNextPage ? 'Loading...' : 'Load more'}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
