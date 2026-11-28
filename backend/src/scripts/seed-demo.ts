import './seed-env'

import { NestFactory } from '@nestjs/core'
import { hash } from 'bcryptjs'
import { DataSource } from 'typeorm'

import { AdaptiveReviewSchedulerService } from '../adaptive-energy/adaptive-review-scheduler.service'
import { AppModule } from '../app.module'
import { DEMO_NUTRITIONIST_EMAIL } from '../auth/demo-user-seed.service'
import { Food } from '../foods/entities/food.entity'
import { FoodSource } from '../foods/entities/food-source.enum'
import { FoodsService } from '../foods/foods.service'
import { MealCompletionLog } from '../meal-logs/entities/meal-completion-log.entity'
import { MealCompletionStatus } from '../meal-logs/entities/meal-completion-status.enum'
import { MealLogsService } from '../meal-logs/meal-logs.service'
import { GenerateMealPlanDto } from '../meal-plans/dto/generate-meal-plan.dto'
import { MealPlanGenerationSource } from '../meal-plans/entities/meal-plan-generation-source.enum'
import { MealPlanStatus } from '../meal-plans/entities/meal-plan-status.enum'
import { MealPlan } from '../meal-plans/entities/meal-plan.entity'
import type { GeneratedMealPlanCandidate } from '../meal-plans/gemini-meal-candidate.service'
import { addCalendarDays, todayDate } from '../meal-plans/meal-plan-schedule'
import { MealPlansService } from '../meal-plans/meal-plans.service'
import { PatientProfile } from '../patients/entities/patient-profile.entity'
import { PatientsService } from '../patients/patients.service'
import { UserRole } from '../users/entities/user-role.enum'
import { UsersService } from '../users/users.service'
import { WeightEntry } from '../weight-entries/entities/weight-entry.entity'
import { WeightEntriesService } from '../weight-entries/weight-entries.service'
import { DEMO_FOOD_DESCRIPTION, demoFoods, demoPatients, demoWeekMenu } from './demo-data'

// Creates synthetic demo data through the real services, so every record passes the same solver,
// validation and approval rules as data entered in the UI. Safe to re-run: existing records are kept.
//
//   npm run seed:demo   (uses DATABASE_URL from backend/.env)

const log = (message: string) => console.log(`[seed:demo] ${message}`)

