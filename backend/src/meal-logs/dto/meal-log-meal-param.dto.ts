import { IsDateString, IsUUID } from 'class-validator'

export class MealLogMealParamDto {
  @IsDateString()
  date!: string

  @IsUUID()
  mealId!: string
}
