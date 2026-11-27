import { randomUUID } from 'node:crypto'
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm'
import { DataSource, EntityManager, IsNull, Not, Repository } from 'typeorm'

import { User } from '../users/entities/user.entity'
import { ListNotificationsDto } from './dto/list-notifications.dto'
import { EmailDelivery } from './entities/email-delivery.entity'
import { Notification } from './entities/notification.entity'
import { notificationEventKey, type NotificationEvent } from './notification-event-key'
import { notificationChannels } from './notification-types'

export type CreateNotificationInput = NotificationEvent & { title: string; message: string }

@Injectable()
export class NotificationsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Notification) private readonly notifications: Repository<Notification>,
  ) {}

  async create(input: CreateNotificationInput, manager?: EntityManager) {
    if (manager && !manager.queryRunner?.isTransactionActive)
      throw new BadRequestException('Notification creation requires an active transaction manager')
    const eventKey = notificationEventKey(input)
    const title = input.title?.trim()
    const message = input.message?.trim()
    if (!title || title.length > 160 || !message || message.length > 2000)
      throw new BadRequestException('Notification title/message are missing or too long')
    const save = async (transaction: EntityManager) => {
      const recipient = await transaction
        .getRepository(User)
        .findOne({ where: { id: input.recipientUserId }, select: { id: true, email: true } })
      if (!recipient) throw new NotFoundException('Notification recipient not found')
      const repository = transaction.getRepository(Notification)
      const inserted = await repository
        .createQueryBuilder()
        .insert()
        .into(Notification)
        .values({
          id: randomUUID(),
          recipientUserId: recipient.id,
          type: input.type,
          title,
          message,
          relatedRecordType: input.relatedRecordType,
          relatedRecordId: input.relatedRecordId,
          eventDate: input.eventDate ?? null,
          eventKey,
          readAt: null,
        })
        .onConflict('("event_key") DO NOTHING')
        .returning(['id'])
        .execute()
      const notification = await repository.findOneByOrFail({ eventKey })
      const created = inserted.raw.length > 0
      if (created && notificationChannels[input.type].email) {
        await transaction.getRepository(EmailDelivery).save(
          transaction.getRepository(EmailDelivery).create({
            notificationId: notification.id,
            recipientEmail: recipient.email,
            status: 'pending',
            attemptCount: 0,
            provider: null,
            providerMessageId: null,
            lastError: null,
            lastAttemptAt: null,
            nextAttemptAt: new Date(),
            processingStartedAt: null,
            sentAt: null,
            deliveredAt: null,
          }),
        )
      }
      return { created, notification: this.toResponse(notification) }
    }
    return manager ? save(manager) : this.dataSource.transaction(save)
  }

  async findMine(userId: string, query: ListNotificationsDto) {
    const [items, total] = await this.notifications.findAndCount({
      where: {
        recipientUserId: userId,
        ...(query.readStatus === 'unread'
          ? { readAt: IsNull() }
          : query.readStatus === 'read'
            ? { readAt: Not(IsNull()) }
            : {}),
      },
      order: { createdAt: 'DESC', id: 'DESC' },
      take: query.limit ?? 50,
      skip: query.offset ?? 0,
    })
    return { items: items.map((item) => this.toResponse(item)), total }
  }

  async unreadCount(userId: string) {
    return { count: await this.notifications.countBy({ recipientUserId: userId, readAt: IsNull() }) }
  }

  async markRead(userId: string, id: string) {
    await this.notifications.update(
      { id, recipientUserId: userId, readAt: IsNull() },
      { readAt: () => 'CURRENT_TIMESTAMP' },
    )
    const notification = await this.notifications.findOneBy({ id, recipientUserId: userId })
    if (!notification) throw new NotFoundException('Notification not found')
    return this.toResponse(notification)
  }

  private toResponse(item: Notification) {
    return {
      id: item.id,
      type: item.type,
      title: item.title,
      message: item.message,
      relatedRecordType: item.relatedRecordType,
      relatedRecordId: item.relatedRecordId,
      eventDate: item.eventDate,
      readAt: item.readAt,
      createdAt: item.createdAt,
    }
  }
}
