import { IsOptional, IsString, MaxLength } from 'class-validator'

export class ReviewPatientChangeRequestDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  decisionReason?: string
}
