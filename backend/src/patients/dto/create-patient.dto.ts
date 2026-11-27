import { ApiProperty } from '@nestjs/swagger'
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator'

import { PatientAssessmentDto } from './patient-assessment.dto'

export class CreatePatientDto extends PatientAssessmentDto {
  @ApiProperty({ example: 'sara@example.com' })
  @IsEmail()
  email!: string

  @ApiProperty({ example: 'Sara Patient' })
  @IsString()
  @MaxLength(120)
  displayName!: string

  @ApiProperty({ example: 'A-temporary-password' })
  @IsString()
  @MinLength(8)
  password!: string
}
