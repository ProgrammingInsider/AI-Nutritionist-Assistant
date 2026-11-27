import { Injectable, NotFoundException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { FoodDataQuality } from '../foods/entities/food-data-quality.enum'
import { Food } from '../foods/entities/food.entity'
import { NutritionConversionService } from '../optimization/nutrition-conversion.service'
import { PatientProfile } from '../patients/entities/patient-profile.entity'

export type MealPlanGenerationContext = {
  patient: {
    profileId: string
    goals: string[]
    activityLevel: string | null
    allergies: string[]
    prohibitedFoods: string[]
    dietaryRestrictions: string[]
    preferences: string[]
    weeklyBudget: number | null
    mealsPerDay: number | null
  }
  eligibleFoods: Array<{
    id: string
    name: string
    description: string | null
    servingUnit: string
    dietaryTags: string[]
    estimatedPrice: number | null
    currency: string | null
    per100g: { kcal: number; proteinG: number; carbohydratesG: number; fatG: number; fibreG: number }
    costPer100kcal: number | null
  }>
}

const round1 = (value: number) => Math.round(value * 10) / 10

@Injectable()
export class MealPlanContextService {
  constructor(
    @InjectRepository(PatientProfile) private readonly profiles: Repository<PatientProfile>,
    @InjectRepository(Food) private readonly foods: Repository<Food>,
    private readonly conversion: NutritionConversionService,
  ) {}

  async buildForNutritionist(patientProfileId: string, nutritionistId: string): Promise<MealPlanGenerationContext> {
    const profile = await this.profiles
      .createQueryBuilder('profile')
      .leftJoinAndSelect('profile.nutritionist', 'nutritionist')
      .where('profile.id = :patientProfileId', { patientProfileId })
      .andWhere('profile.nutritionist_id = :nutritionistId', { nutritionistId })
      .getOne()

    if (!profile) throw new NotFoundException('Patient not found')

    const foods = await this.foods.find({
      where: { dataQuality: FoodDataQuality.Complete },
      order: { name: 'ASC' },
    })
    const knownDietaryTags = new Set(foods.flatMap((food) => food.dietaryTags))
    const applicableRestrictionTags = profile.dietaryRestrictions
      .map((restriction) => restriction.trim().toLowerCase())
      .filter((restriction) => knownDietaryTags.has(restriction))
    const eligibleFoods = foods
      .filter((food) => this.isEligibleFood(food, profile, applicableRestrictionTags))
      .map((food) => ({
        id: food.id,
        name: food.name,
        description: food.description,
        servingUnit: food.servingUnit,
        dietaryTags: food.dietaryTags,
        estimatedPrice: food.estimatedPrice,
        currency: food.currency,
        per100g: this.toPer100g(food),
        costPer100kcal: this.costPer100kcal(food),
      }))

    return {
      patient: {
        profileId: profile.id,
        goals: profile.goals,
        activityLevel: profile.activityLevel,
        allergies: profile.allergies,
        prohibitedFoods: profile.prohibitedFoods,
        dietaryRestrictions: profile.dietaryRestrictions,
        preferences: profile.preferences,
        weeklyBudget: profile.weeklyBudget,
        mealsPerDay: profile.mealsPerDay,
      },
      eligibleFoods,
    }
  }

  private toPer100g(food: Food) {
    const grams = this.conversion.getReferenceGrams(food)
    const per100 = (value: number | null) => round1(((value ?? 0) / grams) * 100)
    return {
      kcal: per100(food.caloriesKcal),
      proteinG: per100(food.proteinG),
      carbohydratesG: per100(food.carbohydratesG),
      fatG: per100(food.fatG),
      fibreG: per100(food.fibreG),
    }
  }

  private costPer100kcal(food: Food) {
    if (food.estimatedPrice === null || !Number.isFinite(food.estimatedPrice) || !food.caloriesKcal) return null
    return Math.round((food.estimatedPrice / food.caloriesKcal) * 100 * 100) / 100
  }

  private isEligibleFood(food: Food, profile: PatientProfile, applicableRestrictionTags: string[]) {
    const foodText = [food.name, food.description ?? '', ...food.dietaryTags].join(' ').toLowerCase()
    const excludedTerms = [...profile.allergies, ...profile.prohibitedFoods]
      .map((term) => term.trim().toLowerCase())
      .filter(Boolean)
    if (excludedTerms.some((term) => foodText.includes(term))) return false

    return applicableRestrictionTags.every((requiredTag) => food.dietaryTags.includes(requiredTag))
  }
}
