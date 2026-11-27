import { Body, Controller, Get, Param, Put, Query, Req } from '@nestjs/common'
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'

import { Roles } from '../auth/decorators/roles.decorator'
import type { User } from '../users/entities/user.entity'
import { UserRole } from '../users/entities/user-role.enum'
import { MealLogDateRangeDto } from './dto/meal-log-date-range.dto'
import { UpsertMealCompletionLogDto } from './dto/upsert-meal-completion-log.dto'
import { BulkUpsertMealCompletionLogsDto } from './dto/bulk-upsert-meal-completion-logs.dto'
import { MealLogsService } from './meal-logs.service'
import { MealLogDateParamDto } from './dto/meal-log-date-param.dto'
import { MealLogMealParamDto } from './dto/meal-log-meal-param.dto'

@ApiTags('meal logs')
@ApiBearerAuth()
@Controller('meal-logs')
export class MealLogsController {
  constructor(private readonly logs: MealLogsService) {}

  @Put('me/dates/:date/meals/:mealId')
  @Roles(UserRole.Patient)
  markPlannedMeal(
    @Req() request: { user: User },
    @Param() params: MealLogMealParamDto,
    @Body() dto: UpsertMealCompletionLogDto,
  ) {
    return this.logs.upsertForPatient(request.user.id, params.date, params.mealId, dto)
  }

  @Put('me/dates/:date')
  @Roles(UserRole.Patient)
  markPlannedDay(
    @Req() request: { user: User },
    @Param() params: MealLogDateParamDto,
    @Body() dto: BulkUpsertMealCompletionLogsDto,
  ) {
    return this.logs.upsertDayForPatient(request.user.id, params.date, dto)
  }

  @Get('me')
  @Roles(UserRole.Patient)
  findMyLogs(@Req() request: { user: User }, @Query() dates: MealLogDateRangeDto) {
    return this.logs.findForPatient(request.user.id, dates)
  }

  @Get('patients/:patientProfileId')
  @Roles(UserRole.Nutritionist)
  findPatientLogs(
    @Req() request: { user: User },
    @Param('patientProfileId') patientProfileId: string,
    @Query() dates: MealLogDateRangeDto,
  ) {
    return this.logs.findForNutritionist(patientProfileId, request.user.id, dates)
  }
}
