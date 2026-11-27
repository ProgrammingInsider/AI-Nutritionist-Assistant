import { randomUUID } from 'node:crypto'
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common'
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm'
import { DataSource, EntityManager, In, Repository } from 'typeorm'
import { Cron, CronExpression } from '@nestjs/schedule'

import { Food } from '../foods/entities/food.entity'
import { PatientProfile } from '../patients/entities/patient-profile.entity'
import { User } from '../users/entities/user.entity'
import { PortionSolverService } from '../optimization/portion-solver.service'
import { PlanNutritionCalculatorService } from '../optimization/plan-nutrition-calculator.service'
import { PlanConstraintValidatorService } from '../optimization/plan-constraint-validator.service'
import { AuditHistoryService } from '../audit-history/audit-history.service'
import { NotificationsService } from '../notifications/notifications.service'
import { NotificationType } from '../notifications/notification-types'
import { GenerateMealPlanDto } from './dto/generate-meal-plan.dto'
import { UpdateMealPlanTargetsDto } from './dto/update-meal-plan-targets.dto'
import type { GeneratedMealPlanCandidate } from './gemini-meal-candidate.service'
import { MealPlanDay } from './entities/meal-plan-day.entity'
import { MealPlanGenerationSource } from './entities/meal-plan-generation-source.enum'
import { MealPlanItem } from './entities/meal-plan-item.entity'
import { MealPlanMeal } from './entities/meal-plan-meal.entity'
import { MealPlanStatus } from './entities/meal-plan-status.enum'
import { PlanDaysInfeasibleException } from './plan-days-infeasible.exception'
import { MealPlan } from './entities/meal-plan.entity'
import { addCalendarDays, isPlanEffectiveOn, scheduledDayNumber, todayDate } from './meal-plan-schedule'

