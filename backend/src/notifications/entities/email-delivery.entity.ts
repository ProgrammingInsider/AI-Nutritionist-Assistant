import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm'
import { Notification } from './notification.entity'
import type { EmailDeliveryStatus } from '../notification-types'
import type { EmailRequest } from '../../email/email-template'

@Entity({ name: 'email_deliveries' })
@Index('UQ_email_deliveries_notification', ['notificationId'], { unique: true })
@Index('IDX_email_deliveries_status_next_attempt', ['status', 'nextAttemptAt'])
@Check('CHK_email_deliveries_attempt_count', '"attempt_count" >= 0')
@Check(
  'CHK_email_deliveries_status',
  "\"status\" IN ('pending', 'processing', 'sent', 'delivered', 'failed', 'bounced')",
)
export class EmailDelivery {
  @PrimaryGeneratedColumn('uuid') id!: string
  @Column({ type: 'uuid', name: 'notification_id' }) notificationId!: string
  @ManyToOne(() => Notification, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'notification_id' })
  notification!: Notification
  @Column({ type: 'varchar', length: 320, name: 'recipient_email' }) recipientEmail!: string
  @Column({ type: 'varchar', length: 20, default: 'pending' }) status!: EmailDeliveryStatus
  @Column({ type: 'integer', name: 'attempt_count', default: 0 }) attemptCount!: number
  @Column({ type: 'varchar', length: 80, nullable: true }) provider!: string | null
  @Column({ type: 'text', name: 'provider_message_id', nullable: true }) providerMessageId!: string | null
  @Column({ type: 'text', name: 'last_error', nullable: true }) lastError!: string | null
  @Column({ type: 'timestamptz', name: 'last_attempt_at', nullable: true }) lastAttemptAt!: Date | null
  @Column({ type: 'timestamptz', name: 'first_attempt_at', nullable: true }) firstAttemptAt!: Date | null
  @Column({ type: 'jsonb', name: 'request_payload', nullable: true }) requestPayload!: EmailRequest | null
  @Column({ type: 'timestamptz', name: 'next_attempt_at', nullable: true, default: () => 'CURRENT_TIMESTAMP' })
  nextAttemptAt!: Date | null
  @Column({ type: 'timestamptz', name: 'processing_started_at', nullable: true }) processingStartedAt!: Date | null
  @Column({ type: 'timestamptz', name: 'sent_at', nullable: true }) sentAt!: Date | null
  @Column({ type: 'timestamptz', name: 'delivered_at', nullable: true }) deliveredAt!: Date | null
  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' }) createdAt!: Date
  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' }) updatedAt!: Date
}
