import { Type } from 'class-transformer'
import { IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator'

export class UpsertWeightEntryDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(20)
  @Max(500)
  weightKg!: number

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string
}
