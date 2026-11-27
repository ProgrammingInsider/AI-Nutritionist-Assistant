import { Link } from '@tanstack/react-router'
import type { UserRole } from '../../auth/auth-store'
import type { AppNotification } from '../../features/notifications/notifications-api'

export function NotificationLink({
  item,
  role,
  onOpen,
}: {
  item: AppNotification
  role: UserRole
  onOpen: () => void
}) {
  const props = {
    className:
      "break-words text-left text-sm font-semibold text-slate-900 after:absolute after:inset-0 after:content-[''] hover:text-primary-700 hover:underline focus-visible:outline-none focus-visible:after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-primary-500",
    onClick: onOpen,
    children: item.title,
  }
  if (role === 'patient') {
    if (item.relatedRecordType === 'meal_plan')
      return (
        <Link
          to="/patient/plans"
          search={{ planId: item.relatedRecordId, date: item.eventDate ?? undefined }}
          {...props}
        />
      )
    if (item.type === 'missing_weight_entry') return <Link to="/patient/progress" {...props} />
    return <Link to="/patient/profile" {...props} />
  }
  if (item.relatedRecordType === 'meal_plan')
    return <Link to="/nutritionist/meal-plans/$planId" params={{ planId: item.relatedRecordId }} {...props} />
  if (item.relatedRecordType === 'patient')
    return (
      <Link
        to="/nutritionist/patients/$patientId"
        params={{ patientId: item.relatedRecordId }}
        search={{
          tab: ['patient_difficulty', 'follow_up_overdue', 'progress_difference'].includes(item.type)
            ? 'monitoring'
            : undefined,
        }}
        {...props}
      />
    )
  return <Link to="/nutritionist/adaptive-reviews" title="Open adaptive reviews" {...props} />
}
