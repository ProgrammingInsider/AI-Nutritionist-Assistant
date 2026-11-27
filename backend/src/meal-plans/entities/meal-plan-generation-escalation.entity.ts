import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm'

import { PatientProfile } from '../../patients/entities/patient-profile.entity'
import { User } from '../../users/entities/user.entity'

@Entity({ name: 'meal_plan_generation_escalations' })
export class MealPlanGenerationEscalation {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @ManyToOne(() => PatientProfile, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'patient_profile_id' })
  patientProfile!: PatientProfile

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'nutritionist_id' })
  nutritionist!: User

  @Column({ type: 'smallint', name: 'attempt_count' })
  attemptCount!: number

  @Column({ type: 'text' })
  reason!: string

  @Column({ type: 'jsonb' })
  attempts!: Record<string, unknown>[]

  @Column({ type: 'varchar', default: 'open' })
  status!: 'open' | 'resolved'

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date
}
