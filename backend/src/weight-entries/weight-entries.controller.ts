import { Body, Controller, Get, Param, Put, Query, Req } from '@nestjs/common'
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'

import { Roles } from '../auth/decorators/roles.decorator'
import type { User } from '../users/entities/user.entity'
import { UserRole } from '../users/entities/user-role.enum'
import { WeightEntryDateParamDto } from './dto/weight-entry-date-param.dto'
import { WeightEntryDateRangeDto } from './dto/weight-entry-date-range.dto'
import { UpsertWeightEntryDto } from './dto/upsert-weight-entry.dto'
import { WeightEntriesService } from './weight-entries.service'

@ApiTags('weight entries')
@ApiBearerAuth()
@Controller('weight-entries')
export class WeightEntriesController {
  constructor(private readonly weights: WeightEntriesService) {}

  @Put('me/:date')
  @Roles(UserRole.Patient)
  upsertMyWeight(
    @Req() request: { user: User },
    @Param() params: WeightEntryDateParamDto,
    @Body() dto: UpsertWeightEntryDto,
  ) {
    return this.weights.upsertForPatient(request.user.id, params.date, dto)
  }

  @Get('me')
  @Roles(UserRole.Patient)
  findMyWeights(@Req() request: { user: User }, @Query() dates: WeightEntryDateRangeDto) {
    return this.weights.findForPatient(request.user.id, dates)
  }

  @Get('patients/:patientProfileId')
  @Roles(UserRole.Nutritionist)
  findPatientWeights(
    @Req() request: { user: User },
    @Param('patientProfileId') patientProfileId: string,
    @Query() dates: WeightEntryDateRangeDto,
  ) {
    return this.weights.findForNutritionist(patientProfileId, request.user.id, dates)
  }
}
