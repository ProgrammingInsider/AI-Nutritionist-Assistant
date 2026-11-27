import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { GenerateMealPlanDto } from './dto/generate-meal-plan.dto'
import { MealPlanGenerationEscalation } from './entities/meal-plan-generation-escalation.entity'
import { MealPlanStatus } from './entities/meal-plan-status.enum'
import { GeminiMealCandidateService, type GeneratedMealPlanCandidate } from './gemini-meal-candidate.service'
import { MealPlansService } from './meal-plans.service'
import { PlanDaysInfeasibleException } from './plan-days-infeasible.exception'

const MAX_GENERATION_ATTEMPTS = 3

type AttemptRecord = {
  attempt: number
  outcome: 'validation_failed' | 'generation_or_optimization_failed'
  reason: string
  validationSummary?: Record<string, unknown> | null
}

@Injectable()
export class MealPlanRecoveryWorkflowService {
  constructor(
    private readonly candidates: GeminiMealCandidateService,
    private readonly plans: MealPlansService,
    @InjectRepository(MealPlanGenerationEscalation)
    private readonly escalations: Repository<MealPlanGenerationEscalation>,
  ) {}

  async generateValidatedPlan(patientProfileId: string, nutritionistId: string, input: GenerateMealPlanDto) {
    const attempts: AttemptRecord[] = []
    let recoveryInstruction: string | undefined
    const solvedDays = new Map<number, GeneratedMealPlanCandidate['days'][number]>()

    for (let attempt = 1; attempt <= MAX_GENERATION_ATTEMPTS; attempt += 1) {
      let candidate: GeneratedMealPlanCandidate | undefined
      try {
        const generated = await this.candidates.generate(patientProfileId, nutritionistId, input, recoveryInstruction)
        candidate = { ...generated, days: generated.days.map((day) => solvedDays.get(day.dayNumber) ?? day) }
        const plan = await this.plans.optimizeGeminiCandidate(patientProfileId, nutritionistId, candidate, input)
        if (plan.status === MealPlanStatus.Validated) {
          const saved = await this.plans.saveValidatedCandidate(plan, nutritionistId)
          return { outcome: 'validated' as const, attemptsUsed: attempt, plan: saved }
        }

        const reason = this.getValidationReason(plan.validationSummary)
        attempts.push({ attempt, outcome: 'validation_failed', reason, validationSummary: plan.validationSummary })
        recoveryInstruction = this.buildRecoveryInstruction(reason)
      } catch (error) {
        let reason = this.getErrorMessage(error)
        if (error instanceof PlanDaysInfeasibleException && candidate) {
          for (const day of candidate.days)
            if (!error.failedDays.includes(day.dayNumber)) solvedDays.set(day.dayNumber, day)
          const kept = [...solvedDays.keys()].sort((a, b) => a - b)
          if (kept.length) reason += ` (days ${kept.join(', ')} are solved and kept)`
        }
        attempts.push({ attempt, outcome: 'generation_or_optimization_failed', reason })
        recoveryInstruction = this.buildRecoveryInstruction(reason)
      }
    }

    const escalation = await this.escalations.save(
      this.escalations.create({
        patientProfile: { id: patientProfileId },
        nutritionist: { id: nutritionistId },
        attemptCount: MAX_GENERATION_ATTEMPTS,
        reason: 'No valid meal plan could be produced after three bounded attempts',
        attempts,
        status: 'open',
      }),
    )
    return { outcome: 'escalated' as const, attemptsUsed: MAX_GENERATION_ATTEMPTS, escalation }
  }

  async recoverAfterTargetChange(planId: string, nutritionistId: string) {
    const plan = await this.plans.findOneForNutritionist(planId, nutritionistId)
    return this.generateValidatedPlan(plan.patientProfile.id, nutritionistId, {
      numberOfDays: plan.numberOfDays,
      ...(plan.startDate ? { startDate: plan.startDate } : {}),
      isRecurring: plan.isRecurring,
      ...(plan.isRecurring && plan.effectiveUntil ? { effectiveUntil: plan.effectiveUntil } : {}),
      dailyEnergyKcal: plan.dailyEnergyKcal,
      ...(plan.dailyProteinG !== null ? { dailyProteinG: plan.dailyProteinG } : {}),
      ...(plan.dailyCarbohydratesG !== null ? { dailyCarbohydratesG: plan.dailyCarbohydratesG } : {}),
      ...(plan.dailyFatG !== null ? { dailyFatG: plan.dailyFatG } : {}),
      ...(plan.dailyFibreG !== null ? { dailyFibreG: plan.dailyFibreG } : {}),
      ...(plan.dailyBudget !== null ? { dailyBudget: plan.dailyBudget } : {}),
      ...(plan.currency ? { currency: plan.currency } : {}),
    })
  }

  private getValidationReason(summary: Record<string, unknown> | null) {
    if (!summary) return 'The candidate did not produce a validation summary'
    return 'The candidate failed one or more required validation checks'
  }

  private buildRecoveryInstruction(reason: string) {
    return [
      'A previous candidate could not be optimized and validated.',
      `Reason: ${reason}`,
      'Change the foods of every day named in the reason (or every day if none is named), so each of those days can reach its targets, following the advice in the reason. Keep the days that are not named.',
      'Choose a materially different combination of eligible food IDs where needed while preserving all required meal counts and exclusions.',
    ].join(' ')
  }

  private getErrorMessage(error: unknown) {
    return error instanceof Error ? error.message : 'Unknown generation or optimization failure'
  }
}
