import { UnprocessableEntityException, Injectable } from '@nestjs/common'

import { Food } from '../foods/entities/food.entity'

export type NutritionPerGram = {
  foodId: string
  foodName: string
  caloriesKcal: number
  proteinG: number
  carbohydratesG: number
  fatG: number
  fibreG: number
}

const requiredNutrients = [
  ['caloriesKcal', 'calories'],
  ['proteinG', 'protein'],
  ['carbohydratesG', 'carbohydrates'],
  ['fatG', 'fat'],
  ['fibreG', 'fibre'],
] as const

@Injectable()
export class NutritionConversionService {
  toPerGram(food: Food): NutritionPerGram {
    const divisor = this.getReferenceGrams(food)
    this.assertCompleteNutrients(food)

    return {
      foodId: food.id,
      foodName: food.name,
      caloriesKcal: food.caloriesKcal! / divisor,
      proteinG: food.proteinG! / divisor,
      carbohydratesG: food.carbohydratesG! / divisor,
      fatG: food.fatG! / divisor,
      fibreG: food.fibreG! / divisor,
    }
  }

  getReferenceGrams(food: Food): number {
    if (food.nutrientBasis === 'per_100g') return 100

    const unit = food.servingUnit.trim().toLowerCase()
    if (!['g', 'gram', 'grams'].includes(unit) || !Number.isFinite(food.servingSize) || food.servingSize <= 0) {
      throw new UnprocessableEntityException(
        `Food "${food.name}" cannot be converted to per-gram nutrition because its serving size must be a positive value in grams`,
      )
    }

    return food.servingSize
  }

  private assertCompleteNutrients(food: Food) {
    const missing = requiredNutrients
      .filter(([field]) => {
        const value = food[field]
        return value === null || !Number.isFinite(value) || value < 0
      })
      .map(([, label]) => label)

    if (missing.length) {
      throw new UnprocessableEntityException(`Food "${food.name}" has unusable nutrient data: ${missing.join(', ')}`)
    }
  }
}
