import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'

import { Roles } from '../auth/decorators/roles.decorator'
import type { User } from '../users/entities/user.entity'
import { UserRole } from '../users/entities/user-role.enum'
import { ReviewEnergyAdjustmentProposalDto } from './dto/review-energy-adjustment-proposal.dto'
import { AdaptiveEnergyService } from './adaptive-energy.service'
import { AssessAdaptiveEnergyDto } from './dto/assess-adaptive-energy.dto'
import { AdaptiveReviewSchedulerService } from './adaptive-review-scheduler.service'

@ApiTags('adaptive energy')
@ApiBearerAuth()
@Roles(UserRole.Nutritionist)
@Controller()
export class AdaptiveEnergyController {
  constructor(
    private readonly adaptiveEnergy: AdaptiveEnergyService,
    private readonly reviewScheduler: AdaptiveReviewSchedulerService,
  ) {}

  @Post('adaptive-energy/reviews/run')
  @ApiOperation({
    summary:
      "Run the weekly adaptive-energy review now for the caller's patients. Creates pending proposals only; nothing is activated.",
  })
  @ApiOkResponse({ description: 'Run outcome with counts of proposals created, deferred, already pending and failed' })
  runReview(@Req() request: { user: User }) {
    return this.reviewScheduler.run({ trigger: 'manual', nutritionistId: request.user.id })
  }

  @Post('patients/:patientId/adaptive-energy/assess')
  assess(@Param('patientId') patientId: string, @Req() request: { user: User }, @Body() dto: AssessAdaptiveEnergyDto) {
    return this.adaptiveEnergy.assess(patientId, request.user.id, dto)
  }

  @Get('patients/:patientId/adaptive-energy/proposals')
  findAll(@Param('patientId') patientId: string, @Req() request: { user: User }) {
    return this.adaptiveEnergy.findForNutritionist(patientId, request.user.id)
  }

  @Post('adaptive-energy/proposals/:id/approve')
  approve(@Param('id') id: string, @Req() request: { user: User }, @Body() dto: ReviewEnergyAdjustmentProposalDto) {
    return this.adaptiveEnergy.approve(id, request.user.id, dto.reason)
  }

  @Post('adaptive-energy/proposals/:id/reject')
  reject(@Param('id') id: string, @Req() request: { user: User }, @Body() dto: ReviewEnergyAdjustmentProposalDto) {
    return this.adaptiveEnergy.reject(id, request.user.id, dto.reason)
  }

  @Post('adaptive-energy/proposals/:id/defer')
  defer(@Param('id') id: string, @Req() request: { user: User }, @Body() dto: ReviewEnergyAdjustmentProposalDto) {
    return this.adaptiveEnergy.defer(id, request.user.id, dto.reason)
  }
}
