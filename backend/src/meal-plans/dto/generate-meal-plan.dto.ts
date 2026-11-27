import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator'
import { Type } from 'class-transformer'

export class GenerateMealPlanDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(14)
  numberOfDays = 7

  @IsOptional()
  @IsDateString()
  startDate?: string

  @IsOptional()
  @IsBoolean()
  isRecurring = false

  @IsOptional()
  @IsDateString()
  effectiveUntil?: string

  @IsOptional()
  @IsString()
  @MaxLength(80)
  cuisinePreference?: string

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(10000)
  dailyEnergyKcal!: number

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  dailyProteinG?: number

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  dailyCarbohydratesG?: number

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  dailyFatG?: number

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  dailyFibreG?: number

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  dailyBudget?: number

  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string
}
