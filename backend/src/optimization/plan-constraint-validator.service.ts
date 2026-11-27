import { Injectable } from '@nestjs/common'

import type { CalculatedPlanNutrition } from './plan-nutrition-calculator.service'
import { PlanNutritionCalculatorService } from './plan-nutrition-calculator.service'
import { MealPlan } from '../meal-plans/entities/meal-plan.entity'
import {
  ENERGY_TOLERANCE,
  getFoodEnergyShareLimit,
  getMealEnergyShareRanges,
  getPortionBounds,
  proteinPer100g,
  kcalPer100g,
  MACRONUTRIENT_TOLERANCE,
  MEAL_SHARE_ROUNDING_TOLERANCE,
  VALIDATION_ROUNDING_TOLERANCE,
} from './optimization-rules'

type ValidationStatus = 'pass' | 'fail' | 'unverifiable'

type ValidationCheck = {
  code: string
  status: ValidationStatus
  message: string
  actual?: number | null
  minimum?: number
  maximum?: number
  unit?: string
  affectedItemIds?: string[]
}

export type PlanValidationSummary = {
  isValid: boolean
  checkedAt: string
  globalChecks: ValidationCheck[]
  days: Array<{
    dayNumber: number
    isValid: boolean
    checks: ValidationCheck[]
  }>
}

@Injectable()
export class PlanConstraintValidatorService {
  constructor(private readonly calculator: PlanNutritionCalculatorService) {}

  validate(plan: MealPlan): PlanValidationSummary {
    const globalChecks = [...this.validatePortions(plan), ...this.validateHardExclusions(plan)]
    let calculation: CalculatedPlanNutrition | null = null
    if (globalChecks.every((check) => check.status === 'pass')) {
      try {
        calculation = this.calculator.calculate(plan)
      } catch (error) {
        globalChecks.push({
          code: 'calculation',
          status: 'fail',
          message: error instanceof Error ? error.message : 'Unable to calculate plan nutrition',
        })
      }
    }

    const days = calculation ? calculation.days.map((day) => this.validateDay(plan, day)) : []
    return {
      isValid: globalChecks.every((check) => check.status === 'pass') && days.every((day) => day.isValid),
      checkedAt: new Date().toISOString(),
      globalChecks,
      days,
    }
  }

  private validatePortions(plan: MealPlan): ValidationCheck[] {
    const invalidItems = plan.days.flatMap((day) =>
      day.meals.flatMap((meal) =>
        meal.items
          .filter((item) => {
            const bounds = getPortionBounds(meal.mealType, kcalPer100g(item.food), proteinPer100g(item.food))
            return (
              item.portionUnit !== 'g' ||
              item.portionQuantity === null ||
              !Number.isFinite(item.portionQuantity) ||
              item.portionQuantity < bounds.min - VALIDATION_ROUNDING_TOLERANCE ||
              item.portionQuantity > bounds.max + VALIDATION_ROUNDING_TOLERANCE
            )
          })
          .map((item) => item.id),
      ),
    )
    return [
      invalidItems.length
        ? {
            code: 'portion_bounds',
            status: 'fail',
            message: 'One or more meal items have missing, unsupported, or out-of-range portions',
            affectedItemIds: invalidItems,
          }
        : {
            code: 'portion_bounds',
            status: 'pass',
            message: 'All meal-item portions are valid gram amounts within configured bounds',
          },
    ]
  }

  private validateHardExclusions(plan: MealPlan): ValidationCheck[] {
    const excludedTerms = [...plan.patientProfile.allergies, ...plan.patientProfile.prohibitedFoods]
      .map((term) => term.trim().toLowerCase())
      .filter(Boolean)
    const invalidItems = plan.days.flatMap((day) =>
      day.meals.flatMap((meal) =>
        meal.items
          .filter((item) => {
            const foodText = [item.food.name, item.food.description ?? '', ...item.food.dietaryTags]
              .join(' ')
              .toLowerCase()
            return excludedTerms.some((term) => foodText.includes(term))
          })
          .map((item) => item.id),
      ),
    )
    return [
      invalidItems.length
        ? {
            code: 'hard_exclusions',
            status: 'fail',
            message: 'One or more selected foods match a patient allergen or prohibited-food term',
            affectedItemIds: invalidItems,
          }
        : {
            code: 'hard_exclusions',
            status: 'pass',
            message: 'No selected food matches an allergen or prohibited-food term',
          },
    ]
  }

