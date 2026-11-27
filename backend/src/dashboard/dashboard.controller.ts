import { Controller, Get, Query, Req } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { Roles } from '../auth/decorators/roles.decorator'
import { UserRole } from '../users/entities/user-role.enum'
import type { User } from '../users/entities/user.entity'
import { DashboardService } from './dashboard.service'
import { DashboardDateQueryDto, NutritionistDashboardDto, PatientDashboardDto } from './dashboard.dto'

@ApiTags('dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('nutritionist')
  @Roles(UserRole.Nutritionist)
  @ApiOperation({ summary: 'Your patient and plan counts, plus up to five attention records per category' })
  @ApiOkResponse({ type: NutritionistDashboardDto })
  nutritionist(@Req() request: { user: User }) {
    return this.dashboard.nutritionist(request.user.id)
  }

  @Get('patient')
  @Roles(UserRole.Patient)
  @ApiOperation({ summary: 'Your effective active-plan summary, dated meal progress and latest recorded weight' })
  @ApiOkResponse({ type: PatientDashboardDto })
  patient(@Req() request: { user: User }, @Query() input: DashboardDateQueryDto) {
    return this.dashboard.patient(request.user.id, input.date)
  }
}
