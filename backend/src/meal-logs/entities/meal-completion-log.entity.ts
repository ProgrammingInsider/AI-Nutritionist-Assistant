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

import { MealPlan } from '../../meal-plans/entities/meal-plan.entity'
import { MealPlanMeal } from '../../meal-plans/entities/meal-plan-meal.entity'
import { PatientProfile } from '../../patients/entities/patient-profile.entity'
import { MealCompletionStatus } from './meal-completion-status.enum'

@Entity({ name: 'meal_completion_logs' })
@Index(['mealPlanMeal', 'actualDate'], { unique: true })
export class MealCompletionLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @ManyToOne(() => PatientProfile, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'patient_profile_id' })
  patientProfile!: PatientProfile

  @ManyToOne(() => MealPlan, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'meal_plan_id' })
  mealPlan!: MealPlan

  @ManyToOne(() => MealPlanMeal, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'meal_plan_meal_id' })
  mealPlanMeal!: MealPlanMeal

  @Column({ type: 'date', name: 'actual_date' })
  actualDate!: string

  @Column({ type: 'varchar' })
  status!: MealCompletionStatus

  @Column({ type: 'double precision', name: 'consumed_percent', nullable: true })
  consumedPercent!: number | null

  @Column({ type: 'text', nullable: true })
  note!: string | null

  @CreateDateColumn({ name: 'logged_at' })
  loggedAt!: Date

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date
}
