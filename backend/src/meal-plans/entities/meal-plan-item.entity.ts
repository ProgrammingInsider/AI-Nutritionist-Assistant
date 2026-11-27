import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm'

import { Food } from '../../foods/entities/food.entity'
import { MealPlanMeal } from './meal-plan-meal.entity'

@Entity({ name: 'meal_plan_items' })
export class MealPlanItem {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @ManyToOne(() => MealPlanMeal, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'meal_plan_meal_id' })
  mealPlanMeal!: MealPlanMeal

  @ManyToOne(() => Food, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'food_id' })
  food!: Food

  @Column({ type: 'double precision', name: 'portion_quantity', nullable: true })
  portionQuantity!: number | null

  @Column({ type: 'varchar', name: 'portion_unit', nullable: true })
  portionUnit!: string | null
}
