import { Injectable, ServiceUnavailableException, UnprocessableEntityException } from '@nestjs/common'

import { Food } from '../foods/entities/food.entity'
import { MealType } from '../meal-plans/entities/meal-type.enum'
import { NutritionConversionService } from './nutrition-conversion.service'
import {
  ENERGY_TOLERANCE,
  getFoodEnergyShareLimit,
  getPreferredFoodEnergyShare,
  getMealEnergyShareRanges,
  getPortionBounds,
  MACRONUTRIENT_TOLERANCE,
  VALIDATION_ROUNDING_TOLERANCE,
} from './optimization-rules'

type SolverMealItem = {
  id: string
  mealType: MealType
  mealKey?: string
  food: Food
}

export type DailyPortionTargets = {
  energyKcal: number
  proteinG: number | null
  carbohydratesG: number | null
  fatG: number | null
  fibreG: number | null
  budget: number | null
  currency: string | null
}

export type PortionSolution = {
  itemId: string
  portionQuantity: number
  portionUnit: 'g'
}

type LinearConstraint = {
  min?: number
  max?: number
  equal?: number
}

type LinearProgram = {
  optimize: string
  opType: 'min'
  constraints: Record<string, LinearConstraint>
  variables: Record<string, Record<string, number>>
}

type LinearProgramSolution = {
  feasible?: boolean
  [variable: string]: boolean | number | undefined
}

const nutritionalConstraints = ['energy', 'protein', 'carbohydrates', 'fat', 'fibre', 'budget'] as const

const targetWeights = { energy: 20, protein: 2, carbohydrates: 2, fat: 2 } as const
const GRAM_TIE_BREAKER = 1e-6
const TYPICAL_PORTION_WEIGHT = 0.5
const FOOD_SHARE_EXCESS_WEIGHT = 40
const TYPICAL_PORTION_RANGE = { min: 40, max: 200 }

const diagnosableConstraints = [
  {
    key: 'protein',
    label: 'protein target',
    unit: 'g',
    low: 'add higher-protein foods',
    high: 'use fewer high-protein foods',
  },
  {
    key: 'carbohydrates',
    label: 'carbohydrate target',
    unit: 'g',
    low: 'add higher-carbohydrate foods',
    high: 'use fewer high-carbohydrate foods',
  },
  { key: 'fat', label: 'fat target', unit: 'g', low: 'add higher-fat foods', high: 'use fewer high-fat foods' },
  { key: 'fibre', label: 'fibre minimum', unit: 'g', low: 'add higher-fibre foods', high: '' },
  { key: 'budget', label: 'daily budget', unit: '', low: '', high: 'use lower-cost foods' },
] as const

@Injectable()
export class PortionSolverService {
  constructor(private readonly conversion: NutritionConversionService) {}

