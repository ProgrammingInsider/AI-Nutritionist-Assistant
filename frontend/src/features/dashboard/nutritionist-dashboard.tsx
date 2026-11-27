import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useAuthStore } from '../../auth/auth-store'
import { tableActionClass } from '../../components/data-table/data-table-toolbar'
import { ProfileStatCard } from '../../components/patient-profile/profile-stat-card'
import { ProfileSection } from '../../components/patient-profile/profile-section'
import { CreatePatientModal } from '../patients/create-patient-modal'
import { getNutritionistDashboard, type AttentionItem, type AttentionType } from './dashboard-api'
import { DashboardError, DashboardLoading, dashboardLinkClass, secondaryActionClass } from './dashboard-shared'

const labels: Record<AttentionType, string> = {
  difficulty: 'Reported difficulties',
  follow_up: 'Overdue follow-ups',
  progress: 'Progress alerts',
  plan_review: 'Plans awaiting approval',
  adaptive_review: 'Pending adaptive reviews',
  plan_expiry: 'Plans nearing expiry',
}
const dateLabels: Record<AttentionType, string> = {
  difficulty: 'Reported',
  follow_up: 'Due',
  progress: 'Flagged',
  plan_review: 'Created',
  adaptive_review: 'Proposed',
  plan_expiry: 'Effective until',
}

function AttentionLink({ type, item }: { type: AttentionType; item: AttentionItem }) {
  const content = (
    <>
      <div className="min-w-0">
        <p className="truncate font-medium text-slate-900">{item.patientName}</p>
        <p className="mt-1 text-xs text-slate-500">
          {dateLabels[type]} {item.date}
        </p>
      </div>
      <span className="shrink-0 text-sm font-medium text-primary-700">
        Review <span aria-hidden="true">→</span>
      </span>
    </>
  )
  const className =
    'flex items-center justify-between gap-4 rounded-lg px-3 py-3 transition hover:bg-primary-50 focus-visible:outline-primary-600'
  if (type === 'plan_review' || type === 'plan_expiry')
    return (
      <Link to="/nutritionist/meal-plans/$planId" params={{ planId: item.id }} className={className}>
        {content}
      </Link>
    )
  if (type === 'adaptive_review')
    return (
      <Link
        to="/nutritionist/adaptive-reviews"
        search={{ patientId: item.patientId, proposalId: item.id }}
        className={className}
      >
        {content}
      </Link>
    )
  return (
    <Link
      to="/nutritionist/patients/$patientId"
      params={{ patientId: item.patientId }}
      search={{ tab: 'monitoring' }}
      className={className}
    >
      {content}
    </Link>
  )
}

