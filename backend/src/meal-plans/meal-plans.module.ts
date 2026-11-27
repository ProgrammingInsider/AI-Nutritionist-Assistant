import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { AiOrchestrationModule } from '../ai-orchestration/ai-orchestration.module'
import { AuditHistoryModule } from '../audit-history/audit-history.module'
import { IntegrationsModule } from '../integrations/integrations.module'
import { OptimizationModule } from '../optimization/optimization.module'
import { NotificationsModule } from '../notifications/notifications.module'
import { GeminiMealCandidateService } from './gemini-meal-candidate.service'
import { MealPlanGenerationController } from './meal-plan-generation.controller'
import { MealPlansController } from './meal-plans.controller'
import { MealPlansService } from './meal-plans.service'
import { MealPlanDay } from './entities/meal-plan-day.entity'
import { MealPlanItem } from './entities/meal-plan-item.entity'
import { MealPlanGenerationEscalation } from './entities/meal-plan-generation-escalation.entity'
import { MealPlanMeal } from './entities/meal-plan-meal.entity'
import { MealPlan } from './entities/meal-plan.entity'
import { MealPlanRecoveryWorkflowService } from './meal-plan-recovery-workflow.service'

@Module({
  imports: [
    TypeOrmModule.forFeature([MealPlan, MealPlanDay, MealPlanMeal, MealPlanItem, MealPlanGenerationEscalation]),
    AiOrchestrationModule,
    AuditHistoryModule,
    IntegrationsModule,
    OptimizationModule,
    NotificationsModule,
  ],
  controllers: [MealPlanGenerationController, MealPlansController],
  providers: [GeminiMealCandidateService, MealPlansService, MealPlanRecoveryWorkflowService],
  exports: [MealPlanRecoveryWorkflowService, MealPlansService],
})
export class MealPlansModule {}
