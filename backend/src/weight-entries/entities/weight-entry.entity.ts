import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm'

import { PatientProfile } from '../../patients/entities/patient-profile.entity'

@Entity({ name: 'weight_entries' })
@Index(['patientProfile', 'recordedDate'], { unique: true })
export class WeightEntry {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @ManyToOne(() => PatientProfile, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'patient_profile_id' })
  patientProfile!: PatientProfile

  @Column({ type: 'date', name: 'recorded_date' })
  recordedDate!: string

  @Column({ type: 'double precision', name: 'weight_kg' })
  weightKg!: number

  @Column({ type: 'text', nullable: true })
  note!: string | null

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date
}