  solveDay(items: SolverMealItem[], targets: DailyPortionTargets, dayLabel?: string): PortionSolution[] {
    if (!items.length) throw new UnprocessableEntityException('A meal-plan day must contain at least one food item')

    const constraints: LinearProgram['constraints'] = {
      energy: this.range(targets.energyKcal, ENERGY_TOLERANCE),
    }
    this.addMacroRange(constraints, 'protein', targets.proteinG)
    this.addMacroRange(constraints, 'carbohydrates', targets.carbohydratesG)
    this.addMacroRange(constraints, 'fat', targets.fatG)
    if (targets.fibreG !== null) constraints.fibre = { min: targets.fibreG }

    const budgetCanBeApplied = this.canApplyBudget(items, targets)
    if (budgetCanBeApplied) constraints.budget = { max: targets.budget! }

    const variables: LinearProgram['variables'] = {}
    const itemVariables = items.map((item, index) => ({ item, name: `item_${index}` }))
    for (const { item, name } of itemVariables) {
      const nutrients = this.conversion.toPerGram(item.food)
      const bounds = getPortionBounds(item.mealType, nutrients.caloriesKcal * 100, nutrients.proteinG * 100)
      variables[name] = {
        energy: nutrients.caloriesKcal,
        protein: nutrients.proteinG,
        carbohydrates: nutrients.carbohydratesG,
        fat: nutrients.fatG,
        fibre: nutrients.fibreG,
        energy_target: nutrients.caloriesKcal,
        protein_target: nutrients.proteinG,
        carbohydrates_target: nutrients.carbohydratesG,
        fat_target: nutrients.fatG,
        objective: GRAM_TIE_BREAKER,
        [`${name}_min`]: 1,
        [`${name}_max`]: 1,
      }
      constraints[`${name}_min`] = { min: bounds.min }
      constraints[`${name}_max`] = { max: bounds.max }

      if (budgetCanBeApplied) {
        variables[name].budget = this.pricePerGram(item.food)
      }
    }

    const shareKeys = this.addMealEnergyShares(constraints, variables, itemVariables)
    const foodShareKeys = this.addFoodEnergyShares(constraints, variables, itemVariables, targets.energyKcal)
    this.addTargetDeviation(variables, constraints, targets)
    this.addTypicalPortions(variables, constraints, itemVariables, targets.energyKcal)
    const checkedKeys = [...nutritionalConstraints, ...shareKeys, ...foodShareKeys]

    const solver = this.getSolver()
    let result = solver.Solve({
      optimize: 'objective',
      opType: 'min',
      constraints,
      variables,
    } satisfies LinearProgram) as LinearProgramSolution
    if (!result.feasible) {
      const prefix = dayLabel ? `${dayLabel}: ` : ''
      throw new UnprocessableEntityException(
        `${prefix}${
          this.diagnoseInfeasibility(solver, constraints, variables, targets.currency, shareKeys, foodShareKeys) ??
          'No feasible portions were found for this day within the configured nutrition targets and portion bounds'
        }`,
      )
    }

    if (!this.roundedPortionsMeetTargets(result, variables, constraints, checkedKeys)) {
      const buffered = Object.fromEntries(Object.entries(constraints).map(([key, value]) => [key, { ...value }]))
      const bufferedKeys = new Set<string>()
      let repaired = false
      for (let round = 0; round < 4 && !repaired; round += 1) {
        const failing = this.roundingFailures(result, variables, constraints, checkedKeys).filter(
          (key) => !bufferedKeys.has(key),
        )
        const toBuffer = failing.length ? failing : checkedKeys.filter((key) => !bufferedKeys.has(key))
        if (!toBuffer.length) break
        for (const key of toBuffer) {
          this.applyRoundingMargin(buffered[key], variables, key)
          bufferedKeys.add(key)
        }
        const next = solver.Solve({
          optimize: 'objective',
          opType: 'min',
          constraints: buffered,
          variables,
        } satisfies LinearProgram) as LinearProgramSolution
        if (!next.feasible) break
        result = next
        repaired = this.roundedPortionsMeetTargets(result, variables, constraints, checkedKeys)
      }
      if (!repaired) {
        const prefix = dayLabel ? `${dayLabel}: ` : ''
        throw new UnprocessableEntityException(
          `${prefix}No feasible rounded portions were found within the configured nutrition targets and portion bounds`,
        )
      }
    }

    return itemVariables.map(({ item, name }) => {
      const grams = result[name]
      if (typeof grams !== 'number' || !Number.isFinite(grams) || grams <= 0) {
        throw new UnprocessableEntityException('The portion solver returned an invalid portion')
      }
      return { itemId: item.id, portionQuantity: this.roundGrams(grams), portionUnit: 'g' }
    })
  }

