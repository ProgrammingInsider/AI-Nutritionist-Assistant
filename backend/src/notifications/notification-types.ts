export enum NotificationType {
  MissingMealLogs = 'missing_meal_logs',
  MissingWeightEntry = 'missing_weight_entry',
  PendingPlanReview = 'pending_plan_review',
  PendingAdjustmentReview = 'pending_adjustment_review',
  PlanApproved = 'plan_approved',
  PlanExpiring = 'plan_expiring',
  PatientDifficulty = 'patient_difficulty',
  FollowUpOverdue = 'follow_up_overdue',
  ProgressDifference = 'progress_difference',
}

export const notificationChannels: Record<NotificationType, { email: boolean }> = {
  [NotificationType.MissingMealLogs]: { email: true },
  [NotificationType.MissingWeightEntry]: { email: true },
  [NotificationType.PendingPlanReview]: { email: true },
  [NotificationType.PendingAdjustmentReview]: { email: true },
  [NotificationType.PlanApproved]: { email: true },
  [NotificationType.PlanExpiring]: { email: true },
  [NotificationType.PatientDifficulty]: { email: true },
  [NotificationType.FollowUpOverdue]: { email: true },
  [NotificationType.ProgressDifference]: { email: true },
}

export type RelatedNotificationRecord = 'patient' | 'meal_plan' | 'energy_proposal'
export type EmailDeliveryStatus = 'pending' | 'processing' | 'sent' | 'delivered' | 'failed' | 'bounced'
