import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm'

import { User } from '../../users/entities/user.entity'

@Entity({ name: 'audit_history' })
export class AuditHistory {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'actor_user_id' })
  actor!: User

  @Column({ type: 'varchar', length: 100, name: 'action' })
  action!: string

  @Column({ type: 'varchar', length: 100, name: 'subject_type' })
  subjectType!: string

  @Column({ type: 'uuid', name: 'subject_id' })
  subjectId!: string

  @Column({ type: 'varchar', length: 50, name: 'previous_state', nullable: true })
  previousState!: string | null

  @Column({ type: 'varchar', length: 50, name: 'resulting_state', nullable: true })
  resultingState!: string | null

  @Column({ type: 'text', nullable: true })
  reason!: string | null

  @Column({ type: 'jsonb', nullable: true })
  context!: Record<string, unknown> | null

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date
}
