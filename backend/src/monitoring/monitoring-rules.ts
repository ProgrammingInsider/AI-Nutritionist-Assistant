import {
  addCalendarDays,
  daysBetweenDates,
  isPlanEffectiveOn,
  scheduledDayNumber,
} from '../meal-plans/meal-plan-schedule'
import type { CreateNotificationInput } from '../notifications/notifications.service'
import { NotificationType } from '../notifications/notification-types'
import { PLAN_EXPIRY_NOTICE_DAYS, WEIGHT_REMINDER_AGE_DAYS } from './monitoring-config'

export type MonitoredPlan = {
  id: string
  status: string
  startDate: string | null
  effectiveUntil: string | null
  numberOfDays: number
  isRecurring: boolean
  nutritionist: { id: string }
  patientProfile: { id: string; user: { id: string } }
  days?: Array<{ dayNumber: number; meals: Array<{ id: string }> }>
}
export type MonitoredProposal = { id: string; nutritionist: { id: string }; patientProfile: { id: string } }
export type MonitoringSnapshot = {
  activePlans: MonitoredPlan[]
  pendingPlans: MonitoredPlan[]
  pendingProposals: MonitoredProposal[]
  loggedMeals: Set<string>
  latestWeights: Map<string, string>
}

export function collectMonitoringAlerts(snapshot: MonitoringSnapshot, today: string) {
  const yesterday = addCalendarDays(today, -1)
  const alerts: CreateNotificationInput[] = []
  const patients = new Set<string>()
  const activePatients = new Set<string>()
  for (const plan of snapshot.activePlans) {
    if (plan.status !== 'active' || !isPlanEffectiveOn(plan, today) || activePatients.has(plan.patientProfile.id))
      continue
    activePatients.add(plan.patientProfile.id)
    patients.add(plan.patientProfile.id)
    if (isPlanEffectiveOn(plan, yesterday)) {
      const day = plan.days?.find((item) => item.dayNumber === scheduledDayNumber(plan, yesterday))
      if (day?.meals.length && day.meals.some((meal) => !snapshot.loggedMeals.has(`${plan.id}:${meal.id}`))) {
        alerts.push({
          type: NotificationType.MissingMealLogs,
          recipientUserId: plan.patientProfile.user.id,
          relatedRecordType: 'meal_plan',
          relatedRecordId: plan.id,
          eventDate: yesterday,
          title: 'Meal log reminder',
          message: `Some scheduled meals for ${yesterday} have not been recorded. Please update your meal log when you can.`,
        })
      }
    }
    const latestWeight = snapshot.latestWeights.get(plan.patientProfile.id)
    const weightDue = latestWeight
      ? daysBetweenDates(latestWeight, today) > WEIGHT_REMINDER_AGE_DAYS
      : plan.startDate !== null && daysBetweenDates(plan.startDate, today) >= WEIGHT_REMINDER_AGE_DAYS
    if (weightDue)
      alerts.push({
        type: NotificationType.MissingWeightEntry,
        recipientUserId: plan.patientProfile.user.id,
        relatedRecordType: 'patient',
        relatedRecordId: plan.patientProfile.id,
        eventDate: today,
        title: 'Weight entry reminder',
        message: 'A recent weight entry is missing. Please record your weight when you can.',
      })
    if (plan.effectiveUntil && daysBetweenDates(today, plan.effectiveUntil) <= PLAN_EXPIRY_NOTICE_DAYS)
      alerts.push({
        type: NotificationType.PlanExpiring,
        recipientUserId: plan.nutritionist.id,
        relatedRecordType: 'meal_plan',
        relatedRecordId: plan.id,
        eventDate: plan.effectiveUntil,
        title: 'Meal plan nearing expiry',
        message: `An active meal plan ends on ${plan.effectiveUntil}. Review the patient plan and arrange the next plan if needed.`,
      })
  }
  for (const plan of snapshot.pendingPlans) {
    if (plan.status !== 'validated') continue
    if (plan.effectiveUntil && plan.effectiveUntil < today) continue
    patients.add(plan.patientProfile.id)
    alerts.push({
      type: NotificationType.PendingPlanReview,
      recipientUserId: plan.nutritionist.id,
      relatedRecordType: 'meal_plan',
      relatedRecordId: plan.id,
      title: 'Meal plan awaiting review',
      message: 'A validated meal plan is waiting for your review and approval.',
    })
  }
  for (const proposal of snapshot.pendingProposals) {
    patients.add(proposal.patientProfile.id)
    alerts.push({
      type: NotificationType.PendingAdjustmentReview,
      recipientUserId: proposal.nutritionist.id,
      relatedRecordType: 'energy_proposal',
      relatedRecordId: proposal.id,
      title: 'Energy proposal awaiting review',
      message: 'An energy-adjustment proposal is waiting for your review. No target changes have been activated.',
    })
  }
  return { alerts, patientsChecked: patients.size }
}