@Injectable()
export class MealPlansService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(MealPlan) private readonly plans: Repository<MealPlan>,
    private readonly portionSolver: PortionSolverService,
    private readonly nutritionCalculator: PlanNutritionCalculatorService,
    private readonly validator: PlanConstraintValidatorService,
    private readonly auditHistory: AuditHistoryService,
    private readonly notifications: NotificationsService,
  ) {}

  async optimizeGeminiCandidate(
    patientProfileId: string,
    nutritionistId: string,
    candidate: GeneratedMealPlanCandidate,
    input: GenerateMealPlanDto,
  ): Promise<MealPlan> {
    const profile = await this.dataSource.getRepository(PatientProfile).findOne({
      where: { id: patientProfileId, nutritionist: { id: nutritionistId } },
    })
    if (!profile) throw new NotFoundException('Patient not found')
    const foodIds = [...new Set(candidate.days.flatMap((day) => day.meals.flatMap((meal) => meal.foodIds)))]
    if (!foodIds.length) throw new BadRequestException('A candidate must contain food items')
    const foods = await this.dataSource.getRepository(Food).findBy({ id: In(foodIds) })
    const byFoodId = new Map(foods.map((food) => [food.id, food]))
    if (foodIds.some((id) => !byFoodId.has(id)))
      throw new BadRequestException('A selected candidate food is no longer available')

    const startDate = input.startDate ?? todayDate()
    const plan: MealPlan = Object.assign(new MealPlan(), {
      id: randomUUID(),
      patientProfile: profile,
      nutritionist: { id: nutritionistId } as User,
      generationSource: MealPlanGenerationSource.Gemini,
      status: MealPlanStatus.Draft,
      startDate,
      effectiveUntil: this.resolveEffectiveUntil(startDate, input),
      isRecurring: input.isRecurring,
      numberOfDays: input.numberOfDays,
      dailyEnergyKcal: input.dailyEnergyKcal,
      dailyProteinG: input.dailyProteinG ?? null,
      dailyCarbohydratesG: input.dailyCarbohydratesG ?? null,
      dailyFatG: input.dailyFatG ?? null,
      dailyFibreG: input.dailyFibreG ?? null,
      dailyBudget: input.dailyBudget ?? null,
      currency: input.currency?.trim().toUpperCase() || null,
      notes: null,
      validationSummary: null,
      days: [],
    })
    plan.days = candidate.days.map((sourceDay) => {
      const day: MealPlanDay = Object.assign(new MealPlanDay(), {
        id: randomUUID(),
        mealPlan: plan,
        dayNumber: sourceDay.dayNumber,
        plannedDate: this.getPlannedDate(startDate, sourceDay.dayNumber),
        meals: [],
      })
      day.meals = sourceDay.meals.map((sourceMeal, index) => {
        const meal: MealPlanMeal = Object.assign(new MealPlanMeal(), {
          id: randomUUID(),
          mealPlanDay: day,
          mealType: sourceMeal.mealType,
          title: sourceMeal.title ?? null,
          sortOrder: index + 1,
          items: [],
        })
        meal.items = sourceMeal.foodIds.map((foodId) =>
          Object.assign(new MealPlanItem(), {
            id: randomUUID(),
            mealPlanMeal: meal,
            food: byFoodId.get(foodId)!,
            portionQuantity: null,
            portionUnit: null,
          }),
        )
        return meal
      })
      return day
    })
    const portions = new Map(this.solvePlanPortions(plan).map((portion) => [portion.itemId, portion]))
    for (const day of plan.days) {
      for (const meal of day.meals) {
        for (const item of meal.items) {
          const portion = portions.get(item.id)!
          item.portionQuantity = portion.portionQuantity
          item.portionUnit = portion.portionUnit
        }
      }
    }
    const summary = this.validator.validate(plan)
    plan.validationSummary = summary as unknown as Record<string, unknown>
    plan.status = summary.isValid ? MealPlanStatus.Validated : MealPlanStatus.Draft
    return plan
  }

  async saveValidatedCandidate(plan: MealPlan, nutritionistId: string) {
    if (plan.status !== MealPlanStatus.Validated || plan.nutritionist.id !== nutritionistId) {
      throw new ConflictException('Only a validated candidate owned by this nutritionist can be saved')
    }
    return this.dataSource.transaction(async (manager) => {
      const profile = await manager.getRepository(PatientProfile).findOne({
        where: { id: plan.patientProfile.id, nutritionist: { id: nutritionistId } },
        relations: { user: true },
      })
      if (!profile) throw new NotFoundException('Patient not found')
      const items = plan.days.flatMap((day) => day.meals.flatMap((meal) => meal.items))
      const foods = await manager
        .getRepository(Food)
        .findBy({ id: In([...new Set(items.map((item) => item.food.id))]) })
      const byFoodId = new Map(foods.map((food) => [food.id, food]))
      for (const item of items) {
        const food = byFoodId.get(item.food.id)
        if (!food) throw new BadRequestException('A selected candidate food is no longer available')
        item.food = food
      }
      plan.patientProfile = profile
      const summary = this.validator.validate(plan)
      if (!summary.isValid)
        throw new UnprocessableEntityException('The candidate no longer passes validation and was not saved')
      plan.validationSummary = summary as unknown as Record<string, unknown>
      const { days, patientProfile, nutritionist: _nutritionist, ...fields } = plan
      const saved = await manager.getRepository(MealPlan).save(
        manager.getRepository(MealPlan).create({
          ...fields,
          patientProfile: { id: patientProfile.id } as PatientProfile,
          nutritionist: { id: nutritionistId } as User,
        }),
      )
      for (const sourceDay of days) {
        const day = await manager.getRepository(MealPlanDay).save(
          manager.getRepository(MealPlanDay).create({
            id: sourceDay.id,
            mealPlan: saved,
            dayNumber: sourceDay.dayNumber,
            plannedDate: sourceDay.plannedDate,
          }),
        )
        for (const sourceMeal of sourceDay.meals) {
          const meal = await manager.getRepository(MealPlanMeal).save(
            manager.getRepository(MealPlanMeal).create({
              id: sourceMeal.id,
              mealPlanDay: day,
              mealType: sourceMeal.mealType,
              title: sourceMeal.title,
              sortOrder: sourceMeal.sortOrder,
            }),
          )
          for (const sourceItem of sourceMeal.items) {
            await manager.getRepository(MealPlanItem).save(
              manager.getRepository(MealPlanItem).create({
                id: sourceItem.id,
                mealPlanMeal: meal,
                food: { id: sourceItem.food.id } as Food,
                portionQuantity: sourceItem.portionQuantity,
                portionUnit: sourceItem.portionUnit,
              }),
            )
          }
        }
      }
      await this.auditHistory.record(manager, {
        actorUserId: nutritionistId,
        action: 'meal_plan.generated_validated',
        subjectType: 'meal_plan',
        subjectId: saved.id,
        resultingState: MealPlanStatus.Validated,
        context: { numberOfDays: plan.numberOfDays },
      })
      saved.patientProfile = profile
      saved.days = days.map(({ mealPlan: _mealPlan, meals, ...dayFields }) =>
        Object.assign(new MealPlanDay(), {
          ...dayFields,
          meals: meals.map(({ mealPlanDay: _mealPlanDay, items, ...mealFields }) =>
            Object.assign(new MealPlanMeal(), {
              ...mealFields,
              items: items.map(({ mealPlanMeal: _mealPlanMeal, ...itemFields }) =>
                Object.assign(new MealPlanItem(), itemFields),
              ),
            }),
          ),
        }),
      )
      return saved
    })
  }

  async findAllForPatient(patientProfileId: string, nutritionistId: string) {
    return this.plans.find({
      where: { patientProfile: { id: patientProfileId }, nutritionist: { id: nutritionistId } },
      order: { createdAt: 'DESC' },
    })
  }

  async findSummariesForNutritionist(nutritionistId: string) {
    const plans = await this.plans.find({
      select: {
        id: true,
        status: true,
        startDate: true,
        effectiveUntil: true,
        numberOfDays: true,
        isRecurring: true,
        dailyEnergyKcal: true,
        createdAt: true,
        patientProfile: { id: true, user: { id: true, displayName: true } },
      },
      where: { nutritionist: { id: nutritionistId } },
      relations: { patientProfile: { user: true } },
      order: { createdAt: 'DESC', id: 'DESC' },
    })

    return plans.map((plan) => ({
      id: plan.id,
      patient: { id: plan.patientProfile.id, displayName: plan.patientProfile.user.displayName },
      status: plan.status,
      startDate: plan.startDate,
      effectiveUntil: plan.effectiveUntil,
      numberOfDays: plan.numberOfDays,
      isRecurring: plan.isRecurring,
      dailyEnergyKcal: plan.dailyEnergyKcal,
      createdAt: plan.createdAt,
    }))
  }

  async findOneForNutritionist(id: string, nutritionistId: string) {
    const plan = await this.plans.findOne({
      where: { id, nutritionist: { id: nutritionistId } },
      relations: {
        patientProfile: { user: true },
        days: { meals: { items: { food: true } } },
      },
    })
    if (!plan) throw new NotFoundException('Meal plan not found')
    plan.days.sort((left, right) => left.dayNumber - right.dayNumber)
    for (const day of plan.days) {
      day.meals.sort((left, right) => left.sortOrder - right.sortOrder)
    }
    return plan
  }

  async findPublishedForPatientUser(patientUserId: string) {
    const plans = await this.plans.find({
      where: {
        patientProfile: { user: { id: patientUserId } },
        status: In([
          MealPlanStatus.Approved,
          MealPlanStatus.Active,
          MealPlanStatus.Expired,
          MealPlanStatus.Superseded,
          MealPlanStatus.Deactivated,
        ]),
      },
      relations: { days: { meals: { items: { food: true } } } },
      order: { createdAt: 'DESC', id: 'DESC' },
    })
    return plans.map((plan) => ({
      id: plan.id,
      status: plan.status,
      startDate: plan.startDate,
      effectiveUntil: plan.effectiveUntil,
      numberOfDays: plan.numberOfDays,
      isRecurring: plan.isRecurring,
      dailyEnergyKcal: plan.dailyEnergyKcal,
      days: [...plan.days]
        .sort((a, b) => a.dayNumber - b.dayNumber)
        .map((day) => ({
          id: day.id,
          dayNumber: day.dayNumber,
          plannedDate: day.plannedDate,
          meals: [...day.meals]
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((meal) => ({
              id: meal.id,
              mealType: meal.mealType,
              title: meal.title,
              items: meal.items.map((item) => ({
                id: item.id,
                food: { name: item.food.name },
                portionQuantity: item.portionQuantity,
                portionUnit: item.portionUnit,
              })),
            })),
        })),
    }))
  }

  async optimizeDraft(id: string, nutritionistId: string) {
    const planId = await this.dataSource.transaction(async (manager) => {
      const plan = await manager.getRepository(MealPlan).findOne({
        where: { id, nutritionist: { id: nutritionistId } },
        relations: {
          days: { meals: { items: { food: true } } },
        },
      })
      if (!plan) throw new NotFoundException('Meal plan not found')
      if (plan.status !== MealPlanStatus.Draft) {
        throw new ConflictException('Only draft meal plans can receive calculated portions')
      }

      const portions = this.solvePlanPortions(plan)

      for (const portion of portions) {
        await manager.getRepository(MealPlanItem).update(portion.itemId, {
          portionQuantity: portion.portionQuantity,
          portionUnit: portion.portionUnit,
        })
      }
      return plan.id
    })

    return this.validatePlan(planId, nutritionistId)
  }

  async calculateNutrition(id: string, nutritionistId: string) {
    const plan = await this.findOneForNutritionist(id, nutritionistId)
    return this.nutritionCalculator.calculate(plan)
  }

  async validatePlan(id: string, nutritionistId: string) {
    const plan = await this.findOneForNutritionist(id, nutritionistId)
    if (plan.status !== MealPlanStatus.Draft && plan.status !== MealPlanStatus.Validated) {
      throw new ConflictException('Only draft or validated meal plans can be validated')
    }

    const summary = this.validator.validate(plan)
    plan.validationSummary = summary as unknown as Record<string, unknown>
    plan.status = summary.isValid ? MealPlanStatus.Validated : MealPlanStatus.Draft
    await this.plans.save(plan)
    return this.findOneForNutritionist(id, nutritionistId)
  }

  async updateDraftTargets(id: string, nutritionistId: string, input: UpdateMealPlanTargetsDto) {
    const fields = [
      'dailyEnergyKcal',
      'dailyProteinG',
      'dailyCarbohydratesG',
      'dailyFatG',
      'dailyFibreG',
      'dailyBudget',
      'currency',
    ] as const
    const updatedFields = fields.filter((field) => input[field] !== undefined)
    if (!updatedFields.length) throw new BadRequestException('At least one meal-plan target must be provided')
    if (input.dailyEnergyKcal === null) throw new BadRequestException('dailyEnergyKcal cannot be null')

    const plan = await this.findOneForNutritionist(id, nutritionistId)
    if (plan.status !== MealPlanStatus.Draft) {
      throw new ConflictException('Only draft meal plans can have targets changed')
    }

    for (const field of updatedFields) {
      if (field === 'currency') continue
      plan[field] = input[field] as never
    }
    if (input.currency !== undefined) {
      plan.currency = input.currency === null ? null : input.currency!.trim().toUpperCase()
    }
    if (plan.dailyBudget === null) plan.currency = null
    if (plan.dailyBudget !== null && !plan.currency) {
      throw new BadRequestException('currency is required when dailyBudget is configured')
    }

    plan.validationSummary = null
    await this.plans.save(plan)

    const nutritionTargetChanged = updatedFields.some((field) =>
      ['dailyEnergyKcal', 'dailyProteinG', 'dailyCarbohydratesG', 'dailyFatG', 'dailyFibreG'].includes(field),
    )
    const budgetMustBeReoptimized =
      plan.dailyBudget !== null && updatedFields.some((field) => field === 'dailyBudget' || field === 'currency')

    if (nutritionTargetChanged || budgetMustBeReoptimized) {
      return this.optimizeDraft(id, nutritionistId)
    }
    return this.validatePlan(id, nutritionistId)
  }

  async approve(id: string, nutritionistId: string, note?: string) {
    await this.dataSource.transaction(async (manager) => {
      const planRepository = manager.getRepository(MealPlan)
      const plan = await planRepository.findOne({
        where: { id, nutritionist: { id: nutritionistId } },
        relations: { patientProfile: true },
      })
      if (!plan) throw new NotFoundException('Meal plan not found')
      if (plan.status !== MealPlanStatus.Validated) {
        throw new ConflictException('Only independently validated meal plans can be approved')
      }

      const date = todayDate()
      if (!plan.startDate || !plan.effectiveUntil) throw new ConflictException('Meal plan has no effective schedule')
      if (plan.effectiveUntil < date) throw new ConflictException('An expired meal plan cannot be approved')
      if (plan.startDate > date) {
        plan.status = MealPlanStatus.Approved
        await planRepository.save(plan)
        await this.auditHistory.record(manager, {
          actorUserId: nutritionistId,
          action: 'meal_plan.approved_scheduled',
          subjectType: 'meal_plan',
          subjectId: plan.id,
          previousState: MealPlanStatus.Validated,
          resultingState: MealPlanStatus.Approved,
          reason: note ?? null,
          context: { startDate: plan.startDate, effectiveUntil: plan.effectiveUntil },
        })
        await this.notifyApproved(manager, plan)
        return
      }

      const currentPlans = await planRepository.find({
        where: {
          patientProfile: { id: plan.patientProfile.id },
          nutritionist: { id: nutritionistId },
          status: MealPlanStatus.Active,
        },
      })
      for (const currentPlan of currentPlans) {
        currentPlan.status = MealPlanStatus.Superseded
        await planRepository.save(currentPlan)
        await this.auditHistory.record(manager, {
          actorUserId: nutritionistId,
          action: 'meal_plan.superseded',
          subjectType: 'meal_plan',
          subjectId: currentPlan.id,
          previousState: MealPlanStatus.Active,
          resultingState: MealPlanStatus.Superseded,
          reason: 'Superseded by approval of a newer meal plan',
          context: { replacementMealPlanId: plan.id },
        })
      }

      plan.status = MealPlanStatus.Active
      await planRepository.save(plan)
      await this.auditHistory.record(manager, {
        actorUserId: nutritionistId,
        action: 'meal_plan.approved_and_activated',
        subjectType: 'meal_plan',
        subjectId: plan.id,
        previousState: MealPlanStatus.Validated,
        resultingState: MealPlanStatus.Active,
        reason: note ?? null,
        context: { patientProfileId: plan.patientProfile.id },
      })
      await this.notifyApproved(manager, plan)
    })
    return this.findOneForNutritionist(id, nutritionistId)
  }

  private async notifyApproved(manager: EntityManager, plan: MealPlan) {
    const profile = await manager.getRepository(PatientProfile).findOneOrFail({
      where: { id: plan.patientProfile.id },
      relations: { user: true },
    })
    await this.notifications.create(
      {
        type: NotificationType.PlanApproved,
        recipientUserId: profile.user.id,
        relatedRecordType: 'meal_plan',
        relatedRecordId: plan.id,
        title: 'Your meal plan has been approved',
        message:
          plan.status === MealPlanStatus.Active
            ? 'Your nutritionist approved your meal plan. It is now active and available in My Plan.'
            : `Your nutritionist approved your meal plan. It is scheduled to start on ${plan.startDate}.`,
      },
      manager,
    )
  }

  async reject(id: string, nutritionistId: string, reason: string) {
    await this.dataSource.transaction(async (manager) => {
      const planRepository = manager.getRepository(MealPlan)
      const plan = await planRepository.findOne({ where: { id, nutritionist: { id: nutritionistId } } })
      if (!plan) throw new NotFoundException('Meal plan not found')
      if (plan.status !== MealPlanStatus.Validated) {
        throw new ConflictException('Only independently validated meal plans can be rejected')
      }

      plan.status = MealPlanStatus.Rejected
      await planRepository.save(plan)
      await this.auditHistory.record(manager, {
        actorUserId: nutritionistId,
        action: 'meal_plan.rejected',
        subjectType: 'meal_plan',
        subjectId: plan.id,
        previousState: MealPlanStatus.Validated,
        resultingState: MealPlanStatus.Rejected,
        reason,
      })
    })
    return this.findOneForNutritionist(id, nutritionistId)
  }

  async deactivate(id: string, nutritionistId: string, reason?: string) {
    await this.dataSource.transaction(async (manager) => {
      const planRepository = manager.getRepository(MealPlan)
      const plan = await planRepository.findOne({
        where: { id, nutritionist: { id: nutritionistId } },
      })
      if (!plan) throw new NotFoundException('Meal plan not found')
      if (plan.status !== MealPlanStatus.Active && plan.status !== MealPlanStatus.Approved) {
        throw new ConflictException('Only active or scheduled approved meal plans can be deactivated')
      }

      const previousState = plan.status
      if (plan.status === MealPlanStatus.Active) plan.effectiveUntil = todayDate()
      plan.status = MealPlanStatus.Deactivated
      await planRepository.save(plan)
      await this.auditHistory.record(manager, {
        actorUserId: nutritionistId,
        action: 'meal_plan.deactivated',
        subjectType: 'meal_plan',
        subjectId: plan.id,
        previousState,
        resultingState: MealPlanStatus.Deactivated,
        reason: reason ?? null,
        context: {
          deactivatedAt: todayDate(),
          effectiveUntil: plan.effectiveUntil,
        },
      })
    })
    return this.findOneForNutritionist(id, nutritionistId)
  }

  async findActiveForPatientUser(patientUserId: string) {
    const plan = await this.findEffectiveActivePlan(patientUserId, todayDate())
    if (!plan) throw new NotFoundException('No active meal plan found')
    return plan
  }

  async findScheduledMenuForPatientUser(patientUserId: string, actualDate: string) {
    const plan = await this.findEffectiveActivePlan(patientUserId, actualDate)
    if (!plan) throw new NotFoundException('No active meal plan is effective on this date')
    const dayNumber = scheduledDayNumber(plan, actualDate)
    const day = plan.days.find((candidate) => candidate.dayNumber === dayNumber)
    if (!day) throw new NotFoundException('Scheduled template day not found')
    return { actualDate, mealPlan: plan, templateDay: day }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async applyScheduledPlanTransitions() {
    const candidates = await this.plans.find({
      where: [{ status: MealPlanStatus.Approved }, { status: MealPlanStatus.Active }],
      relations: { nutritionist: true, patientProfile: true },
    })
    for (const candidate of candidates) {
      await this.dataSource.transaction(async (manager) => {
        const repository = manager.getRepository(MealPlan)
        const plan = await repository.findOne({
          where: { id: candidate.id },
          relations: { nutritionist: true, patientProfile: true },
        })
        if (!plan || !plan.startDate || !plan.effectiveUntil) return
        const date = todayDate()
        if (plan.status === MealPlanStatus.Active && plan.effectiveUntil < date) {
          plan.status = MealPlanStatus.Expired
          await repository.save(plan)
          await this.auditHistory.record(manager, {
            actorUserId: plan.nutritionist.id,
            action: 'meal_plan.expired',
            subjectType: 'meal_plan',
            subjectId: plan.id,
            previousState: MealPlanStatus.Active,
            resultingState: MealPlanStatus.Expired,
            context: { effectiveUntil: plan.effectiveUntil, automated: true },
          })
          return
        }
        if (plan.status !== MealPlanStatus.Approved || !isPlanEffectiveOn(plan, date)) return
        const activePlans = await repository.find({
          where: { patientProfile: { id: plan.patientProfile.id }, status: MealPlanStatus.Active },
        })
        for (const activePlan of activePlans) {
          activePlan.status = MealPlanStatus.Superseded
          await repository.save(activePlan)
        }
        plan.status = MealPlanStatus.Active
        await repository.save(plan)
        await this.auditHistory.record(manager, {
          actorUserId: plan.nutritionist.id,
          action: 'meal_plan.activated_on_start_date',
          subjectType: 'meal_plan',
          subjectId: plan.id,
          previousState: MealPlanStatus.Approved,
          resultingState: MealPlanStatus.Active,
          context: { automated: true },
        })
      })
    }
  }

  private async findEffectiveActivePlan(patientUserId: string, date: string) {
    const plan = await this.plans.findOne({
      where: { patientProfile: { user: { id: patientUserId } }, status: MealPlanStatus.Active },
      relations: { patientProfile: { user: true }, days: { meals: { items: { food: true } } } },
      order: { updatedAt: 'DESC' },
    })
    if (!plan || !isPlanEffectiveOn(plan, date)) return null
    plan.days.sort((left, right) => left.dayNumber - right.dayNumber)
    for (const day of plan.days) day.meals.sort((left, right) => left.sortOrder - right.sortOrder)
    return plan
  }

  private solvePlanPortions(plan: MealPlan) {
    const failures: string[] = []
    const failedDays: number[] = []
    const portions = plan.days.flatMap((day) => {
      try {
        return this.portionSolver.solveDay(
          day.meals.flatMap((meal) =>
            meal.items.map((item) => ({
              id: item.id,
              mealType: meal.mealType,
              mealKey: meal.id ?? `${meal.mealType}-${meal.sortOrder}`,
              food: item.food,
            })),
          ),
          {
            energyKcal: plan.dailyEnergyKcal,
            proteinG: plan.dailyProteinG,
            carbohydratesG: plan.dailyCarbohydratesG,
            fatG: plan.dailyFatG,
            fibreG: plan.dailyFibreG,
            budget: plan.dailyBudget,
            currency: plan.currency,
          },
          `Day ${day.dayNumber}`,
        )
      } catch (error) {
        if (!(error instanceof UnprocessableEntityException)) throw error
        failures.push(error.message)
        failedDays.push(day.dayNumber)
        return []
      }
    })
    if (failures.length) throw new PlanDaysInfeasibleException(failures.join(' || '), failedDays)
    return portions
  }

  private resolveEffectiveUntil(startDate: string, input: GenerateMealPlanDto) {
    const singleUseEnd = addCalendarDays(startDate, input.numberOfDays - 1)
    if (!input.isRecurring) return singleUseEnd
    if (!input.effectiveUntil) throw new BadRequestException('effectiveUntil is required for a recurring meal plan')
    if (input.effectiveUntil < startDate) throw new BadRequestException('effectiveUntil must be on or after startDate')
    return input.effectiveUntil
  }

  private getPlannedDate(startDate: string | undefined, dayNumber: number) {
    if (!startDate) return null
    const date = new Date(`${startDate}T00:00:00.000Z`)
    date.setUTCDate(date.getUTCDate() + dayNumber - 1)
    return date.toISOString().slice(0, 10)
  }
}
