import { IsOptional, IsString, MaxLength } from 'class-validator'

export class DeactivateMealPlanDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string
}
