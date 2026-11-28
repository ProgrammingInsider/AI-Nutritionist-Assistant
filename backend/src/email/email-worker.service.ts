import { Injectable, Logger, OnModuleInit } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Cron } from '@nestjs/schedule'
import { InjectDataSource } from '@nestjs/typeorm'
import { Brackets, DataSource } from 'typeorm'
import { EMAIL_WORKER_CRON } from '../config/schedule.config'
import { EmailDelivery } from '../notifications/entities/email-delivery.entity'
import {
  EMAIL_BATCH_SIZE,
  EMAIL_LEASE_MS,
  EMAIL_MAX_ATTEMPTS,
  EMAIL_RETRY_WINDOW_MS,
  emailSettings,
} from './email-config'
import { notificationEmail } from './email-template'
import { EmailSendError, ResendEmailService } from './resend-email.service'

@Injectable()
export class EmailWorkerService implements OnModuleInit {
  private readonly logger = new Logger(EmailWorkerService.name)
  private running = false
  constructor(
    @InjectDataSource() private readonly source: DataSource,
    private readonly config: ConfigService,
    private readonly sender: ResendEmailService,
  ) {}

  onModuleInit() {
    const settings = emailSettings(this.config)
    if (!settings.ready)
      this.logger.warn(
        settings.enabled
          ? 'Email sending disabled: configuration is incomplete or invalid.'
          : 'Email sending disabled (EMAIL_ENABLED is not true).',
      )
  }

  @Cron(EMAIL_WORKER_CRON, { name: 'email-delivery', timeZone: 'UTC' })
  async runScheduled() {
    return this.run()
  }

  async run() {
    if (this.running || !emailSettings(this.config).ready) return
    this.running = true
    try {
      for (let index = 0; index < EMAIL_BATCH_SIZE; index++) {
        const delivery = await this.claim(new Date())
        if (!delivery) break
        if (delivery.status !== 'processing') continue
        await this.deliver(delivery)
      }
    } catch {
      this.logger.error(
        'Email worker stopped this run; pending or leased records will be retried. Check database availability and migrations.',
      )
    } finally {
      this.running = false
    }
  }

  private async claim(now: Date): Promise<EmailDelivery | null> {
    return this.source.transaction(async (manager) => {
      const repository = manager.getRepository(EmailDelivery)
      const delivery = await repository
        .createQueryBuilder('delivery')
        .leftJoinAndSelect('delivery.notification', 'notification')
        .leftJoin('notification.recipient', 'recipient')
        .addSelect(['recipient.id', 'recipient.role'])
        .where(
          new Brackets((query) =>
            query
              .where("delivery.status = 'pending' AND delivery.nextAttemptAt <= :now", { now })
              .orWhere("delivery.status = 'processing' AND delivery.processingStartedAt <= :expired", {
                expired: new Date(now.getTime() - EMAIL_LEASE_MS),
              }),
          ),
        )
        .orderBy('delivery.nextAttemptAt', 'ASC', 'NULLS LAST')
        .addOrderBy('delivery.id', 'ASC')
        .limit(1)
        .setLock('pessimistic_write', undefined, ['delivery'])
        .setOnLocked('skip_locked')
        .getOne()
      if (!delivery) return null
      if (
        delivery.requestPayload &&
        (delivery.requestPayload.to?.length !== 1 || delivery.requestPayload.to[0] !== delivery.recipientEmail)
      ) {
        delivery.status = 'failed'
        delivery.lastError = 'RECIPIENT_SNAPSHOT_MISMATCH_REVIEW_REQUIRED'
        delivery.nextAttemptAt = null
        delivery.processingStartedAt = null
        return repository.save(delivery)
      }
      const expired =
        delivery.firstAttemptAt && now.getTime() - delivery.firstAttemptAt.getTime() >= EMAIL_RETRY_WINDOW_MS
      if (
        delivery.attemptCount >= EMAIL_MAX_ATTEMPTS ||
        expired ||
        (delivery.attemptCount > 0 && (!delivery.firstAttemptAt || !delivery.requestPayload))
      ) {
        delivery.status = 'failed'
        delivery.lastError = expired
          ? 'RETRY_WINDOW_EXPIRED_REVIEW_BEFORE_RESENDING'
          : 'ATTEMPTS_EXHAUSTED_OR_UNCONFIRMED_REVIEW_REQUIRED'
        delivery.nextAttemptAt = null
        delivery.processingStartedAt = null
        return repository.save(delivery)
      }
      const settings = emailSettings(this.config)
      delivery.requestPayload ??= notificationEmail(
        delivery.notification,
        delivery.notification.recipient.role,
        settings.frontendUrl,
        settings.from,
        delivery.recipientEmail,
      )
      delivery.firstAttemptAt ??= now
      delivery.attemptCount++
      delivery.lastAttemptAt = now
      delivery.processingStartedAt = now
      delivery.nextAttemptAt = null
      delivery.provider = 'resend'
      delivery.status = 'processing'
      return repository.save(delivery)
    })
  }

  private async deliver(delivery: EmailDelivery) {
    let providerMessageId: string
    try {
      providerMessageId = await this.sender.send(delivery.requestPayload!, delivery.id)
    } catch (error) {
      const failure = error instanceof EmailSendError ? error : new EmailSendError('EMAIL_SEND_FAILED', true)
      const now = new Date()
      const delay = Math.max(60_000 * 5 * 2 ** (delivery.attemptCount - 1), failure.retryAfterMs)
      const next = new Date(now.getTime() + delay)
      const retry =
        failure.retryable &&
        delivery.attemptCount < EMAIL_MAX_ATTEMPTS &&
        next.getTime() < delivery.firstAttemptAt!.getTime() + EMAIL_RETRY_WINDOW_MS
      await this.source.getRepository(EmailDelivery).update(
        { id: delivery.id, status: 'processing', attemptCount: delivery.attemptCount },
        {
          status: retry ? 'pending' : 'failed',
          lastError: failure.code,
          nextAttemptAt: retry ? next : null,
          processingStartedAt: null,
        },
      )
      this.logger.warn(`Email delivery ${delivery.id}: ${retry ? 'retry scheduled' : 'failed'} (${failure.code})`)
      return
    }
    await this.source.getRepository(EmailDelivery).update(
      { id: delivery.id, status: 'processing', attemptCount: delivery.attemptCount },
      {
        status: 'sent',
        providerMessageId,
        sentAt: new Date(),
        lastError: null,
        nextAttemptAt: null,
        processingStartedAt: null,
      },
    )
    this.logger.log(`Email delivery ${delivery.id}: sent (provider accepted)`)
  }
}
