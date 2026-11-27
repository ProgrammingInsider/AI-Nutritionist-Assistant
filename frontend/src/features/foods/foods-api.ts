import { apiRequest } from '../../lib/api-client'

export type FoodSummary = {
  id: string
  name: string
  brand: string | null
  servingSize: number
  servingUnit: string
  nutrientBasis: 'per_serving' | 'per_100g'
  caloriesKcal: number | null
  proteinG: number | null
  carbohydratesG: number | null
  fatG: number | null
  source: string
}

export function getFoods(search?: string) {
  return apiRequest<FoodSummary[]>('/foods', { params: search ? { search } : undefined })
}

export type FoodDetail = FoodSummary & {
  description: string | null
  fibreG: number | null
  dietaryTags: string[]
  estimatedPrice: number | null
  currency: string | null
  dataQuality: string
  sourceId: string | null
}

export function getFood(foodId: string) {
  return apiRequest<FoodDetail>(`/foods/${encodeURIComponent(foodId)}`)
}

export type FoodInput = {
  name: string
  description?: string | null
  brand?: string | null
  servingSize: number
  servingUnit: string
  nutrientBasis: 'per_serving' | 'per_100g'
  caloriesKcal?: number | null
  proteinG?: number | null
  carbohydratesG?: number | null
  fatG?: number | null
  fibreG?: number | null
  dietaryTags?: string[]
  estimatedPrice?: number | null
  currency?: string | null
}

export type UsdaSearchResult = { fdcId: number; description: string; brand: string | null; dataType: string | null }
export type UsdaDraft = Omit<FoodDetail, 'id' | 'dietaryTags' | 'estimatedPrice' | 'currency'>
export type UsdaImportInput = { dietaryTags?: string[]; estimatedPrice?: number; currency?: string }

export const createFood = (input: FoodInput) => apiRequest<FoodDetail>('/foods', { method: 'POST', data: input })
export const updateFood = (id: string, input: FoodInput) =>
  apiRequest<FoodDetail>(`/foods/${encodeURIComponent(id)}`, { method: 'PATCH', data: input })
export const searchUsda = (query: string) => apiRequest<UsdaSearchResult[]>('/foods/usda/search', { params: { query } })
export const getUsdaDraft = (id: number) => apiRequest<UsdaDraft>(`/foods/usda/${id}/draft`)
export const importUsda = (id: number, input: UsdaImportInput) =>
  apiRequest<FoodDetail>(`/foods/usda/${id}/import`, { method: 'POST', data: input })
