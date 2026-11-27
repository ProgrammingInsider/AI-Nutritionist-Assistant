import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from 'typeorm'

import { MealPlan } from './meal-plan.entity'
import { MealPlanMeal } from './meal-plan-meal.entity'

@Entity({ name: 'meal_plan_days' })
@Index(['mealPlan', 'dayNumber'], { unique: true })
export class MealPlanDay {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @ManyToOne(() => MealPlan, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'meal_plan_id' })
  mealPlan!: MealPlan

  @Column({ type: 'smallint', name: 'day_number' })
  dayNumber!: number

  @Column({ type: 'date', name: 'planned_date', nullable: true })
  plannedDate!: string | null

  @OneToMany(() => MealPlanMeal, (meal) => meal.mealPlanDay)
  meals!: MealPlanMeal[]
}
