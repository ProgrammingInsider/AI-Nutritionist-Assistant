import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm'

import { User } from '../../users/entities/user.entity'
import { PatientChangeRequestStatus } from './patient-change-request-status.enum'
import { PatientProfile } from './patient-profile.entity'

@Entity({ name: 'patient_profile_change_requests' })
export class PatientProfileChangeRequest {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @ManyToOne(() => PatientProfile, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'patient_profile_id' })
  patientProfile!: PatientProfile

  @Column({ type: 'jsonb', name: 'requested_changes' })
  requestedChanges!: Record<string, unknown>

  @Column({ type: 'varchar', default: PatientChangeRequestStatus.Pending })
  status!: PatientChangeRequestStatus

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'reviewed_by_user_id' })
  reviewedBy!: User | null

  @Column({ type: 'text', name: 'decision_reason', nullable: true })
  decisionReason!: string | null

  @Column({ type: 'timestamp', name: 'reviewed_at', nullable: true })
  reviewedAt!: Date | null

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date
}
