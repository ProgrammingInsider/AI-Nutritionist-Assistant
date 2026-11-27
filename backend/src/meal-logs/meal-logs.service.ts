import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm'
import { DataSource, In, Repository } from 'typeorm'

import { MealPlansService } from '../meal-plans/meal-plans.service'
import { PatientProfile } from '../patients/entities/patient-profile.entity'
import { BulkUpsertMealCompletionLogsDto } from './dto/bulk-upsert-meal-completion-logs.dto'
import { MealLogDateRangeDto } from './dto/meal-log-date-range.dto'
import { UpsertMealCompletionLogDto } from './dto/upsert-meal-completion-log.dto'
import { MealCompletionLog } from './entities/meal-completion-log.entity'
import { MealCompletionStatus } from './entities/meal-completion-status.enum'

@Injectable()
export class MealLogsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(MealCompletionLog) private readonly logs: Repository<MealCompletionLog>,
    @InjectRepository(PatientProfile) private readonly profiles: Repository<PatientProfile>,
    private readonly plans: MealPlansService,
  ) {}

  async upsertForPatient(patientUserId: string, actualDate: string, mealId: string, input: UpsertMealCompletionLogDto) {
    const scheduled = await this.plans.findScheduledMenuForPatientUser(patientUserId, actualDate)
    const meal = scheduled.templateDay.meals.find((candidate) => candidate.id === mealId)
    if (!meal) throw new NotFoundException('Meal is not scheduled for this date')
    return this.upsertLogs(scheduled, actualDate, [meal], input)
  }

  async upsertDayForPatient(patientUserId: string, actualDate: string, input: BulkUpsertMealCompletionLogsDto) {
    const scheduled = await this.plans.findScheduledMenuForPatientUser(patientUserId, actualDate)
    return this.upsertLogs(scheduled, actualDate, scheduled.templateDay.meals, input)
  }

  async findForPatient(patientUserId: string, dates: MealLogDateRangeDto) {
    const profile = await this.profiles.findOne({ where: { user: { id: patientUserId } } })
    if (!profile) throw new NotFoundException('Patient profile not found')
    return this.findForProfile(profile.id, dates)
  }

  async findForNutritionist(patientProfileId: string, nutritionistId: string, dates: MealLogDateRangeDto) {
    const profile = await this.profiles.findOne({
      where: { id: patientProfileId, nutritionist: { id: nutritionistId } },
    })
    if (!profile) throw new NotFoundException('Patient not found')
    return this.findForProfile(profile.id, dates)
  }

  private async upsertLogs(
    scheduled: Awaited<ReturnType<MealPlansService['findScheduledMenuForPatientUser']>>,
    actualDate: string,
    meals: Awaited<ReturnType<MealPlansService['findScheduledMenuForPatientUser']>>['templateDay']['meals'],
    input: Pick<UpsertMealCompletionLogDto, 'status' | 'consumedPercent' | 'note'>,
  ) {
    const consumedPercent = this.getConsumedPercent(input)
    return this.dataSource.transaction(async (manager) => {
      const mealIds = meals.map((meal) => meal.id)
      const existing = await manager
        .getRepository(MealCompletionLog)
        .find({ where: { mealPlanMeal: { id: In(mealIds) }, actualDate }, relations: { mealPlanMeal: true } })
      const byMealId = new Map(existing.map((log) => [log.mealPlanMeal.id, log]))
      const logs = meals.map((meal) => {
        const log =
          byMealId.get(meal.id) ??
          manager.getRepository(MealCompletionLog).create({
            patientProfile: scheduled.mealPlan.patientProfile,
            mealPlan: scheduled.mealPlan,
            mealPlanMeal: meal,
            actualDate,
          })
        log.status = input.status
        log.consumedPercent = consumedPercent
        log.note = input.note?.trim() || null
        return log
      })
      return manager.getRepository(MealCompletionLog).save(logs)
    })
  }

  private async findForProfile(patientProfileId: string, dates: MealLogDateRangeDto) {
    const query = this.logs
      .createQueryBuilder('log')
      .leftJoinAndSelect('log.mealPlan', 'plan')
      .leftJoinAndSelect('log.mealPlanMeal', 'meal')
      .leftJoinAndSelect('meal.mealPlanDay', 'day')
      .where('log.patient_profile_id = :patientProfileId', { patientProfileId })
      .orderBy('log.actual_date', 'DESC')
      .addOrderBy('meal.sort_order', 'ASC')
    if (dates.from) query.andWhere('log.actual_date >= :from', { from: dates.from })
    if (dates.to) query.andWhere('log.actual_date <= :to', { to: dates.to })
    return query.getMany()
  }

  private getConsumedPercent(input: Pick<UpsertMealCompletionLogDto, 'status' | 'consumedPercent'>) {
    if (input.status === MealCompletionStatus.Completed) return 100
    if (input.status === MealCompletionStatus.Skipped) return 0
    if (input.status === MealCompletionStatus.Substituted) return null
    if (input.consumedPercent === undefined)
      throw new BadRequestException('consumedPercent is required when status is partial')
    return input.consumedPercent
  }
}