  private diagnoseInfeasibility(
    solver: { Solve(model: unknown): unknown },
    constraints: LinearProgram['constraints'],
    variables: LinearProgram['variables'],
    currency: string | null,
    shareKeys: string[] = [],
    foodShareKeys: string[] = [],
  ) {
    if (!shareKeys.length && !foodShareKeys.length && !diagnosableConstraints.some((spec) => constraints[spec.key]))
      return null
    const blocking: string[] = []
    if (shareKeys.length) {
      const withoutShares = Object.fromEntries(Object.entries(constraints).filter(([key]) => !shareKeys.includes(key)))
      const result = solver.Solve({
        optimize: 'objective',
        opType: 'min',
        constraints: withoutShares,
        variables,
      } satisfies LinearProgram) as LinearProgramSolution
      if (result.feasible) {
        blocking.push(
          'the energy split between meals (each meal within its share of the day) cannot be met with the selected foods; give every meal enough energy-providing foods',
        )
      }
    }
    if (foodShareKeys.length) {
      const withoutFoodShares = Object.fromEntries(
        Object.entries(constraints).filter(([key]) => !foodShareKeys.includes(key)),
      )
      const result = solver.Solve({
        optimize: 'objective',
        opType: 'min',
        constraints: withoutFoodShares,
        variables,
      } satisfies LinearProgram) as LinearProgramSolution
      if (result.feasible) {
        blocking.push(
          "one food would have to provide most of a meal's energy; combine foods with more similar energy in each meal",
        )
      }
    }
    for (const spec of diagnosableConstraints) {
      const limit = constraints[spec.key]
      if (!limit) continue
      const relaxed = Object.fromEntries(Object.entries(constraints).filter(([key]) => key !== spec.key))
      const result = solver.Solve({
        optimize: 'objective',
        opType: 'min',
        constraints: relaxed,
        variables,
      } satisfies LinearProgram) as LinearProgramSolution
      if (!result.feasible) continue
      const achieved = Object.entries(variables).reduce((sum, [name, coefficients]) => {
        const grams = result[name]
        return sum + (typeof grams === 'number' ? (coefficients[spec.key] ?? 0) * grams : 0)
      }, 0)
      const tooLow = limit.min !== undefined && achieved < limit.min
      const unit = spec.key === 'budget' ? ` ${currency ?? ''}`.trimEnd() : ` ${spec.unit}`
      const range =
        limit.min !== undefined && limit.max !== undefined
          ? `${this.formatAmount(limit.min)}–${this.formatAmount(limit.max)}${unit}`
          : limit.min !== undefined
            ? `at least ${this.formatAmount(limit.min)}${unit}`
            : `at most ${this.formatAmount(limit.max!)}${unit}`
      const advice = tooLow ? spec.low : spec.high
      blocking.push(`the ${spec.label} (${range}) cannot be met with the selected foods${advice ? `; ${advice}` : ''}`)
    }
    if (blocking.length === 1) return blocking[0]
    if (blocking.length > 1) return `the selected foods cannot meet these targets together: ${blocking.join(' | ')}`
    return 'the selected foods cannot reach the energy target together with the other targets within the configured portion limits; choose foods with a better nutrient balance'
  }

  private formatAmount(value: number) {
    return String(Math.round(value * 10) / 10)
  }

  private applyRoundingMargin(bound: LinearConstraint | undefined, variables: LinearProgram['variables'], key: string) {
    if (!bound) return
    const coefficients = Object.values(variables)
      .map((item) => Math.abs(item[key] ?? 0))
      .filter((value) => value > 0)
    const margin = coefficients.length ? coefficients.reduce((sum, value) => sum + value * 0.005 + 0.005, 0) + 0.01 : 0
    if (bound.min !== undefined) bound.min += margin
    if (bound.max !== undefined) bound.max -= margin
  }

  private roundingFailures(
    result: LinearProgramSolution,
    variables: LinearProgram['variables'],
    constraints: LinearProgram['constraints'],
    checkedKeys: readonly string[],
  ) {
    const entries = Object.entries(variables).filter(([name]) => name.startsWith('item_'))
    if (entries.some(([name]) => typeof result[name] !== 'number' || !Number.isFinite(result[name])))
      return [...checkedKeys]
    return checkedKeys.filter((key) => {
      const limit = constraints[key]
      if (!limit) return false
      const actual = this.roundGrams(
        entries.reduce(
          (sum, [name, coefficients]) =>
            sum + this.roundGrams((coefficients[key] ?? 0) * this.roundGrams(result[name] as number)),
          0,
        ),
      )
      return (
        (limit.min !== undefined && actual < limit.min - VALIDATION_ROUNDING_TOLERANCE) ||
        (limit.max !== undefined && actual > limit.max + VALIDATION_ROUNDING_TOLERANCE)
      )
    })
  }

