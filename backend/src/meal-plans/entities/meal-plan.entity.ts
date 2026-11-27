import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm'

import { PatientProfile } from '../../patients/entities/patient-profile.entity'
import { User } from '../../users/entities/user.entity'
import { MealPlanGenerationSource } from './meal-plan-generation-source.enum'
import { MealPlanStatus } from './meal-plan-status.enum'
import { MealPlanDay } from './meal-plan-day.entity'

@Entity({ name: 'meal_plans' })
export class MealPlan {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @ManyToOne(() => PatientProfile, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'patient_profile_id' })
  patientProfile!: PatientProfile

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'nutritionist_id' })
  nutritionist!: User

  @Column({ type: 'varchar', name: 'generation_source', default: MealPlanGenerationSource.Gemini })
  generationSource!: MealPlanGenerationSource

  @Column({ type: 'varchar', default: MealPlanStatus.Draft })
  status!: MealPlanStatus

  @Column({ type: 'date', name: 'start_date', nullable: true })
  startDate!: string | null

  @Column({ type: 'boolean', name: 'is_recurring', default: false })
  isRecurring!: boolean

  @Column({ type: 'date', name: 'effective_until', nullable: true })
  effectiveUntil!: string | null

  @Column({ type: 'smallint', name: 'number_of_days' })
  numberOfDays!: number

  @Column({ type: 'double precision', name: 'daily_energy_kcal' })
  dailyEnergyKcal!: number

  @Column({ type: 'double precision', name: 'daily_protein_g', nullable: true })
  dailyProteinG!: number | null

  @Column({ type: 'double precision', name: 'daily_carbohydrates_g', nullable: true })
  dailyCarbohydratesG!: number | null

  @Column({ type: 'double precision', name: 'daily_fat_g', nullable: true })
  dailyFatG!: number | null

  @Column({ type: 'double precision', name: 'daily_fibre_g', nullable: true })
  dailyFibreG!: number | null

  @Column({ type: 'double precision', name: 'daily_budget', nullable: true })
  dailyBudget!: number | null

  @Column({ type: 'varchar', length: 3, nullable: true })
  currency!: string | null

  @Column({ type: 'text', nullable: true })
  notes!: string | null

  @Column({ type: 'jsonb', name: 'validation_summary', nullable: true })
  validationSummary!: Record<string, unknown> | null

  @OneToMany(() => MealPlanDay, (day) => day.mealPlan)
  days!: MealPlanDay[]

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date
}
