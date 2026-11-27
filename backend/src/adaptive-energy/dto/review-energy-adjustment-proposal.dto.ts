import { IsOptional, IsString, MaxLength } from 'class-validator'

export class ReviewEnergyAdjustmentProposalDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string
}