  private roundedPortionsMeetTargets(
    result: LinearProgramSolution,
    variables: LinearProgram['variables'],
    constraints: LinearProgram['constraints'],
    checkedKeys: readonly string[],
  ) {
    const entries = Object.entries(variables).filter(([name]) => name.startsWith('item_'))
    if (
      entries.some(
        ([name]) => typeof result[name] !== 'number' || !Number.isFinite(result[name]) || (result[name] as number) <= 0,
      )
    )
      return false
    return checkedKeys.every((key) => {
      const limit = constraints[key]
      if (!limit) return true
      const actual = this.roundGrams(
        entries.reduce(
          (sum, [name, coefficients]) =>
            sum + this.roundGrams((coefficients[key] ?? 0) * this.roundGrams(result[name] as number)),
          0,
        ),
      )
      return (
        (limit.min === undefined || actual >= limit.min - VALIDATION_ROUNDING_TOLERANCE) &&
        (limit.max === undefined || actual <= limit.max + VALIDATION_ROUNDING_TOLERANCE)
      )
    })
  }

  private addMealEnergyShares(
    constraints: LinearProgram['constraints'],
    variables: LinearProgram['variables'],
    itemVariables: Array<{ item: SolverMealItem; name: string }>,
  ) {
    const meals = [
      ...new Map(
        itemVariables.map(({ item }) => [
          item.mealKey ?? item.mealType,
          { key: item.mealKey ?? item.mealType, mealType: item.mealType },
        ]),
      ).values(),
    ]
    const ranges = getMealEnergyShareRanges(meals)
    const keys: string[] = []
    let index = 0
    for (const [mealKey, range] of ranges) {
      const minKey = `meal_${index}_share_min`
      const maxKey = `meal_${index}_share_max`
      index += 1
      for (const { item, name } of itemVariables) {
        const kcal = variables[name].energy
        const inMeal = (item.mealKey ?? item.mealType) === mealKey
        variables[name][minKey] = inMeal ? kcal * (1 - range.min) : -kcal * range.min
        variables[name][maxKey] = inMeal ? kcal * (1 - range.max) : -kcal * range.max
      }
      constraints[minKey] = { min: 0 }
      constraints[maxKey] = { max: 0 }
      keys.push(minKey, maxKey)
    }
    return keys
  }

  private addFoodEnergyShares(
    constraints: LinearProgram['constraints'],
    variables: LinearProgram['variables'],
    itemVariables: Array<{ item: SolverMealItem; name: string }>,
    energyKcal: number,
  ) {
    const mealKeyOf = (item: SolverMealItem) => item.mealKey ?? item.mealType
    const keys: string[] = []
    for (const { item, name } of itemVariables) {
      const mealItems = itemVariables.filter((other) => mealKeyOf(other.item) === mealKeyOf(item))
      const setShare = (key: string, share: number) => {
        for (const other of mealItems) {
          const kcal = variables[other.name].energy
          variables[other.name][key] = other.name === name ? kcal * (1 - share) : -kcal * share
        }
        constraints[key] = { max: 0 }
      }
      const preferred = getPreferredFoodEnergyShare(mealItems.length)
      if (preferred !== null) {
        const key = `${name}_food_share_soft`
        setShare(key, preferred)
        variables[`dev_${name}_food_share_excess`] = { [key]: -1, objective: FOOD_SHARE_EXCESS_WEIGHT / energyKcal }
      }
      const limit = getFoodEnergyShareLimit(mealItems.length)
      if (limit !== null) {
        const key = `${name}_food_share_max`
        setShare(key, limit)
        keys.push(key)
      }
    }
    return keys
  }

