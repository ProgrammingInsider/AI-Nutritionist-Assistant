import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm'

import { MealPlan } from '../../meal-plans/entities/meal-plan.entity'
import { PatientProfile } from '../../patients/entities/patient-profile.entity'
import { User } from '../../users/entities/user.entity'
import { EnergyAdjustmentProposalStatus } from './energy-adjustment-proposal-status.enum'

@Entity({ name: 'energy_adjustment_proposals' })
export class EnergyAdjustmentProposal {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @ManyToOne(() => PatientProfile, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'patient_profile_id' })
  patientProfile!: PatientProfile

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'nutritionist_id' })
  nutritionist!: User

  @ManyToOne(() => MealPlan, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'source_meal_plan_id' })
  sourceMealPlan!: MealPlan

  @ManyToOne(() => MealPlan, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'resulting_meal_plan_id' })
  resultingMealPlan!: MealPlan | null

  @Column({ type: 'double precision', name: 'current_energy_kcal' })
  currentEnergyKcal!: number

  @Column({ type: 'double precision', name: 'proposed_energy_kcal' })
  proposedEnergyKcal!: number

  @Column({ type: 'double precision', name: 'adjustment_kcal' })
  adjustmentKcal!: number

  @Column({ type: 'varchar', default: EnergyAdjustmentProposalStatus.Pending })
  status!: EnergyAdjustmentProposalStatus

  @Column({ type: 'varchar', length: 20 })
  confidence!: 'low' | 'moderate'

  @Column({ type: 'jsonb' })
  evidence!: Record<string, unknown>

  @Column({ type: 'jsonb' })
  uncertainty!: string[]

  @Column({ type: 'text' })
  explanation!: string

  @ManyToOne(() => User, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'reviewed_by_user_id' })
  reviewedBy!: User | null

  @Column({ type: 'text', name: 'review_reason', nullable: true })
  reviewReason!: string | null

  @Column({ type: 'timestamp', name: 'reviewed_at', nullable: true })
  reviewedAt!: Date | null

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date
}
