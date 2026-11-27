import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { CreateFoodDto } from './dto/create-food.dto'
import { ImportUsdaFoodDto } from './dto/import-usda-food.dto'
import { UpdateFoodDto } from './dto/update-food.dto'
import { FoodDataQuality } from './entities/food-data-quality.enum'
import { Food } from './entities/food.entity'
import { FoodSource } from './entities/food-source.enum'
import type { UsdaFoodDraft } from './usda-foods.service'

@Injectable()
export class FoodsService {
  constructor(@InjectRepository(Food) private readonly foods: Repository<Food>) {}

  async create(input: CreateFoodDto) {
    const normalized = this.normalize(input)
    await this.assertManualFoodDoesNotExist(normalized.name, normalized.brand)
    return this.foods.save(this.foods.create(normalized))
  }

  async findAll(search?: string, tag?: string) {
    const query = this.foods.createQueryBuilder('food').orderBy('food.name', 'ASC')
    const searchTerm = search?.trim()
    if (searchTerm) {
      query.andWhere('(food.name ILIKE :term OR food.description ILIKE :term OR food.brand ILIKE :term)', {
        term: `%${searchTerm}%`,
      })
    }
    const normalizedTag = tag?.trim().toLowerCase()
    if (normalizedTag) query.andWhere(':tag = ANY(food.dietary_tags)', { tag: normalizedTag })
    return query.getMany()
  }

  async findOne(id: string) {
    const food = await this.foods.findOneBy({ id })
    if (!food) throw new NotFoundException('Food not found')
    return food
  }

  async update(id: string, input: UpdateFoodDto) {
    const existing = await this.findOne(id)
    const normalized = this.normalize({ ...existing, ...input })
    if (normalized.name !== existing.name || normalized.brand !== existing.brand) {
      await this.assertManualFoodDoesNotExist(normalized.name, normalized.brand, id)
    }
    Object.assign(existing, normalized)
    return this.foods.save(existing)
  }

  async importUsda(draft: UsdaFoodDraft, additions: ImportUsdaFoodDto) {
    const exists = await this.foods
      .createQueryBuilder('food')
      .where('food.source = :source', { source: FoodSource.Usda })
      .andWhere('food.source_id = :sourceId', { sourceId: draft.sourceId })
      .getExists()
    if (exists) throw new ConflictException('This USDA food has already been imported')

    return this.foods.save(
      this.foods.create({
        ...draft,
        dietaryTags: this.normalizeTags(additions.dietaryTags),
        estimatedPrice: additions.estimatedPrice ?? null,
        currency: additions.currency?.trim().toUpperCase() || null,
      }),
    )
  }

  private async assertManualFoodDoesNotExist(name: string, brand: string | null, exceptId?: string) {
    const query = this.foods
      .createQueryBuilder('food')
      .where('food.source = :source', { source: FoodSource.Manual })
      .andWhere('LOWER(food.name) = LOWER(:name)', { name })
      .andWhere("COALESCE(LOWER(food.brand), '') = COALESCE(LOWER(:brand), '')", { brand: brand ?? '' })
    if (exceptId) query.andWhere('food.id != :exceptId', { exceptId })
    if (await query.getExists()) throw new ConflictException('A matching manual food already exists')
  }

  private normalize(input: CreateFoodDto | Food) {
    const nutrients = [input.caloriesKcal, input.proteinG, input.carbohydratesG, input.fatG, input.fibreG]
    const isExistingFood = 'source' in input
    return {
      name: input.name.trim(),
      description: input.description?.trim() || null,
      brand: input.brand?.trim() || null,
      servingSize: input.servingSize,
      servingUnit: input.servingUnit.trim().toLowerCase(),
      nutrientBasis: input.nutrientBasis,
      caloriesKcal: input.caloriesKcal ?? null,
      proteinG: input.proteinG ?? null,
      carbohydratesG: input.carbohydratesG ?? null,
      fatG: input.fatG ?? null,
      fibreG: input.fibreG ?? null,
      micronutrients: input.micronutrients ?? null,
      dietaryTags: this.normalizeTags(input.dietaryTags),
      estimatedPrice: input.estimatedPrice ?? null,
      currency: input.currency?.trim().toUpperCase() || null,
      source: isExistingFood ? input.source : FoodSource.Manual,
      sourceId: isExistingFood ? input.sourceId : null,
      sourcePayload: isExistingFood ? input.sourcePayload : null,
      dataQuality: nutrients.every((value) => value !== null && value !== undefined)
        ? FoodDataQuality.Complete
        : FoodDataQuality.Partial,
    }
  }

  private normalizeTags(tags?: string[]) {
    return [...new Set((tags ?? []).map((tag) => tag.trim().toLowerCase()).filter(Boolean))]
  }
}
