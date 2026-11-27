import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm'
import { User } from '../../users/entities/user.entity'
import { NotificationType, type RelatedNotificationRecord } from '../notification-types'

@Entity({ name: 'notifications' })
@Index('UQ_notifications_event_key', ['eventKey'], { unique: true })
@Index('IDX_notifications_recipient_created', ['recipientUserId', 'createdAt'])
@Index('IDX_notifications_recipient_read', ['recipientUserId', 'readAt'])
@Check('CHK_notifications_event_key_length', 'length("event_key") = 64')
export class Notification {
  @PrimaryGeneratedColumn('uuid') id!: string
  @Column({ type: 'uuid', name: 'recipient_user_id' }) recipientUserId!: string
  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'recipient_user_id' })
  recipient!: User
  @Column({ type: 'varchar', length: 64 }) type!: NotificationType
  @Column({ type: 'varchar', length: 160 }) title!: string
  @Column({ type: 'varchar', length: 2000 }) message!: string
  @Column({ type: 'varchar', length: 32, name: 'related_record_type' }) relatedRecordType!: RelatedNotificationRecord
  @Column({ type: 'uuid', name: 'related_record_id' }) relatedRecordId!: string
  @Column({ type: 'date', name: 'event_date', nullable: true }) eventDate!: string | null
  @Column({ type: 'varchar', length: 64, name: 'event_key' }) eventKey!: string
  @Column({ type: 'timestamptz', name: 'read_at', nullable: true }) readAt!: Date | null
  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' }) createdAt!: Date
}
