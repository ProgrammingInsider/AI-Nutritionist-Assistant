import { Column, Entity, JoinColumn, OneToOne, PrimaryColumn, UpdateDateColumn } from 'typeorm'
import { PatientProfile } from '../../patients/entities/patient-profile.entity'

@Entity('patient_progress_settings')
export class ProgressSettings {
  @PrimaryColumn({ type: 'uuid', name: 'patient_id' }) patientId!: string
  @OneToOne(() => PatientProfile, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'patient_id' }) patient!: PatientProfile
  @Column({ type: 'double precision', name: 'expected_weekly_change', nullable: true }) expectedWeeklyChange!:
    number | null
  @Column({ type: 'double precision' }) tolerance!: number
  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' }) updatedAt!: Date
}
