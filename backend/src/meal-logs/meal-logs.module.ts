import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { MealPlanMeal } from '../meal-plans/entities/meal-plan-meal.entity'
import { MealPlanDay } from '../meal-plans/entities/meal-plan-day.entity'
import { PatientProfile } from '../patients/entities/patient-profile.entity'
import { MealPlansModule } from '../meal-plans/meal-plans.module'
import { MealCompletionLog } from './entities/meal-completion-log.entity'
import { MealLogsController } from './meal-logs.controller'
import { MealLogsService } from './meal-logs.service'

@Module({
  imports: [TypeOrmModule.forFeature([MealCompletionLog, MealPlanMeal, MealPlanDay, PatientProfile]), MealPlansModule],
  controllers: [MealLogsController],
  providers: [MealLogsService],
  exports: [MealLogsService],
})
export class MealLogsModule {}