  private validateDay(plan: MealPlan, day: CalculatedPlanNutrition['days'][number]) {
    const checks: ValidationCheck[] = [
      this.rangeCheck('energy', 'Energy', day.totals.caloriesKcal, plan.dailyEnergyKcal, ENERGY_TOLERANCE, 'kcal'),
    ]
    this.addMacroCheck(checks, 'protein', 'Protein', day.totals.proteinG, plan.dailyProteinG)
    this.addMacroCheck(checks, 'carbohydrates', 'Carbohydrates', day.totals.carbohydratesG, plan.dailyCarbohydratesG)
    this.addMacroCheck(checks, 'fat', 'Fat', day.totals.fatG, plan.dailyFatG)
    if (plan.dailyFibreG !== null)
      checks.push(this.minimumCheck('fibre', 'Fibre', day.totals.fibreG, plan.dailyFibreG, 'g'))
    const mealSplit = this.mealEnergySplitCheck(day)
    if (mealSplit) checks.push(mealSplit)
    const foodShare = this.foodEnergyShareCheck(day)
    if (foodShare) checks.push(foodShare)

    if (plan.dailyBudget !== null) {
      if (!day.cost.isComplete) {
        checks.push({
          code: 'budget',
          status: 'unverifiable',
          message: 'Daily budget cannot be verified because one or more selected foods lack compatible price data',
        })
      } else {
        checks.push(
          this.maximumCheck('budget', 'Budget', day.cost.estimatedCost!, plan.dailyBudget, plan.currency ?? 'currency'),
        )
      }
    }

    return { dayNumber: day.dayNumber, isValid: checks.every((check) => check.status === 'pass'), checks }
  }

  private mealEnergySplitCheck(day: CalculatedPlanNutrition['days'][number]): ValidationCheck | null {
    const ranges = getMealEnergyShareRanges(day.meals.map((meal) => ({ key: meal.mealId, mealType: meal.mealType })))
    if (!ranges.size) return null
    const dayEnergy = day.totals.caloriesKcal
    const outOfRange = day.meals.filter((meal) => {
      const range = ranges.get(meal.mealId)!
      const share = dayEnergy > 0 ? meal.totals.caloriesKcal / dayEnergy : 0
      return share < range.min - MEAL_SHARE_ROUNDING_TOLERANCE || share > range.max + MEAL_SHARE_ROUNDING_TOLERANCE
    })
    return outOfRange.length
      ? {
          code: 'meal_energy_split',
          status: 'fail',
          message: `Meal energy is unbalanced: ${outOfRange.map((meal) => `${meal.title ?? meal.mealType} has ${Math.round((meal.totals.caloriesKcal / (dayEnergy || 1)) * 100)}% of the day`).join('; ')}`,
        }
      : { code: 'meal_energy_split', status: 'pass', message: "Every meal is within its share of the day's energy" }
  }

  private foodEnergyShareCheck(day: CalculatedPlanNutrition['days'][number]): ValidationCheck | null {
    const applicable = day.meals.filter((meal) => getFoodEnergyShareLimit(meal.items.length) !== null)
    if (!applicable.length) return null
    const dominant = applicable.flatMap((meal) => {
      const limit = getFoodEnergyShareLimit(meal.items.length)!
      const mealEnergy = meal.totals.caloriesKcal
      return meal.items
        .filter(
          (item) => mealEnergy > 0 && item.totals.caloriesKcal / mealEnergy > limit + MEAL_SHARE_ROUNDING_TOLERANCE,
        )
        .map((item) => ({ item, meal, share: item.totals.caloriesKcal / mealEnergy, limit }))
    })
    return dominant.length
      ? {
          code: 'food_energy_share',
          status: 'fail',
          message: `One food dominates its meal: ${dominant.map(({ item, meal, share, limit }) => `${item.foodName} provides ${Math.round(share * 100)}% of ${meal.title ?? meal.mealType} (limit ${Math.round(limit * 100)}%)`).join('; ')}`,
          affectedItemIds: dominant.map(({ item }) => item.mealPlanItemId),
        }
      : { code: 'food_energy_share', status: 'pass', message: "No single food provides too much of its meal's energy" }
  }

  private addMacroCheck(checks: ValidationCheck[], code: string, label: string, actual: number, target: number | null) {
    if (target !== null) checks.push(this.rangeCheck(code, label, actual, target, MACRONUTRIENT_TOLERANCE, 'g'))
  }

  private rangeCheck(
    code: string,
    label: string,
    actual: number,
    target: number,
    tolerance: number,
    unit: string,
  ): ValidationCheck {
    const minimum = target * (1 - tolerance)
    const maximum = target * (1 + tolerance)
    const passed =
      actual >= minimum - VALIDATION_ROUNDING_TOLERANCE && actual <= maximum + VALIDATION_ROUNDING_TOLERANCE
    return {
      code,
      status: passed ? 'pass' : 'fail',
      message: `${label} is ${passed ? 'within' : 'outside'} the configured range`,
      actual,
      minimum,
      maximum,
      unit,
    }
  }

  private minimumCheck(code: string, label: string, actual: number, minimum: number, unit: string): ValidationCheck {
    const passed = actual >= minimum - VALIDATION_ROUNDING_TOLERANCE
    return {
      code,
      status: passed ? 'pass' : 'fail',
      message: `${label} ${passed ? 'meets' : 'does not meet'} the minimum`,
      actual,
      minimum,
      unit,
    }
  }

  private maximumCheck(code: string, label: string, actual: number, maximum: number, unit: string): ValidationCheck {
    const passed = actual <= maximum + VALIDATION_ROUNDING_TOLERANCE
    return {
      code,
      status: passed ? 'pass' : 'fail',
      message: `${label} is ${passed ? 'within' : 'over'} the limit`,
      actual,
      maximum,
      unit,
    }
  }
}
