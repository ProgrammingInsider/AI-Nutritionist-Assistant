import { Injectable, UnprocessableEntityException } from '@nestjs/common'

import { Food } from '../foods/entities/food.entity'
import { MealPlanItem } from '../meal-plans/entities/meal-plan-item.entity'
import { MealPlan } from '../meal-plans/entities/meal-plan.entity'
import { NutritionConversionService } from './nutrition-conversion.service'

export type NutritionTotals = {
  caloriesKcal: number
  proteinG: number
  carbohydratesG: number
  fatG: number
  fibreG: number
}

type CostSummary = {
  estimatedCost: number | null
  currency: string | null
  isComplete: boolean
  missingFoodIds: string[]
}

export type CalculatedPlanNutrition = {
  mealPlanId: string
  targets: {
    dailyEnergyKcal: number
    dailyProteinG: number | null
    dailyCarbohydratesG: number | null
    dailyFatG: number | null
    dailyFibreG: number | null
    dailyBudget: number | null
    currency: string | null
  }
  days: Array<{
    dayNumber: number
    plannedDate: string | null
    totals: NutritionTotals
    cost: CostSummary
    meals: Array<{
      mealId: string
      mealType: string
      title: string | null
      totals: NutritionTotals
      cost: CostSummary
      items: Array<{
        mealPlanItemId: string
        foodId: string
        foodName: string
        portionQuantity: number
        portionUnit: 'g'
        totals: NutritionTotals
        estimatedCost: number | null
      }>
    }>
  }>
  planTotals: NutritionTotals
  planCost: CostSummary
}

@Injectable()
export class PlanNutritionCalculatorService {
  constructor(private readonly conversion: NutritionConversionService) {}

  calculate(plan: MealPlan): CalculatedPlanNutrition {
    const expectedCurrency = plan.currency?.toUpperCase() ?? null
    const days = [...plan.days]
      .sort((left, right) => left.dayNumber - right.dayNumber)
      .map((day) => {
        const meals = [...day.meals]
          .sort((left, right) => left.sortOrder - right.sortOrder)
          .map((meal) => {
            const items = meal.items.map((item) => this.calculateItem(item, expectedCurrency))
            return {
              mealId: meal.id,
              mealType: meal.mealType,
              title: meal.title,
              totals: this.sumTotals(items.map((item) => item.totals)),
              cost: this.costSummary(items, expectedCurrency),
              items,
            }
          })
        return {
          dayNumber: day.dayNumber,
          plannedDate: day.plannedDate,
          totals: this.sumTotals(meals.map((meal) => meal.totals)),
          cost: this.costSummary(
            meals.flatMap((meal) => meal.items),
            expectedCurrency,
          ),
          meals,
        }
      })

    const allItems = days.flatMap((day) => day.meals.flatMap((meal) => meal.items))
    return {
      mealPlanId: plan.id,
      targets: {
        dailyEnergyKcal: plan.dailyEnergyKcal,
        dailyProteinG: plan.dailyProteinG,
        dailyCarbohydratesG: plan.dailyCarbohydratesG,
        dailyFatG: plan.dailyFatG,
        dailyFibreG: plan.dailyFibreG,
        dailyBudget: plan.dailyBudget,
        currency: expectedCurrency,
      },
      days,
      planTotals: this.sumTotals(days.map((day) => day.totals)),
      planCost: this.costSummary(allItems, expectedCurrency),
    }
  }

  private calculateItem(item: MealPlanItem, expectedCurrency: string | null) {
    if (item.portionQuantity === null || item.portionUnit !== 'g') {
      throw new UnprocessableEntityException(
        `Meal-plan item "${item.id}" has no usable gram portion. Optimize the draft before calculating totals.`,
      )
    }
    if (!Number.isFinite(item.portionQuantity) || item.portionQuantity <= 0) {
      throw new UnprocessableEntityException(`Meal-plan item "${item.id}" has an invalid portion`)
    }

    const nutrients = this.conversion.toPerGram(item.food)
    return {
      mealPlanItemId: item.id,
      foodId: item.food.id,
      foodName: item.food.name,
      portionQuantity: item.portionQuantity,
      portionUnit: 'g' as const,
      totals: this.roundTotals({
        caloriesKcal: nutrients.caloriesKcal * item.portionQuantity,
        proteinG: nutrients.proteinG * item.portionQuantity,
        carbohydratesG: nutrients.carbohydratesG * item.portionQuantity,
        fatG: nutrients.fatG * item.portionQuantity,
        fibreG: nutrients.fibreG * item.portionQuantity,
      }),
      estimatedCost: this.calculateItemCost(item.food, item.portionQuantity, expectedCurrency),
    }
  }

  private calculateItemCost(food: Food, grams: number, expectedCurrency: string | null) {
    if (
      !expectedCurrency ||
      food.estimatedPrice === null ||
      !Number.isFinite(food.estimatedPrice) ||
      food.currency?.toUpperCase() !== expectedCurrency
    ) {
      return null
    }
    return this.round(food.estimatedPrice * (grams / this.conversion.getReferenceGrams(food)))
  }

  private sumTotals(totals: NutritionTotals[]) {
    return this.roundTotals(
      totals.reduce(
        (sum, item) => ({
          caloriesKcal: sum.caloriesKcal + item.caloriesKcal,
          proteinG: sum.proteinG + item.proteinG,
          carbohydratesG: sum.carbohydratesG + item.carbohydratesG,
          fatG: sum.fatG + item.fatG,
          fibreG: sum.fibreG + item.fibreG,
        }),
        { caloriesKcal: 0, proteinG: 0, carbohydratesG: 0, fatG: 0, fibreG: 0 },
      ),
    )
  }

  private costSummary(
    items: Array<{ foodId: string; estimatedCost: number | null }>,
    currency: string | null,
  ): CostSummary {
    const missingFoodIds = [...new Set(items.filter((item) => item.estimatedCost === null).map((item) => item.foodId))]
    return {
      estimatedCost: missingFoodIds.length
        ? null
        : this.round(items.reduce((sum, item) => sum + item.estimatedCost!, 0)),
      currency: missingFoodIds.length ? null : currency,
      isComplete: missingFoodIds.length === 0,
      missingFoodIds,
    }
  }

  private roundTotals(totals: NutritionTotals): NutritionTotals {
    return {
      caloriesKcal: this.round(totals.caloriesKcal),
      proteinG: this.round(totals.proteinG),
      carbohydratesG: this.round(totals.carbohydratesG),
      fatG: this.round(totals.fatG),
      fibreG: this.round(totals.fibreG),
    }
  }

  private round(value: number) {
    return Math.round(value * 100) / 100
  }
}
