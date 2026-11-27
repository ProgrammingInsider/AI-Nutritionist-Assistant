import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import {
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator'

export class ReportDifficultyDto {
  @ApiProperty({ enum: ['hunger', 'food_unavailable', 'following_plan', 'other'] })
  @IsIn(['hunger', 'food_unavailable', 'following_plan', 'other'])
  category!: string
  @ApiProperty() @IsString() @Matches(/\S/, { message: 'Describe the difficulty' }) @MaxLength(1000) note!: string
}
export class CreateFollowUpDto {
  @ApiProperty({ example: '2026-11-25' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  dueDate!: string
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string
}
export class ReviewMonitoringDto {
  @ApiPropertyOptional({ description: 'Visible to the patient for difficulty reports' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string
}
export class UpdateProgressSettingsDto {
  @ApiProperty({
    nullable: true,
    description: 'Signed kg/week: negative for loss, positive for gain; null disables progress alerts',
  })
  @ValidateIf((_object, value) => value !== null)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-5)
  @Max(5)
  expectedWeeklyChange!: number | null
  @ApiProperty({ description: 'Professionally chosen deviation tolerance in kg/week' })
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0.01)
  @Max(5)
  tolerance!: number
}
