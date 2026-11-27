import { ApiProperty } from '@nestjs/swagger'
import { IsEmail, IsString, MinLength } from 'class-validator'

export class LoginDto {
  @ApiProperty({ example: 'dietitian@example.com' })
  @IsEmail()
  email!: string

  @ApiProperty({ example: 'pass1234' })
  @IsString()
  @MinLength(8)
  password!: string
}
