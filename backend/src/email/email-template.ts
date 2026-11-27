import { NotificationType } from '../notifications/notification-types'
import type { Notification } from '../notifications/entities/notification.entity'

export type EmailRequest = { from: string; to: string[]; subject: string; html: string; text: string }

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)

export function notificationEmail(
  notification: Notification,
  role: string,
  frontendUrl: string,
  from: string,
  recipient: string,
): EmailRequest {
  const patient = role === 'patient'
  const url = new URL(frontendUrl)
  url.pathname = `${url.pathname.replace(/\/$/, '')}${patient ? '/patient' : '/nutritionist'}`
  if (notification.relatedRecordType === 'meal_plan') {
    url.pathname += patient ? '/plans' : `/meal-plans/${encodeURIComponent(notification.relatedRecordId)}`
    if (patient) {
      url.searchParams.set('planId', notification.relatedRecordId)
      if (notification.eventDate) url.searchParams.set('date', notification.eventDate)
    }
  } else if (patient) {
    url.pathname += notification.type === NotificationType.MissingWeightEntry ? '/progress' : '/profile'
  } else if (notification.relatedRecordType === 'energy_proposal') {
    url.pathname += '/adaptive-reviews'
  } else {
    url.pathname += `/patients/${encodeURIComponent(notification.relatedRecordId)}`
    if (
      [
        NotificationType.PatientDifficulty,
        NotificationType.FollowUpOverdue,
        NotificationType.ProgressDifference,
      ].includes(notification.type)
    )
      url.searchParams.set('tab', 'monitoring')
  }
  const label =
    notification.type === NotificationType.PlanApproved
      ? 'View approved plan'
      : notification.type === NotificationType.MissingMealLogs
        ? 'Record your meals'
        : notification.type === NotificationType.MissingWeightEntry
          ? 'Record your weight'
          : 'Open for review'
  const subject = notification.title.replace(/[\r\n]/g, ' ')
  return {
    from,
    to: [recipient],
    subject,
    text: `${subject}\n\n${notification.message}\n\n${label}: ${url.href}\n\nAI Nutritionist Assistant`,
    html: `<html><body style="margin:0;background:#f8fafc;font-family:Arial,sans-serif;color:#0f172a"><main style="max-width:560px;margin:32px auto;padding:28px;background:white;border:1px solid #e2e8f0;border-radius:12px"><p style="color:#115e59;font-weight:bold">AI Nutritionist Assistant</p><h1 style="font-size:22px">${escapeHtml(subject)}</h1><p style="line-height:1.6;white-space:pre-wrap">${escapeHtml(notification.message)}</p><p style="margin-top:28px"><a href="${escapeHtml(url.href)}" style="display:inline-block;background:#115e59;color:white;padding:12px 20px;border-radius:8px;text-decoration:none">${label}</a></p><p style="font-size:12px;color:#64748b">Sign in to view details. Nutrition targets and plans remain subject to professional approval.</p></main></body></html>`,
  }
}
