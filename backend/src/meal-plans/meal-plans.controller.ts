import { Body, Controller, Get, Param, Patch, Post, Query, Req, UnprocessableEntityException } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'

import { Roles } from '../auth/decorators/roles.decorator'
import type { User } from '../users/entities/user.entity'
import { UserRole } from '../users/entities/user-role.enum'
import { MealPlansService } from './meal-plans.service'
import { ApproveMealPlanDto } from './dto/approve-meal-plan.dto'
import { RejectMealPlanDto } from './dto/reject-meal-plan.dto'
import { DeactivateMealPlanDto } from './dto/deactivate-meal-plan.dto'
import { UpdateMealPlanTargetsDto } from './dto/update-meal-plan-targets.dto'
import { MealPlanRecoveryWorkflowService } from './meal-plan-recovery-workflow.service'
import { MenuDateQueryDto } from './dto/menu-date-query.dto'
import { todayDate } from './meal-plan-schedule'

@ApiTags('meal plans')
@ApiBearerAuth()
@Roles(UserRole.Nutritionist)
@Controller('meal-plans')
export class MealPlansController {
  constructor(
    private readonly plans: MealPlansService,
    private readonly recoveryWorkflow: MealPlanRecoveryWorkflowService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List meal-plan summaries for the signed-in nutritionist' })
  @ApiOkResponse({ description: 'Plan summaries with patient name, schedule, status, and daily energy target.' })
  findAll(@Req() request: { user: User }) {
    return this.plans.findSummariesForNutritionist(request.user.id)
  }

  @Get('me/active')
  @Roles(UserRole.Patient)
  findMyActivePlan(@Req() request: { user: User }) {
    return this.plans.findActiveForPatientUser(request.user.id)
  }

  @Get('me/plans')
  @Roles(UserRole.Patient)
  @ApiOperation({ summary: 'Browse your approved, active and historical meal-plan calendars' })
  @ApiOkResponse({
    description:
      'Own published plans with schedule and meal portions. Draft, validated and rejected plans are excluded.',
  })
  findMyPlans(@Req() request: { user: User }) {
    return this.plans.findPublishedForPatientUser(request.user.id)
  }

  @Get('me/menu')
  @Roles(UserRole.Patient)
  findMyScheduledMenu(@Req() request: { user: User }, @Query() query: MenuDateQueryDto) {
    return this.plans.findScheduledMenuForPatientUser(request.user.id, query.date ?? todayDate())
  }

  @Get(':id/nutrition-summary')
  nutritionSummary(@Param('id') id: string, @Req() request: { user: User }) {
    return this.plans.calculateNutrition(id, request.user.id)
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Req() request: { user: User }) {
    return this.plans.findOneForNutritionist(id, request.user.id)
  }

  @Post(':id/optimize')
  optimize(@Param('id') id: string, @Req() request: { user: User }) {
    return this.plans.optimizeDraft(id, request.user.id)
  }

  @Post(':id/validate')
  validate(@Param('id') id: string, @Req() request: { user: User }) {
    return this.plans.validatePlan(id, request.user.id)
  }

  @Patch(':id')
  async updateDraftTargets(
    @Param('id') id: string,
    @Req() request: { user: User },
    @Body() dto: UpdateMealPlanTargetsDto,
  ) {
    try {
      const plan = await this.plans.updateDraftTargets(id, request.user.id, dto)
      return { outcome: 'updated', plan }
    } catch (error) {
      if (error instanceof UnprocessableEntityException) {
        return this.recoveryWorkflow.recoverAfterTargetChange(id, request.user.id)
      }
      throw error
    }
  }

  @Post(':id/approve')
  approve(@Param('id') id: string, @Req() request: { user: User }, @Body() dto: ApproveMealPlanDto) {
    return this.plans.approve(id, request.user.id, dto.note)
  }

  @Post(':id/reject')
  reject(@Param('id') id: string, @Req() request: { user: User }, @Body() dto: RejectMealPlanDto) {
    return this.plans.reject(id, request.user.id, dto.reason)
  }

  @Post(':id/deactivate')
  deactivate(@Param('id') id: string, @Req() request: { user: User }, @Body() dto: DeactivateMealPlanDto) {
    return this.plans.deactivate(id, request.user.id, dto.reason)
  }
}
