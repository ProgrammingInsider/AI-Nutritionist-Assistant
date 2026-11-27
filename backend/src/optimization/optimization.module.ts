import { Module } from '@nestjs/common'

import { NutritionConversionService } from './nutrition-conversion.service'
import { PlanNutritionCalculatorService } from './plan-nutrition-calculator.service'
import { PlanConstraintValidatorService } from './plan-constraint-validator.service'
import { PortionSolverService } from './portion-solver.service'

@Module({
  providers: [
    NutritionConversionService,
    PortionSolverService,
    PlanNutritionCalculatorService,
    PlanConstraintValidatorService,
  ],
  exports: [
    NutritionConversionService,
    PortionSolverService,
    PlanNutritionCalculatorService,
    PlanConstraintValidatorService,
  ],
})
export class OptimizationModule {}
