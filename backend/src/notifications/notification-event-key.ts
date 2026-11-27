import { createHash } from 'node:crypto'
import { BadRequestException } from '@nestjs/common'
import { isUUID } from 'class-validator'

import { NotificationType, type RelatedNotificationRecord } from './notification-types'

export type NotificationEvent = {
  type: NotificationType
  recipientUserId: string
  relatedRecordType: RelatedNotificationRecord
  relatedRecordId: string
  eventDate?: string | null
}

export function notificationEventKey(event: NotificationEvent): string {
  if (
    !Object.values(NotificationType).includes(event.type) ||
    !isUUID(event.recipientUserId) ||
    !isUUID(event.relatedRecordId) ||
    !['patient', 'meal_plan', 'energy_proposal'].includes(event.relatedRecordType)
  ) {
    throw new BadRequestException('Notification event identifiers are invalid')
  }
  const eventDate = event.eventDate ?? null
  if (eventDate !== null) {
    const timestamp = Date.parse(`${eventDate}T00:00:00.000Z`)
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(eventDate) ||
      !Number.isFinite(timestamp) ||
      new Date(timestamp).toISOString().slice(0, 10) !== eventDate
    )
      throw new BadRequestException('Notification eventDate must be a valid YYYY-MM-DD date')
  }
  if ([NotificationType.MissingMealLogs, NotificationType.MissingWeightEntry].includes(event.type) && !eventDate)
    throw new BadRequestException('A missing-log reminder requires an eventDate')
  return createHash('sha256')
    .update(
      JSON.stringify([
        'notification-v1',
        event.type,
        event.recipientUserId.toLowerCase(),
        event.relatedRecordType,
        event.relatedRecordId.toLowerCase(),
        eventDate,
      ]),
    )
    .digest('hex')
}
