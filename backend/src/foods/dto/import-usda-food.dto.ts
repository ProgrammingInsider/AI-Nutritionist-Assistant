import { Type } from 'class-transformer'
import { ArrayMaxSize, IsArray, IsNumber, IsOptional, IsString, Length, Max, MaxLength, Min } from 'class-validator'

export class ImportUsdaFoodDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  dietaryTags?: string[]

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  estimatedPrice?: number

  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string
}
