import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator'

import { MealCompletionStatus } from '../entities/meal-completion-status.enum'

export class BulkUpsertMealCompletionLogsDto {
  @IsEnum([MealCompletionStatus.Completed, MealCompletionStatus.Skipped, MealCompletionStatus.Substituted])
  status!: MealCompletionStatus.Completed | MealCompletionStatus.Skipped | MealCompletionStatus.Substituted

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string
}