// Days (counted back from today) on which a demo patient logged their meals as skipped.
const SKIPPED_DAYS: Record<string, number[]> = { 'sara@example.com': [16, 9], 'meron@example.com': [3] }
// Weight entries as [days ago, kg]. Sara's trend is flat, which is what triggers her adjustment proposal.
const WEIGHTS: Record<string, Array<[number, number]>> = {
  'sara@example.com': [
    [21, 72.4],
    [18, 72.5],
    [15, 72.3],
    [12, 72.4],
    [9, 72.4],
    [6, 72.3],
    [3, 72.4],
    [1, 72.3],
  ],
  'meron@example.com': [
    [5, 64.8],
    [1, 64.7],
  ],
}

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] })
  try {
    const get = <T>(token: new (...args: never[]) => T) => app.get(token, { strict: false })
    const dataSource = get(DataSource)
    const users = get(UsersService)
    const foods = get(FoodsService)
    const patients = get(PatientsService)
    const plans = get(MealPlansService)
    const mealLogs = get(MealLogsService)
    const weights = get(WeightEntriesService)
    const adaptiveReview = get(AdaptiveReviewSchedulerService)

    const nutritionistPassword = process.env.DEMO_NUTRITIONIST_PASSWORD || 'pass1234'
    const patientPassword = process.env.DEMO_PATIENT_PASSWORD || 'patient1234'

    let nutritionist = await users.findByEmail(DEMO_NUTRITIONIST_EMAIL)
    if (!nutritionist) {
      nutritionist = await users.create({
        email: DEMO_NUTRITIONIST_EMAIL,
        displayName: 'Dr. Amina Dietitian',
        role: UserRole.Nutritionist,
        passwordHash: await hash(nutritionistPassword, 12),
      })
      log(`Created nutritionist ${DEMO_NUTRITIONIST_EMAIL}`)
    }
    const nutritionistId = nutritionist.id

    const foodIds = new Map<string, string>()
    let createdFoods = 0
    for (const food of demoFoods) {
      const existing = await dataSource
        .getRepository(Food)
        .findOne({ where: { name: food.name, source: FoodSource.Manual } })
      if (existing) {
        foodIds.set(food.key, existing.id)
        continue
      }
      const [caloriesKcal, proteinG, carbohydratesG, fatG, fibreG] = food.nutrients
      const saved = await foods.create({
        name: food.name,
        description: DEMO_FOOD_DESCRIPTION,
        servingSize: 100,
        servingUnit: 'g',
        nutrientBasis: 'per_100g',
        caloriesKcal,
        proteinG,
        carbohydratesG,
        fatG,
        fibreG,
        dietaryTags: food.tags,
        estimatedPrice: food.priceUsdPer100g,
        currency: 'USD',
      })
      foodIds.set(food.key, saved.id)
      createdFoods++
    }
    log(`Foods: ${createdFoods} created, ${demoFoods.length - createdFoods} already present`)

    const today = todayDate()
    for (const demo of demoPatients) {
      // Resumable: an existing patient keeps their profile and active plan; only missing records are added.
      const existingUser = await users.findByEmail(demo.email)
      let profile = existingUser
        ? await dataSource
            .getRepository(PatientProfile)
            .findOne({ where: { user: { id: existingUser.id } }, relations: { user: true } })
        : null
      if (existingUser && !profile) {
        log(`${demo.displayName}: ${demo.email} belongs to a non-patient account, skipped`)
        continue
      }
      if (!profile) {
        profile = await patients.create(nutritionistId, {
          email: demo.email,
          displayName: demo.displayName,
          password: patientPassword,
          ...demo.assessment,
        })
      }
      if (!demo.plan) {
        log(`${demo.displayName}: ready (no plan by design)`)
        continue
      }

      const activePlan = await dataSource
        .getRepository(MealPlan)
        .findOne({ where: { patientProfile: { id: profile.id }, status: MealPlanStatus.Active } })
      const planStartDate = activePlan?.startDate ?? (await createDemoPlan(profile.id, demo.plan))

      const patientUserId = profile.user.id
      const firstLogDate = [addCalendarDays(today, -demo.plan.startedDaysAgo), planStartDate].sort().at(-1)!
      const loggedDates = new Set(
        (await dataSource.getRepository(MealCompletionLog).find({ where: { patientProfile: { id: profile.id } } })).map(
          (entry) => entry.actualDate,
        ),
      )
      const skipped = new Set((SKIPPED_DAYS[demo.email] ?? []).map((daysAgo) => addCalendarDays(today, -daysAgo)))
      let addedLogs = 0
      for (let date = firstLogDate; date < today; date = addCalendarDays(date, 1)) {
        if (loggedDates.has(date)) continue
        const status = skipped.has(date) ? MealCompletionStatus.Skipped : MealCompletionStatus.Completed
        await mealLogs.upsertDayForPatient(patientUserId, date, { status })
        addedLogs++
      }
      const weighedDates = new Set(
        (await dataSource.getRepository(WeightEntry).find({ where: { patientProfile: { id: profile.id } } })).map(
          (entry) => entry.recordedDate,
        ),
      )
      let addedWeights = 0
      for (const [daysAgo, weightKg] of WEIGHTS[demo.email] ?? []) {
        const date = addCalendarDays(today, -daysAgo)
        if (weighedDates.has(date) || date < planStartDate) continue
        await weights.upsertForPatient(patientUserId, date, { weightKg })
        addedWeights++
      }
      log(
        `${demo.displayName}: active plan from ${planStartDate}, ${addedLogs} day(s) of logs and ` +
          `${addedWeights} weight(s) added`,
      )
    }

    async function createDemoPlan(
      patientProfileId: string,
      demoPlan: NonNullable<(typeof demoPatients)[number]['plan']>,
    ) {
      const candidate: GeneratedMealPlanCandidate = {
        status: 'candidate',
        numberOfDays: demoWeekMenu.length,
        mealsPerDay: demoWeekMenu[0].length,
        days: demoWeekMenu.map((meals, index) => ({
          dayNumber: index + 1,
          meals: meals.map((meal) => ({
            mealType: meal.mealType,
            title: meal.title,
            foodIds: meal.foods.map((key) => foodIds.get(key)!),
          })),
        })),
      }
      const input = Object.assign(new GenerateMealPlanDto(), {
        numberOfDays: demoWeekMenu.length,
        startDate: addCalendarDays(today, -demoPlan.startedDaysAgo),
        isRecurring: true,
        effectiveUntil: addCalendarDays(today, 35),
        ...demoPlan.targets,
      })
      const plan = await plans.optimizeGeminiCandidate(patientProfileId, nutritionistId, candidate, input)
      if (plan.status !== MealPlanStatus.Validated) throw new Error('A demo plan failed validation')
      // The menu is fixed rather than generated by Gemini; portions still come from the solver.
      plan.generationSource = MealPlanGenerationSource.Manual
      plan.notes = 'Demo plan: fixed 7-day menu with solver-calculated portions.'
      const saved = await plans.saveValidatedCandidate(plan, nutritionistId)
      await plans.approve(saved.id, nutritionistId, 'Approved by the demo seed script')
      return input.startDate!
    }

    const review = await adaptiveReview.run({ trigger: 'manual', nutritionistId })
    log(
      `Adaptive review: ${review.proposalsCreated} proposal(s) created, ${review.deferred} deferred, ` +
        `${review.alreadyPending} already pending, ${review.failed} failed`,
    )
    log(`Done. Nutritionist: ${DEMO_NUTRITIONIST_EMAIL} | Patients: ${demoPatients.map((p) => p.email).join(', ')}`)
  } finally {
    await app.close()
  }
}

main().catch((error: unknown) => {
  console.error('[seed:demo] failed:', error instanceof Error ? (error.stack ?? error.message) : String(error))
  process.exitCode = 1
})
