import { ApiProperty } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator'

import { FoodNutritionDto } from './food-nutrition.dto'

export class CreateFoodDto extends FoodNutritionDto {
  @ApiProperty({ example: 'Lentils, cooked' })
  @IsString()
  @MaxLength(160)
  name!: string

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string

  @IsOptional()
  @IsString()
  @MaxLength(160)
  brand?: string

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100000)
  servingSize!: number

  @IsString()
  @MaxLength(30)
  servingUnit!: string

  @IsIn(['per_serving', 'per_100g'])
  nutrientBasis!: 'per_serving' | 'per_100g'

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