  private addTypicalPortions(
    variables: LinearProgram['variables'],
    constraints: LinearProgram['constraints'],
    itemVariables: Array<{ item: SolverMealItem; name: string }>,
    energyKcal: number,
  ) {
    const mealKeyOf = (item: SolverMealItem) => item.mealKey ?? item.mealType
    const meals = [
      ...new Map(
        itemVariables.map(({ item }) => [mealKeyOf(item), { key: mealKeyOf(item), mealType: item.mealType }]),
      ).values(),
    ]
    const ranges = getMealEnergyShareRanges(meals)
    const itemsPerMeal = new Map<string, number>()
    for (const { item } of itemVariables)
      itemsPerMeal.set(mealKeyOf(item), (itemsPerMeal.get(mealKeyOf(item)) ?? 0) + 1)

    for (const { item, name } of itemVariables) {
      const kcalPerGram = variables[name].energy
      if (!(kcalPerGram > 0)) continue
      const range = ranges.get(mealKeyOf(item))
      const mealShare = range ? (range.min + range.max) / 2 : 1 / meals.length
      const bounds = { min: constraints[`${name}_min`].min!, max: constraints[`${name}_max`].max! }
      const equalShareGrams = (mealShare * energyKcal) / itemsPerMeal.get(mealKeyOf(item))! / kcalPerGram
      const typical = Math.min(TYPICAL_PORTION_RANGE.max, Math.max(TYPICAL_PORTION_RANGE.min, equalShareGrams))
      const reference = Math.min(bounds.max, Math.max(bounds.min, typical))
      const key = `dev_${name}_typical`
      const weight = TYPICAL_PORTION_WEIGHT / reference
      variables[name][key] = 1
      constraints[key] = { equal: reference }
      variables[`dev_${name}_over`] = { [key]: -1, objective: weight }
      variables[`dev_${name}_under`] = { [key]: 1, objective: weight }
    }
  }

  private addTargetDeviation(
    variables: LinearProgram['variables'],
    constraints: LinearProgram['constraints'],
    targets: DailyPortionTargets,
  ) {
    const goals: Array<[keyof typeof targetWeights, number | null]> = [
      ['energy', targets.energyKcal],
      ['protein', targets.proteinG],
      ['carbohydrates', targets.carbohydratesG],
      ['fat', targets.fatG],
    ]
    for (const [key, target] of goals) {
      const constraintKey = `${key}_target`
      if (target === null || target <= 0) {
        for (const coefficients of Object.values(variables)) delete coefficients[constraintKey]
        continue
      }
      const weight = targetWeights[key] / target
      constraints[constraintKey] = { equal: target }
      variables[`${key}_over`] = { [constraintKey]: -1, objective: weight }
      variables[`${key}_under`] = { [constraintKey]: 1, objective: weight }
    }
  }

  private addMacroRange(constraints: Record<string, LinearConstraint>, name: string, target: number | null) {
    if (target !== null) constraints[name] = this.range(target, MACRONUTRIENT_TOLERANCE)
  }

  private range(target: number, tolerance: number): LinearConstraint {
    return { min: target * (1 - tolerance), max: target * (1 + tolerance) }
  }

  private canApplyBudget(items: SolverMealItem[], targets: DailyPortionTargets) {
    if (targets.budget === null || !targets.currency) return false
    const currency = targets.currency.toUpperCase()
    return items.every((item) => {
      const price = item.food.estimatedPrice
      return price !== null && Number.isFinite(price) && price >= 0 && item.food.currency?.toUpperCase() === currency
    })
  }

  private pricePerGram(food: Food) {
    const divisor = food.nutrientBasis === 'per_100g' ? 100 : food.servingSize
    return food.estimatedPrice! / divisor
  }

  private roundGrams(value: number) {
    return Math.round(value * 100) / 100
  }

  private getSolver(): { Solve(model: unknown): unknown } {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      return require('javascript-lp-solver') as { Solve(model: unknown): unknown }
    } catch {
      throw new ServiceUnavailableException(
        'The portion solver dependency is unavailable. Run npm install before optimizing a draft.',
      )
    }
  }
}
