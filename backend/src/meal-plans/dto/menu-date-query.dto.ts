import { IsDateString, IsOptional } from 'class-validator'

export class MenuDateQueryDto {
  @IsOptional()
  @IsDateString()
  date?: string
}
