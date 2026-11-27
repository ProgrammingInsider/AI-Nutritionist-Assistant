import { Injectable, NotFoundException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { MoreThanOrEqual, Repository } from 'typeorm'

import { MealCompletionLog } from '../meal-logs/entities/meal-completion-log.entity'
import { MealPlanDay } from '../meal-plans/entities/meal-plan-day.entity'
import { MealPlan } from '../meal-plans/entities/meal-plan.entity'
import { MealPlanStatus } from '../meal-plans/entities/meal-plan-status.enum'
import { PatientProfile } from '../patients/entities/patient-profile.entity'
import { WeightEntry } from '../weight-entries/entities/weight-entry.entity'
import { addCalendarDays, isPlanEffectiveOn, scheduledDayNumber, todayDate } from '../meal-plans/meal-plan-schedule'
import { checkWeightDataQuality, WEIGHT_OBSERVATION_WINDOW_DAYS } from './weight-data-quality'
import type { AssessAdaptiveEnergyDto } from './dto/assess-adaptive-energy.dto'

const MIN_OBSERVATION_DAYS = 14
const MIN_MEAL_LOG_COMPLETENESS = 0.8
const MAX_ADJUSTMENT_KCAL = 150
const FLAT_TREND_KG_PER_WEEK = 0.1
const RAPID_TREND_KG_PER_WEEK = 1

export type AdaptiveAssessment =
  | { outcome: 'deferred'; reason: string; evidence: Record<string, unknown>; uncertainty: string[] }
  | {
      outcome: 'proposal'
      sourcePlan: MealPlan
      currentEnergyKcal: number
      proposedEnergyKcal: number
      adjustmentKcal: number
      confidence: 'low' | 'moderate'
      evidence: Record<string, unknown>
      uncertainty: string[]
    }

@Injectable()
export class AdaptiveEnergyModelService {
  constructor(
    @InjectRepository(PatientProfile) private readonly profiles: Repository<PatientProfile>,
    @InjectRepository(MealPlan) private readonly plans: Repository<MealPlan>,
    @InjectRepository(MealPlanDay) private readonly days: Repository<MealPlanDay>,
    @InjectRepository(MealCompletionLog) private readonly logs: Repository<MealCompletionLog>,
    @InjectRepository(WeightEntry) private readonly weights: Repository<WeightEntry>,
  ) {}

  async assess(
    patientProfileId: string,
    nutritionistId: string,
    input: AssessAdaptiveEnergyDto = {},
  ): Promise<AdaptiveAssessment> {
    const patient = await this.profiles.findOne({
      where: { id: patientProfileId, nutritionist: { id: nutritionistId } },
    })
    if (!patient) throw new NotFoundException('Patient not found')
    const sourcePlan = await this.plans.findOne({
      where: {
        patientProfile: { id: patientProfileId },
        nutritionist: { id: nutritionistId },
        status: MealPlanStatus.Active,
      },
    })
    if (!sourcePlan)
      return this.defer('No active meal plan is available', {}, [
        'An active meal plan is required for an adaptive assessment.',
      ])
    const assessmentDate = todayDate()
    if (!sourcePlan.startDate || !isPlanEffectiveOn(sourcePlan, assessmentDate)) {
      return this.defer('The active meal plan must be effective today before assessment', {}, [])
    }

    const allWeights = await this.weights.find({
      where: { patientProfile: { id: patientProfileId }, recordedDate: MoreThanOrEqual(sourcePlan.startDate) },
      order: { recordedDate: 'ASC' },
    })
    const planWeights = allWeights.filter((entry) => entry.recordedDate >= sourcePlan.startDate!)
    if (planWeights.length < 2)
      return this.defer(
        'At least two weight entries on or after the active plan start date are required',
        { weightEntryCount: planWeights.length },
        [],
      )
    const quality = checkWeightDataQuality(planWeights, assessmentDate, input.bypassWeightChangeCheck === true)
    if (!quality.usable)
      return this.defer(
        quality.reason,
        { weightEntryCount: planWeights.length, ...quality.evidence },
        quality.uncertainty,
      )
    const latestDate = planWeights.at(-1)!.recordedDate
    const windowStart = this.addDays(latestDate, -(WEIGHT_OBSERVATION_WINDOW_DAYS - 1))
    const assessmentStart = sourcePlan.startDate > windowStart ? sourcePlan.startDate : windowStart
    const weights = planWeights.filter((entry) => entry.recordedDate >= assessmentStart)
    const firstDate = weights[0]?.recordedDate
    if (!firstDate) return this.defer('No recent weight entries are available', {}, [])
    const observationDays = this.daysBetween(firstDate, latestDate) + 1
    if (observationDays < MIN_OBSERVATION_DAYS) {
      return this.defer(
        `At least ${MIN_OBSERVATION_DAYS} observation days are required`,
        { observationDays, weightEntryCount: weights.length },
        [],
      )
    }

    const templateDays = await this.days
      .createQueryBuilder('day')
      .leftJoinAndSelect('day.meals', 'meal')
      .where('day.meal_plan_id = :planId', { planId: sourcePlan.id })
      .orderBy('day.day_number', 'ASC')
      .getMany()
    const completedMealRows = await this.logs
      .createQueryBuilder('log')
      .select('log.meal_plan_meal_id', 'mealId')
      .addSelect("TO_CHAR(log.actual_date, 'YYYY-MM-DD')", 'actualDate')
      .where('log.meal_plan_id = :planId', { planId: sourcePlan.id })
      .andWhere('log.actual_date BETWEEN :from AND :to', { from: firstDate, to: latestDate })
      .andWhere('log.status = :completed', { completed: 'completed' })
      .getRawMany<{ mealId: string; actualDate: string }>()
    const completedMeals = new Set(completedMealRows.map((row) => `${row.actualDate}:${row.mealId}`))
    const expectedDates = this.datesBetween(firstDate, latestDate).filter((date) => isPlanEffectiveOn(sourcePlan, date))
    const usableDays = expectedDates.filter((date) => {
      const dayNumber = scheduledDayNumber(sourcePlan, date)
      const templateDay = templateDays.find((day) => day.dayNumber === dayNumber)
      return Boolean(
        templateDay?.meals.length && templateDay.meals.every((meal) => completedMeals.has(`${date}:${meal.id}`)),
      )
    })
    const dayCompleteness = expectedDates.length === 0 ? 0 : usableDays.length / expectedDates.length
    const baseEvidence = {
      observationStartDate: firstDate,
      observationEndDate: latestDate,
      observationDays,
      weightEntryCount: weights.length,
      expectedDays: expectedDates.length,
      usableDays: usableDays.length,
      dayCompleteness,
      activityLevel: patient.activityLevel,
      ...(quality.abruptWeightChangeBypassed ? { abruptWeightChangeBypassed: true } : {}),
    }
    if (!expectedDates.length || dayCompleteness < MIN_MEAL_LOG_COMPLETENESS) {
      return this.defer(
        `At least ${Math.round(MIN_MEAL_LOG_COMPLETENESS * 100)}% completed-day completeness is required`,
        baseEvidence,
        [],
      )
    }

    const trend = this.calculateTrend(
      weights.map((entry) => entry.weightKg),
      observationDays,
    )
    const evidence = { ...baseEvidence, weightTrendKgPerWeek: trend }
    const uncertainty = [
      'This is a simplified energy-balance approximation, not a measurement of exact energy expenditure.',
      ...(patient.activityLevel ? [] : ['Activity level is not recorded.']),
      ...(quality.abruptWeightChangeBypassed
        ? ['The nutritionist bypassed the abrupt-weight-change check for this assessment.']
        : []),
    ]
    const direction = this.determineDirection(patient.goals, trend)
    if (direction === 0)
      return this.defer('Weight trend does not indicate an energy-target adjustment', evidence, uncertainty)

    const adjustmentKcal = direction * MAX_ADJUSTMENT_KCAL
    return {
      outcome: 'proposal',
      sourcePlan,
      currentEnergyKcal: sourcePlan.dailyEnergyKcal,
      proposedEnergyKcal: sourcePlan.dailyEnergyKcal + adjustmentKcal,
      adjustmentKcal,
      confidence: dayCompleteness >= 0.9 && weights.length >= 4 ? 'moderate' : 'low',
      evidence,
      uncertainty,
    }
  }

  private determineDirection(goals: string[], trendKgPerWeek: number) {
    const goalText = goals.join(' ').toLowerCase()
    if (goalText.includes('weight loss')) {
      if (trendKgPerWeek >= -FLAT_TREND_KG_PER_WEEK) return -1
      if (trendKgPerWeek <= -RAPID_TREND_KG_PER_WEEK) return 1
    }
    if (goalText.includes('weight gain')) {
      if (trendKgPerWeek <= FLAT_TREND_KG_PER_WEEK) return 1
      if (trendKgPerWeek >= RAPID_TREND_KG_PER_WEEK) return -1
    }
    if (goalText.includes('maintenance')) {
      if (trendKgPerWeek >= 0.25) return -1
      if (trendKgPerWeek <= -0.25) return 1
    }
    return 0
  }

  private calculateTrend(weights: number[], observationDays: number) {
    const midpoint = Math.floor(weights.length / 2)
    const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
    return Number(
      (((average(weights.slice(midpoint)) - average(weights.slice(0, midpoint))) / observationDays) * 7).toFixed(3),
    )
  }

  private defer(reason: string, evidence: Record<string, unknown>, uncertainty: string[]): AdaptiveAssessment {
    return { outcome: 'deferred', reason, evidence, uncertainty }
  }

  private addDays(date: string, offset: number) {
    const result = new Date(`${date}T00:00:00.000Z`)
    result.setUTCDate(result.getUTCDate() + offset)
    return result.toISOString().slice(0, 10)
  }

  private daysBetween(start: string, end: string) {
    return Math.round((Date.parse(`${end}T00:00:00.000Z`) - Date.parse(`${start}T00:00:00.000Z`)) / 86_400_000)
  }

  private datesBetween(start: string, end: string) {
    const count = this.daysBetween(start, end)
    return Array.from({ length: count + 1 }, (_, index) => addCalendarDays(start, index))
  }
}
