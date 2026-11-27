import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm'
import { PatientProfile } from '../../patients/entities/patient-profile.entity'
import type { MonitoringSummary } from '../monitoring-summary.service'

@Entity('patient_monitoring_records')
@Index(['patientId', 'status'])
export class MonitoringRecord {
  @PrimaryGeneratedColumn('uuid') id!: string
  @Column({ type: 'uuid', name: 'patient_id' }) patientId!: string
  @ManyToOne(() => PatientProfile, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'patient_id' }) patient!: PatientProfile
  @Column({ type: 'varchar' }) kind!: 'difficulty' | 'follow_up' | 'progress'
  @Column({ type: 'varchar', default: 'open' }) status!: 'open' | 'reviewed' | 'completed'
  @Column({ type: 'varchar', nullable: true }) category!: string | null
  @Column({ type: 'text', nullable: true }) note!: string | null
  @Column({ type: 'date', name: 'due_date', nullable: true }) dueDate!: string | null
  @Column({ type: 'jsonb', nullable: true }) evidence!: Record<string, unknown> | null
  @Column({ type: 'jsonb', nullable: true }) summary!: MonitoringSummary | null
  @Column({ type: 'uuid', name: 'summary_claim_token', nullable: true, select: false }) summaryClaimToken!:
    string | null
  @Column({ type: 'timestamptz', name: 'summary_claimed_at', nullable: true, select: false })
  summaryClaimedAt!: Date | null
  @Column({ type: 'text', name: 'review_note', nullable: true }) reviewNote!: string | null
  @Column({ type: 'uuid', name: 'reviewed_by', nullable: true }) reviewedBy!: string | null
  @Column({ type: 'timestamptz', name: 'reviewed_at', nullable: true }) reviewedAt!: Date | null
  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' }) createdAt!: Date
}
