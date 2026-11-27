import { IsDateString } from 'class-validator'

export class WeightEntryDateParamDto {
  @IsDateString()
  date!: string
}
