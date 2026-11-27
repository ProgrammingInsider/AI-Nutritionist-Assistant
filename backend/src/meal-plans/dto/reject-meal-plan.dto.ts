import { IsNotEmpty, IsString, MaxLength } from 'class-validator'

export class RejectMealPlanDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason!: string
}
