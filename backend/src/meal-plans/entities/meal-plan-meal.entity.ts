import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from 'typeorm'

import { MealPlanDay } from './meal-plan-day.entity'
import { MealType } from './meal-type.enum'
import { MealPlanItem } from './meal-plan-item.entity'

@Entity({ name: 'meal_plan_meals' })
@Index(['mealPlanDay', 'sortOrder'], { unique: true })
export class MealPlanMeal {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @ManyToOne(() => MealPlanDay, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'meal_plan_day_id' })
  mealPlanDay!: MealPlanDay

  @Column({ type: 'varchar', name: 'meal_type' })
  mealType!: MealType

  @Column({ type: 'varchar', nullable: true })
  title!: string | null

  @Column({ type: 'smallint', name: 'sort_order' })
  sortOrder!: number

  @OneToMany(() => MealPlanItem, (item) => item.mealPlanMeal)
  items!: MealPlanItem[]
}
