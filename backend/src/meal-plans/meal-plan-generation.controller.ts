import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common'
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'

import { Roles } from '../auth/decorators/roles.decorator'
import type { User } from '../users/entities/user.entity'
import { UserRole } from '../users/entities/user-role.enum'
import { GenerateMealPlanDto } from './dto/generate-meal-plan.dto'
import { MealPlanRecoveryWorkflowService } from './meal-plan-recovery-workflow.service'
import { MealPlansService } from './meal-plans.service'

@ApiTags('meal-plan generation')
@ApiBearerAuth()
@Roles(UserRole.Nutritionist)
@Controller('patients/:patientId/meal-plans')
export class MealPlanGenerationController {
  constructor(
    private readonly recoveryWorkflow: MealPlanRecoveryWorkflowService,
    private readonly plans: MealPlansService,
  ) {}

  @Get()
  findAll(@Param('patientId') patientId: string, @Req() request: { user: User }) {
    return this.plans.findAllForPatient(patientId, request.user.id)
  }

  @Post('generate')
  generate(@Param('patientId') patientId: string, @Req() request: { user: User }, @Body() dto: GenerateMealPlanDto) {
    return this.recoveryWorkflow.generateValidatedPlan(patientId, request.user.id, dto)
  }
}
