import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm'

import { User } from '../../users/entities/user.entity'
import { PatientSex } from './patient-sex.enum'

@Entity({ name: 'patient_profiles' })
export class PatientProfile {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'nutritionist_id' })
  nutritionist!: User

  @Column({ type: 'double precision', name: 'height_cm', nullable: true })
  heightCm!: number | null

  @Column({ type: 'double precision', name: 'current_weight_kg', nullable: true })
  currentWeightKg!: number | null

  @Column({ type: 'date', name: 'date_of_birth', nullable: true })
  dateOfBirth!: string | null

  @Column({ type: 'varchar', nullable: true })
  sex!: PatientSex | null

  @Column({ type: 'text', array: true, default: () => "'{}'" })
  goals!: string[]

  @Column({ type: 'varchar', name: 'activity_level', nullable: true })
  activityLevel!: string | null

  @Column({ type: 'text', name: 'health_notes', nullable: true })
  healthNotes!: string | null

  @Column({ type: 'text', array: true, default: () => "'{}'" })
  allergies!: string[]

  @Column({ type: 'text', name: 'prohibited_foods', array: true, default: () => "'{}'" })
  prohibitedFoods!: string[]

  @Column({ type: 'text', name: 'dietary_restrictions', array: true, default: () => "'{}'" })
  dietaryRestrictions!: string[]

  @Column({ type: 'text', array: true, default: () => "'{}'" })
  preferences!: string[]

  @Column({ type: 'double precision', name: 'weekly_budget', nullable: true })
  weeklyBudget!: number | null

  @Column({ type: 'smallint', name: 'meals_per_day', nullable: true })
  mealsPerDay!: number | null

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date
}
