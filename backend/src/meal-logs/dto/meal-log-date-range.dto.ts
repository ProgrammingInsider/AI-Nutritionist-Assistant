import { IsDateString, IsOptional } from 'class-validator'

export class MealLogDateRangeDto {
  @IsOptional()
  @IsDateString()
  from?: string

  @IsOptional()
  @IsDateString()
  to?: string
}
