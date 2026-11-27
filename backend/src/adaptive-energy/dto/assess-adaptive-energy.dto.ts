import { ApiPropertyOptional } from '@nestjs/swagger'
import { IsBoolean, IsOptional } from 'class-validator'

export class AssessAdaptiveEnergyDto {
  @ApiPropertyOptional({
    description:
      'Bypass the abrupt-weight-change check for this assessment only. Other eligibility and approval rules still apply.',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  bypassWeightChangeCheck?: boolean
}
