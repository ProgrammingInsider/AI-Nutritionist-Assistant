import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsDateString, IsOptional, Matches } from 'class-validator'

export class DashboardDateQueryDto {
  @ApiPropertyOptional({
    description: 'Calendar date YYYY-MM-DD; defaults to today in UTC. The patient page supplies its local date.',
    example: '2026-11-23',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  date?: string
}

export const attentionTypes = [
  'difficulty',
  'follow_up',
  'progress',
  'plan_review',
  'adaptive_review',
  'plan_expiry',
] as const
export type AttentionType = (typeof attentionTypes)[number]

class DashboardCountsDto {
  @ApiProperty() patients!: number
  @ApiProperty() activePlans!: number
  @ApiProperty() pendingPlans!: number
  @ApiProperty() pendingProposals!: number
}
class AttentionItemDto {
  @ApiProperty() id!: string
  @ApiProperty() patientId!: string
  @ApiProperty() patientName!: string
  @ApiProperty() date!: string
}
class AttentionGroupDto {
  @ApiProperty({ enum: attentionTypes }) type!: AttentionType
  @ApiProperty({ description: 'Total matching records, including those outside this preview' }) total!: number
  @ApiProperty({ type: [AttentionItemDto] }) items!: AttentionItemDto[]
}
export class NutritionistDashboardDto {
  @ApiProperty() date!: string
  @ApiProperty({ type: DashboardCountsDto }) counts!: DashboardCountsDto
  @ApiProperty({ type: [AttentionGroupDto] }) attentionGroups!: AttentionGroupDto[]
  @ApiProperty({ example: 5 }) previewLimit!: number
}
class DashboardPlanDto {
  @ApiProperty() id!: string
  @ApiProperty() dailyEnergyKcal!: number
  @ApiProperty() startDate!: string
  @ApiProperty() effectiveUntil!: string
  @ApiProperty() numberOfDays!: number
  @ApiProperty() isRecurring!: boolean
}
class DashboardWeightDto {
  @ApiProperty() weightKg!: number
  @ApiProperty() recordedDate!: string
}
class MealProgressDto {
  @ApiProperty() total!: number
  @ApiProperty() completed!: number
  @ApiProperty({ description: 'Meals recorded with any status, including skipped, partial and substituted' })
  recorded!: number
}
export class PatientDashboardDto {
  @ApiProperty() date!: string
  @ApiProperty({ type: DashboardPlanDto, nullable: true }) currentPlan!: DashboardPlanDto | null
  @ApiProperty({ type: DashboardWeightDto, nullable: true }) latestWeight!: DashboardWeightDto | null
  @ApiProperty({ type: MealProgressDto }) mealProgress!: MealProgressDto
}
