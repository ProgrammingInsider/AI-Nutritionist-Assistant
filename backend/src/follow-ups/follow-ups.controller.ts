import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Req } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import { Roles } from '../auth/decorators/roles.decorator'
import { UserRole } from '../users/entities/user-role.enum'
import type { User } from '../users/entities/user.entity'
import { CreateFollowUpDto, ReportDifficultyDto, ReviewMonitoringDto, UpdateProgressSettingsDto } from './follow-up.dto'
import { FollowUpsService } from './follow-ups.service'

@ApiTags('patient monitoring')
@ApiBearerAuth()
@Controller('patient-monitoring')
export class FollowUpsController {
  constructor(private readonly service: FollowUpsService) {}
  @Get('me/difficulties')
  @Roles(UserRole.Patient)
  @ApiOperation({ summary: 'List your difficulty reports and review decisions' })
  mine(@Req() request: { user: User }) {
    return this.service.myReports(request.user.id)
  }
  @Post('me/difficulties')
  @Roles(UserRole.Patient)
  @ApiOperation({ summary: 'Report a difficulty to your nutritionist' })
  report(@Req() request: { user: User }, @Body() input: ReportDifficultyDto) {
    return this.service.report(request.user.id, input)
  }
  @Get('patients/:patientId')
  @Roles(UserRole.Nutritionist)
  @ApiOperation({ summary: 'Get monitoring records, progress settings and current rule assessment for your patient' })
  overview(@Param('patientId', ParseUUIDPipe) id: string, @Req() request: { user: User }) {
    return this.service.overview(id, request.user.id)
  }
  @Post('patients/:patientId/follow-ups')
  @Roles(UserRole.Nutritionist)
  @ApiOperation({ summary: 'Schedule a follow-up, including an overdue date for development testing' })
  schedule(
    @Param('patientId', ParseUUIDPipe) id: string,
    @Req() request: { user: User },
    @Body() input: CreateFollowUpDto,
  ) {
    return this.service.schedule(id, request.user.id, input)
  }
  @Patch('patients/:patientId/progress-settings')
  @Roles(UserRole.Nutritionist)
  @ApiOperation({
    summary: 'Configure expected signed kg/week and deviation tolerance; null expectation disables alerts',
  })
  configure(
    @Param('patientId', ParseUUIDPipe) id: string,
    @Req() request: { user: User },
    @Body() input: UpdateProgressSettingsDto,
  ) {
    return this.service.configure(id, request.user.id, input)
  }
  @Post('patients/:patientId/records/:recordId/review')
  @Roles(UserRole.Nutritionist)
  @ApiOperation({ summary: 'Mark an open difficulty/progress case reviewed, or a follow-up completed' })
  review(
    @Param('patientId', ParseUUIDPipe) id: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
    @Req() request: { user: User },
    @Body() input: ReviewMonitoringDto,
  ) {
    return this.service.review(id, recordId, request.user.id, input.note)
  }
}
