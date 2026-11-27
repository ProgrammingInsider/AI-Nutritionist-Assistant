import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { AuditHistoryModule } from '../audit-history/audit-history.module'
import { IntegrationsModule } from '../integrations/integrations.module'
import { MealCompletionLog } from '../meal-logs/entities/meal-completion-log.entity'
import { MealPlansModule } from '../meal-plans/meal-plans.module'
import { MealPlanDay } from '../meal-plans/entities/meal-plan-day.entity'
import { MealPlan } from '../meal-plans/entities/meal-plan.entity'
import { PatientProfile } from '../patients/entities/patient-profile.entity'
import { WeightEntry } from '../weight-entries/entities/weight-entry.entity'
import { AdaptiveEnergyController } from './adaptive-energy.controller'
import { AdaptiveEnergyExplanationService } from './adaptive-energy-explanation.service'
import { AdaptiveEnergyModelService } from './adaptive-energy-model.service'
import { AdaptiveEnergyService } from './adaptive-energy.service'
import { AdaptiveReviewSchedulerService } from './adaptive-review-scheduler.service'
import { EnergyAdjustmentProposal } from './entities/energy-adjustment-proposal.entity'

@Module({
  imports: [
    TypeOrmModule.forFeature([
      EnergyAdjustmentProposal,
      PatientProfile,
      MealPlan,
      MealPlanDay,
      MealCompletionLog,
      WeightEntry,
    ]),
    AuditHistoryModule,
    IntegrationsModule,
    MealPlansModule,
  ],
  controllers: [AdaptiveEnergyController],
  providers: [
    AdaptiveEnergyModelService,
    AdaptiveEnergyExplanationService,
    AdaptiveEnergyService,
    AdaptiveReviewSchedulerService,
  ],
})
export class AdaptiveEnergyModule {}
