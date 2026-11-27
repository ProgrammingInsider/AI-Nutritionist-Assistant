import { BadGatewayException, Injectable } from '@nestjs/common'

import { UsdaClient } from '../integrations/usda/usda.client'

import { FoodDataQuality } from './entities/food-data-quality.enum'
import { FoodSource } from './entities/food-source.enum'

export type UsdaNutrient = {
  amount?: number
  value?: number
  nutrient?: { id?: number; number?: string | number; name?: string; unitName?: string }
  nutrientId?: number
  nutrientNumber?: string | number
  nutrientName?: string
  unitName?: string
}

type CoreNutrientKey = 'energy' | 'protein' | 'carbohydrates' | 'fat' | 'fibre'

const CORE_NUTRIENTS: Record<
  CoreNutrientKey,
  { candidates: Array<{ id: number; number: string }>; unit: string; names: string[] }
> = {
  energy: {
    candidates: [
      { id: 1008, number: '208' },
      { id: 2047, number: '957' },
      { id: 2048, number: '958' },
    ],
    unit: 'kcal',
    names: ['energy'],
  },
  protein: { candidates: [{ id: 1003, number: '203' }], unit: 'g', names: ['protein'] },
  carbohydrates: {
    candidates: [
      { id: 1005, number: '205' },
      { id: 1050, number: '205.2' },
    ],
    unit: 'g',
    names: ['carbohydrate, by difference', 'carbohydrate, by summation'],
  },
  fat: {
    candidates: [
      { id: 1004, number: '204' },
      { id: 1085, number: '298' },
    ],
    unit: 'g',
    names: ['total lipid (fat)', 'total fat'],
  },
  fibre: {
    candidates: [{ id: 1079, number: '291' }],
    unit: 'g',
    names: ['fiber, total dietary', 'fibre, total dietary'],
  },
}

const CORE_NUTRIENT_IDS = new Set(
  Object.values(CORE_NUTRIENTS).flatMap((spec) => spec.candidates.map((candidate) => candidate.id)),
)
const CORE_NUTRIENT_NUMBERS = new Set(
  Object.values(CORE_NUTRIENTS).flatMap((spec) => spec.candidates.map((candidate) => candidate.number)),
)

