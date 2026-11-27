import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator'

import { ACTIVITY_LEVELS } from '../activity-levels'
import { PatientSex } from '../entities/patient-sex.enum'

export class PatientAssessmentDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(40)
  @Max(260)
  heightCm?: number

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(20)
  @Max(500)
  currentWeightKg?: number

  @IsOptional()
  @IsDateString()
  dateOfBirth?: string

  @IsOptional()
  @IsEnum(PatientSex)
  sex?: PatientSex

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  goals?: string[]

  @IsOptional()
  @IsIn(ACTIVITY_LEVELS, { message: `activityLevel must be one of: ${ACTIVITY_LEVELS.join(', ')}` })
  activityLevel?: string

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  healthNotes?: string

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  allergies?: string[]

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  prohibitedFoods?: string[]

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  dietaryRestrictions?: string[]

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  preferences?: string[]

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  weeklyBudget?: number

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  mealsPerDay?: number
}
