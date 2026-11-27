import { IsDateString } from 'class-validator'

export class MealLogDateParamDto {
  @IsDateString()
  date!: string
}
