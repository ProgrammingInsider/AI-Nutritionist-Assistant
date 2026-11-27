import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { Food } from '../foods/entities/food.entity'
import { OptimizationModule } from '../optimization/optimization.module'
import { PatientProfile } from '../patients/entities/patient-profile.entity'
import { MealPlanContextService } from './meal-plan-context.service'

@Module({
  imports: [TypeOrmModule.forFeature([PatientProfile, Food]), OptimizationModule],
  providers: [MealPlanContextService],
  exports: [MealPlanContextService],
})
export class AiOrchestrationModule {}
