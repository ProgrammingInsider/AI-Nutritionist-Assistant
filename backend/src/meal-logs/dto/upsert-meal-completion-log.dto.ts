import { Type } from 'class-transformer'
import { IsEnum, IsNumber, IsOptional, IsString, Max, MaxLength, Min, ValidateIf } from 'class-validator'

import { MealCompletionStatus } from '../entities/meal-completion-status.enum'

export class UpsertMealCompletionLogDto {
  @IsEnum(MealCompletionStatus)
  status!: MealCompletionStatus

  @ValidateIf((dto: UpsertMealCompletionLogDto) => dto.status === MealCompletionStatus.Partial)
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(99)
  consumedPercent?: number

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string
}
