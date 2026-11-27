import { apiRequest } from '../../lib/api-client'

export type AppNotification = {
  id: string
  type: string
  title: string
  message: string
  relatedRecordType: 'patient' | 'meal_plan' | 'energy_proposal'
  relatedRecordId: string
  eventDate: string | null
  readAt: string | null
  createdAt: string
}
export type NotificationPage = { items: AppNotification[]; total: number }
export type NotificationFilter = 'all' | 'unread'

export const getMyNotifications = (readStatus: NotificationFilter, offset: number) =>
  apiRequest<NotificationPage>('/notifications/me', { params: { readStatus, offset, limit: 10 } })
export const getMyUnreadCount = () => apiRequest<{ count: number }>('/notifications/me/unread-count')
export const markNotificationRead = (id: string) =>
  apiRequest<AppNotification>(`/notifications/me/${encodeURIComponent(id)}/read`, { method: 'PATCH' })
