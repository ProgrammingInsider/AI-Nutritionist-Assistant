import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useAuthStore } from '../../auth/auth-store'
import { ProfileStatCard } from '../../components/patient-profile/profile-stat-card'
import { TodayPlan } from '../patient-portal/today-plan'
import { WeightEntryModal } from '../patient-portal/patient-weights'
import { getPatientDashboard } from './dashboard-api'
import {
  DashboardError,
  DashboardLoading,
  dashboardLinkClass,
  secondaryActionClass,
  useTodayDate,
} from './dashboard-shared'

export function PatientDashboard() {
  const date = useTodayDate()
  const userId = useAuthStore((state) => state.user?.id)
  const query = useQuery({
    queryKey: ['dashboard', userId, 'patient', date],
    queryFn: () => getPatientDashboard(date),
    refetchInterval: 60000,
  })
  const [weightOpen, setWeightOpen] = useState(false)
  const [saved, setSaved] = useState(false)
  const data = query.data
  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#021631]">Your day at a glance</h1>
          <p className="mt-2 text-sm text-slate-500">Follow your plan and keep your nutritionist up to date.</p>
        </div>
        <button
          type="button"
          className={secondaryActionClass}
          onClick={() => {
            setSaved(false)
            setWeightOpen(true)
          }}
        >
          Add weight
        </button>
      </header>
      {saved && (
        <p role="status" className="rounded-lg bg-primary-50 p-3 text-sm text-primary-800">
          Weight saved successfully.
        </p>
      )}
      {query.isPending ? (
        <DashboardLoading />
      ) : query.isError ? (
        <DashboardError error={query.error} retry={() => void query.refetch()} />
      ) : (
        data && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <a href="#today-plan" className={dashboardLinkClass}>
              <ProfileStatCard
                label="Today's meals"
                value={
                  data.currentPlan ? `${data.mealProgress.completed} of ${data.mealProgress.total}` : 'No active plan'
                }
                detail={
                  data.currentPlan
                    ? `${data.mealProgress.recorded} meals recorded · ${data.mealProgress.completed} completed`
                    : 'Your nutritionist will activate your plan'
                }
              />
            </a>
            <Link to="/patient/progress" className={dashboardLinkClass}>
              <ProfileStatCard
                label="Latest weight"
                value={data.latestWeight ? `${data.latestWeight.weightKg} kg` : 'Not recorded'}
                detail={
                  data.latestWeight ? `Recorded ${data.latestWeight.recordedDate}` : 'Add your first weight entry'
                }
                accent="slate"
              />
            </Link>
            <Link to="/patient/plans" className={dashboardLinkClass}>
              <ProfileStatCard
                label="Daily target"
                value={data.currentPlan ? `${data.currentPlan.dailyEnergyKcal.toLocaleString()} kcal` : 'Not set'}
                detail="From your current active plan"
              />
            </Link>
            <Link to="/patient/plans" className={dashboardLinkClass}>
              <ProfileStatCard
                label="Plan effective until"
                value={data.currentPlan?.effectiveUntil ?? 'No active plan'}
                detail={
                  data.currentPlan
                    ? `${data.currentPlan.numberOfDays}-day plan${data.currentPlan.isRecurring ? ' · Repeats' : ''}`
                    : 'Check with your nutritionist'
                }
                accent="slate"
              />
            </Link>
          </div>
        )
      )}
      <nav aria-label="Patient quick links" className="flex flex-wrap gap-3">
        <Link to="/patient/plans" className={secondaryActionClass}>
          My plan
        </Link>
        <Link to="/patient/history" className={secondaryActionClass}>
          Meal history
        </Link>
        <Link to="/patient/profile" className={secondaryActionClass}>
          Report a difficulty
        </Link>
      </nav>
      <div id="today-plan" className="scroll-mt-6">
        <TodayPlan date={date} />
      </div>
      {weightOpen && (
        <WeightEntryModal
          initialDate={date}
          onClose={() => setWeightOpen(false)}
          onSaved={() => {
            setWeightOpen(false)
            setSaved(true)
          }}
        />
      )}
    </div>
  )
}
