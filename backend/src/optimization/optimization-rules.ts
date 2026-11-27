import { MealType } from '../meal-plans/entities/meal-type.enum'

export const ENERGY_TOLERANCE = 0.05
export const MACRONUTRIENT_TOLERANCE = 0.2
export const VALIDATION_ROUNDING_TOLERANCE = 0.01

const DEFAULT_MIN_PORTION_GRAMS = 50
const DEFAULT_MAX_PORTION_GRAMS = 400
const SNACK_MAX_PORTION_GRAMS = 250

export const ENERGY_DENSE_KCAL_PER_100G = 240
export const ENERGY_DENSE_MAX_PORTION_GRAMS = 100
export const ENERGY_DENSE_MIN_PORTION_GRAMS = 25

export const PROTEIN_RICH_G_PER_100G = 10
export const PROTEIN_RICH_MAX_PORTION_GRAMS = 200

export function getPortionBounds(
  mealType: MealType | string,
  kcalPer100g?: number | null,
  proteinPer100g?: number | null,
) {
  let max = mealType === MealType.Snack ? SNACK_MAX_PORTION_GRAMS : DEFAULT_MAX_PORTION_GRAMS
  const energyDense = typeof kcalPer100g === 'number' && kcalPer100g > ENERGY_DENSE_KCAL_PER_100G
  const proteinRich = typeof proteinPer100g === 'number' && proteinPer100g >= PROTEIN_RICH_G_PER_100G
  if (energyDense) max = Math.min(max, ENERGY_DENSE_MAX_PORTION_GRAMS)
  if (proteinRich) max = Math.min(max, PROTEIN_RICH_MAX_PORTION_GRAMS)
  return { min: energyDense ? ENERGY_DENSE_MIN_PORTION_GRAMS : DEFAULT_MIN_PORTION_GRAMS, max }
}

export function kcalPer100g(food: {
  nutrientBasis: string
  servingSize: number
  servingUnit: string
  caloriesKcal: number | null
}) {
  if (food.caloriesKcal === null || !Number.isFinite(food.caloriesKcal)) return null
  if (food.nutrientBasis === 'per_100g') return food.caloriesKcal
  const gramUnit = ['g', 'gram', 'grams'].includes(food.servingUnit.trim().toLowerCase())
  return gramUnit && food.servingSize > 0 ? (food.caloriesKcal / food.servingSize) * 100 : null
}

export function proteinPer100g(food: {
  nutrientBasis: string
  servingSize: number
  servingUnit: string
  proteinG: number | null
}) {
  if (food.proteinG === null || !Number.isFinite(food.proteinG)) return null
  if (food.nutrientBasis === 'per_100g') return food.proteinG
  const gramUnit = ['g', 'gram', 'grams'].includes(food.servingUnit.trim().toLowerCase())
  return gramUnit && food.servingSize > 0 ? (food.proteinG / food.servingSize) * 100 : null
}

const MEAL_ENERGY_WEIGHTS: Record<MealType, number> = {
  [MealType.Breakfast]: 25,
  [MealType.Lunch]: 32,
  [MealType.Dinner]: 33,
  [MealType.Snack]: 10,
}
export const MEAL_SHARE_BAND = 0.1
const MIN_MEAL_SHARE = 0.05
export const MEAL_SHARE_ROUNDING_TOLERANCE = 0.001

export function getMealEnergyShareRanges(meals: Array<{ key: string; mealType: MealType | string }>) {
  const ranges = new Map<string, { min: number; max: number }>()
  if (meals.length < 2) return ranges
  const weightOf = (mealType: MealType | string) =>
    MEAL_ENERGY_WEIGHTS[mealType as MealType] ?? MEAL_ENERGY_WEIGHTS[MealType.Lunch]
  const total = meals.reduce((sum, meal) => sum + weightOf(meal.mealType), 0)
  for (const meal of meals) {
    const share = weightOf(meal.mealType) / total
    ranges.set(meal.key, {
      min: Math.max(MIN_MEAL_SHARE, share - MEAL_SHARE_BAND),
      max: Math.min(1, share + MEAL_SHARE_BAND),
    })
  }
  return ranges
}

export function getPreferredFoodEnergyShare(foodsInMeal: number) {
  if (foodsInMeal >= 3) return 0.6
  if (foodsInMeal === 2) return 0.8
  return null
}

export function getFoodEnergyShareLimit(foodsInMeal: number) {
  if (foodsInMeal >= 3) return 0.75
  if (foodsInMeal === 2) return 0.95
  return null
}
