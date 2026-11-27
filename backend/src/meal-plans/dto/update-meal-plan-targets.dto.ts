import { Transform } from 'class-transformer'
import { IsNumber, IsOptional, IsString, Length, Max, Min } from 'class-validator'

const nullableNumber = () => Transform(({ value }) => (value === null ? null : Number(value)))

export class UpdateMealPlanTargetsDto {
  @IsOptional()
  @nullableNumber()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(10000)
  dailyEnergyKcal?: number | null

  @IsOptional()
  @nullableNumber()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  dailyProteinG?: number | null

  @IsOptional()
  @nullableNumber()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  dailyCarbohydratesG?: number | null

  @IsOptional()
  @nullableNumber()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  dailyFatG?: number | null

  @IsOptional()
  @nullableNumber()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  dailyFibreG?: number | null

  @IsOptional()
  @nullableNumber()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  dailyBudget?: number | null

  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string | null
}
