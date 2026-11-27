import { IsDateString, IsOptional } from 'class-validator'

export class WeightEntryDateRangeDto {
  @IsOptional()
  @IsDateString()
  from?: string

  @IsOptional()
  @IsDateString()
  to?: string
}