export function NutritionistDashboard() {
  const userId = useAuthStore((state) => state.user?.id)
  const client = useQueryClient()
  const query = useQuery({
    queryKey: ['dashboard', userId, 'nutritionist'],
    queryFn: getNutritionistDashboard,
    refetchInterval: 60000,
  })
  const [createOpen, setCreateOpen] = useState(false)
  const [created, setCreated] = useState(false)
  const [filter, setFilter] = useState<AttentionType | 'all'>('all')
  const data = query.data
  return (
    <section className="mx-auto max-w-7xl space-y-6 pb-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-primary-700">Overview</p>
          <h1 className="mt-1 text-2xl font-semibold text-[#021631]">Nutritionist dashboard</h1>
          <p className="mt-2 text-sm text-slate-500">Your patients, upcoming reviews and follow-ups in one place.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => {
              setCreated(false)
              setCreateOpen(true)
            }}
            className={secondaryActionClass}
          >
            Add patient
          </button>
          <Link to="/nutritionist/meal-plans/generate" className={tableActionClass}>
            Generate meal plan
          </Link>
        </div>
      </header>
      {created && (
        <p role="status" className="rounded-lg bg-primary-50 p-3 text-sm text-primary-800">
          Patient created successfully.
        </p>
      )}
      {query.isPending ? (
        <DashboardLoading />
      ) : query.isError ? (
        <DashboardError error={query.error} retry={() => void query.refetch()} />
      ) : (
        data && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Link to="/nutritionist/patients" className={dashboardLinkClass}>
                <ProfileStatCard
                  label="Patients"
                  value={data.counts.patients.toLocaleString()}
                  detail="View your patient list"
                />
              </Link>
              <Link to="/nutritionist/meal-plans" search={{ status: 'active' }} className={dashboardLinkClass}>
                <ProfileStatCard
                  label="Active plans"
                  value={data.counts.activePlans.toLocaleString()}
                  detail="Effective today"
                />
              </Link>
              <Link to="/nutritionist/meal-plans" search={{ status: 'validated' }} className={dashboardLinkClass}>
                <ProfileStatCard
                  label="Awaiting approval"
                  value={data.counts.pendingPlans.toLocaleString()}
                  detail="Validated plans ready for review"
                  accent="slate"
                />
              </Link>
              <Link to="/nutritionist/adaptive-reviews" className={dashboardLinkClass}>
                <ProfileStatCard
                  label="Adaptive proposals"
                  value={data.counts.pendingProposals.toLocaleString()}
                  detail="Pending nutritionist review"
                  accent="slate"
                />
              </Link>
            </div>
            <ProfileSection title="Needs attention">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-sm text-slate-600">
                  Show
                  <select
                    value={filter}
                    onChange={(event) => setFilter(event.target.value as AttentionType | 'all')}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-primary-600"
                  >
                    <option value="all">All categories</option>
                    {data.attentionGroups.map((group) => (
                      <option key={group.type} value={group.type}>
                        {labels[group.type]} ({group.total})
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  disabled={query.isFetching}
                  onClick={() => void query.refetch()}
                  className="text-sm font-medium text-primary-700 disabled:opacity-50"
                >
                  {query.isFetching ? 'Refreshing...' : 'Refresh'}
                </button>
              </div>
              {data.counts.patients === 0 ? (
                <div className="rounded-xl bg-slate-50 p-8 text-center">
                  <h3 className="font-semibold text-slate-900">Start with your first patient</h3>
                  <p className="mt-2 text-sm text-slate-500">
                    Add a patient to begin planning and monitoring their progress.
                  </p>
                  <button
                    type="button"
                    onClick={() => setCreateOpen(true)}
                    className="mt-4 text-sm font-semibold text-primary-700 underline"
                  >
                    Add patient
                  </button>
                </div>
              ) : data.attentionGroups
                  .filter((group) => filter === 'all' || group.type === filter)
                  .every((group) => group.total === 0) ? (
                <div className="rounded-xl bg-slate-50 p-8 text-center">
                  <h3 className="font-semibold text-slate-900">No pending items here</h3>
                  <p className="mt-2 text-sm text-slate-500">
                    Matching reports and review requests will appear as they are recorded.
                  </p>
                </div>
              ) : (
                <div className="grid items-start gap-5 lg:grid-cols-2">
                  {data.attentionGroups
                    .filter((group) => group.total > 0 && (filter === 'all' || group.type === filter))
                    .map((group) => (
                      <section key={group.type} className="rounded-xl border border-slate-200 p-3">
                        <div className="flex items-center justify-between gap-2 px-3 py-2">
                          <h3 className="text-sm font-semibold text-slate-800">{labels[group.type]}</h3>
                          <span className="rounded-full bg-primary-50 px-2.5 py-1 text-xs font-semibold text-primary-800">
                            {group.total}
                          </span>
                        </div>
                        <ul className="divide-y divide-slate-100">
                          {group.items.map((item) => (
                            <li key={item.id}>
                              <AttentionLink type={group.type} item={item} />
                            </li>
                          ))}
                        </ul>
                        {group.total > group.items.length && (
                          <p className="px-3 pt-2 text-xs text-slate-500">
                            Showing the first {data.previewLimit} of {group.total}. Review these records to move through
                            the queue.
                          </p>
                        )}
                      </section>
                    ))}
                </div>
              )}
              <p className="mt-5 text-xs text-slate-400">
                As of {data.date}. Counts refresh every minute while this page is open.
              </p>
            </ProfileSection>
          </>
        )
      )}
      <CreatePatientModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => {
          setCreated(true)
          void client.invalidateQueries({ queryKey: ['dashboard'] })
        }}
      />
    </section>
  )
}