const nutrientId = (item: UsdaNutrient) => item.nutrient?.id ?? item.nutrientId
const nutrientNumber = (item: UsdaNutrient) => String(item.nutrient?.number ?? item.nutrientNumber ?? '')
const nutrientName = (item: UsdaNutrient) => String(item.nutrient?.name ?? item.nutrientName ?? '').toLowerCase()
const nutrientUnit = (item: UsdaNutrient) => String(item.nutrient?.unitName ?? item.unitName ?? '').toLowerCase()
const nutrientAmount = (item: UsdaNutrient) => {
  const value = item.amount ?? item.value
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export function findCoreNutrient(nutrients: UsdaNutrient[], key: CoreNutrientKey): number | null {
  const spec = CORE_NUTRIENTS[key]
  const usable = (item: UsdaNutrient) => {
    const unit = nutrientUnit(item)
    return nutrientAmount(item) !== null && (!unit || unit === spec.unit)
  }
  for (const candidate of spec.candidates) {
    const match = nutrients.find(
      (item) => usable(item) && (nutrientId(item) === candidate.id || nutrientNumber(item) === candidate.number),
    )
    if (match) return nutrientAmount(match)
  }
  const byName = nutrients.find(
    (item) => usable(item) && spec.names.some((name) => nutrientName(item).startsWith(name)),
  )
  return byName ? nutrientAmount(byName) : null
}

type UsdaFoodDetails = Record<string, unknown> & {
  fdcId?: number
  description?: string
  additionalDescriptions?: string
  brandOwner?: string
  brandName?: string
  servingSize?: number
  servingSizeUnit?: string
  foodNutrients?: UsdaNutrient[]
}

export type UsdaFoodDraft = {
  name: string
  description: string | null
  brand: string | null
  servingSize: number
  servingUnit: string
  nutrientBasis: 'per_serving' | 'per_100g'
  caloriesKcal: number | null
  proteinG: number | null
  carbohydratesG: number | null
  fatG: number | null
  fibreG: number | null
  micronutrients: Record<string, number | null> | null
  source: FoodSource.Usda
  sourceId: string
  sourcePayload: Record<string, unknown>
  dataQuality: FoodDataQuality
}

@Injectable()
export class UsdaFoodsService {
  constructor(private readonly usda: UsdaClient) {}

  async search(query: string, pageSize = 10) {
    const response = await this.usda.getJson<Record<string, unknown>>('/foods/search', {
      query: query.trim(),
      pageSize: String(pageSize),
    })
    const foods = Array.isArray(response.foods) ? response.foods : []
    return foods.map((food) => {
      const item = food as Record<string, unknown>
      return {
        fdcId: item.fdcId,
        description: item.description,
        brand: item.brandOwner ?? item.brandName ?? null,
        dataType: item.dataType ?? null,
      }
    })
  }

  async getDraft(fdcId: number): Promise<UsdaFoodDraft> {
    const details = await this.usda.getJson<UsdaFoodDetails>(`/food/${fdcId}`)
    if (!details.fdcId || !details.description) {
      throw new BadGatewayException('USDA returned an incomplete food record')
    }

    const nutrients = Array.isArray(details.foodNutrients) ? details.foodNutrients : []
    const caloriesKcal = findCoreNutrient(nutrients, 'energy')
    const proteinG = findCoreNutrient(nutrients, 'protein')
    const carbohydratesG = findCoreNutrient(nutrients, 'carbohydrates')
    const fatG = findCoreNutrient(nutrients, 'fat')
    const fibreG = findCoreNutrient(nutrients, 'fibre')
    const coreValues = [caloriesKcal, proteinG, carbohydratesG, fatG, fibreG]

    return {
      name: details.description.trim(),
      description: typeof details.additionalDescriptions === 'string' ? details.additionalDescriptions : null,
      brand: this.stringOrNull(details.brandOwner) ?? this.stringOrNull(details.brandName),
      servingSize: this.positiveNumberOrDefault(details.servingSize, 100),
      servingUnit: this.stringOrNull(details.servingSizeUnit)?.toLowerCase() ?? 'g',
      nutrientBasis: 'per_100g',
      caloriesKcal,
      proteinG,
      carbohydratesG,
      fatG,
      fibreG,
      micronutrients: this.extractMicronutrients(nutrients),
      source: FoodSource.Usda,
      sourceId: String(details.fdcId),
      sourcePayload: details,
      dataQuality: coreValues.every((value) => value !== null) ? FoodDataQuality.Complete : FoodDataQuality.Partial,
    }
  }

  private extractMicronutrients(nutrients: UsdaNutrient[]) {
    const micronutrients: Record<string, number | null> = {}
    for (const item of nutrients) {
      const id = nutrientId(item)
      const name = item.nutrient?.name ?? item.nutrientName
      const unit = item.nutrient?.unitName ?? item.unitName
      const amount = nutrientAmount(item)
      if (
        !name ||
        amount === null ||
        (id !== undefined && CORE_NUTRIENT_IDS.has(id)) ||
        CORE_NUTRIENT_NUMBERS.has(nutrientNumber(item))
      )
        continue
      micronutrients[unit ? `${name} (${unit})` : name] = amount
    }
    return Object.keys(micronutrients).length ? micronutrients : null
  }

  private numberOrNull(value: unknown) {
    return typeof value === 'number' && Number.isFinite(value) ? value : null
  }

  private positiveNumberOrDefault(value: unknown, fallback: number) {
    const number = this.numberOrNull(value)
    return number !== null && number > 0 ? number : fallback
  }

  private stringOrNull(value: unknown) {
    return typeof value === 'string' && value.trim() ? value.trim() : null
  }
}
