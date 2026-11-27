import { ConflictException, Injectable, Logger } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { InjectDataSource } from '@nestjs/typeorm'
import { DataSource } from 'typeorm'

import { AuditHistoryService } from '../audit-history/audit-history.service'
import { MealPlanStatus } from '../meal-plans/entities/meal-plan-status.enum'
import { MealPlan } from '../meal-plans/entities/meal-plan.entity'
import { AdaptiveEnergyService } from './adaptive-energy.service'
import { EnergyAdjustmentProposalStatus } from './entities/energy-adjustment-proposal-status.enum'
import { EnergyAdjustmentProposal } from './entities/energy-adjustment-proposal.entity'

export const ADAPTIVE_REVIEW_CRON = '0 6 * * 1'
export const ADAPTIVE_REVIEW_LOCK_KEY = 173205082

export type AdaptiveReviewTrigger = 'schedule' | 'manual'

export type AdaptiveReviewRunResult = {
  status: 'completed' | 'skipped' | 'failed'
  trigger: AdaptiveReviewTrigger
  patientsChecked: number
  proposalsCreated: number
  deferred: number
  alreadyPending: number
  failed: number
}

type Candidate = { patientProfileId: string; nutritionistId: string }

@Injectable()
export class AdaptiveReviewSchedulerService {
  private readonly logger = new Logger(AdaptiveReviewSchedulerService.name)

  constructor(
    @InjectDataSource() private readonly source: DataSource,
    private readonly adaptiveEnergy: AdaptiveEnergyService,
    private readonly auditHistory: AuditHistoryService,
  ) {}

  @Cron(ADAPTIVE_REVIEW_CRON, { name: 'adaptive-energy-review', timeZone: 'UTC' })
  async runScheduled() {
    await this.run({ trigger: 'schedule' })
  }

  async run(
    options: { trigger?: AdaptiveReviewTrigger; nutritionistId?: string } = {},
  ): Promise<AdaptiveReviewRunResult> {
    const trigger = options.trigger ?? 'schedule'
    const result: AdaptiveReviewRunResult = {
      status: 'completed',
      trigger,
      patientsChecked: 0,
      proposalsCreated: 0,
      deferred: 0,
      alreadyPending: 0,
      failed: 0,
    }
    const runner = this.source.createQueryRunner()
    try {
      await runner.connect()
      const [lock] = await runner.query('SELECT pg_try_advisory_lock($1) AS acquired', [ADAPTIVE_REVIEW_LOCK_KEY])
      if (!lock?.acquired) {
        this.logger.log(`Adaptive review (${trigger}): skipped; another run is processing`)
        return { ...result, status: 'skipped' }
      }
      try {
        await this.review(trigger, options.nutritionistId, result)
      } finally {
        await runner.query('SELECT pg_advisory_unlock($1)', [ADAPTIVE_REVIEW_LOCK_KEY])
      }
    } catch (error) {
      this.logger.error(`Adaptive review (${trigger}): failed (${this.errorName(error)})`)
      return { ...result, status: 'failed' }
    } finally {
      await runner.release()
    }
    this.logger.log(
      `Adaptive review (${trigger}): checked=${result.patientsChecked}; proposals=${result.proposalsCreated}; ` +
        `deferred=${result.deferred}; alreadyPending=${result.alreadyPending}; failed=${result.failed}`,
    )
    return result
  }

  private async review(
    trigger: AdaptiveReviewTrigger,
    nutritionistId: string | undefined,
    result: AdaptiveReviewRunResult,
  ) {
    const { candidates, pendingCount } = await this.loadCandidates(nutritionistId)
    result.patientsChecked = candidates.length + pendingCount
    result.alreadyPending = pendingCount

    for (const candidate of candidates) {
      let outcome: Awaited<ReturnType<AdaptiveEnergyService['assess']>>
      try {
        outcome = await this.adaptiveEnergy.assess(candidate.patientProfileId, candidate.nutritionistId)
      } catch (error) {
        if (error instanceof ConflictException) result.alreadyPending++
        else {
          result.failed++
          this.logger.warn(`Adaptive review (${trigger}): one patient assessment failed (${this.errorName(error)})`)
        }
        continue
      }
      if (outcome.outcome !== 'proposal') {
        result.deferred++
        continue
      }
      result.proposalsCreated++
      try {
        await this.auditHistory.record(this.source.manager, {
          actorUserId: candidate.nutritionistId,
          action: 'energy_adjustment_proposal.created',
          subjectType: 'energy_adjustment_proposal',
          subjectId: outcome.proposal.id,
          previousState: null,
          resultingState: EnergyAdjustmentProposalStatus.Pending,
          reason: 'Raised by the weekly adaptive-energy review; awaiting nutritionist approval',
          context: {
            trigger: trigger === 'schedule' ? 'weekly_adaptive_review' : 'manual_adaptive_review',
            currentEnergyKcal: outcome.proposal.currentEnergyKcal,
            proposedEnergyKcal: outcome.proposal.proposedEnergyKcal,
          },
        })
      } catch (error) {
        this.logger.warn(
          `Adaptive review (${trigger}): proposal saved but audit entry failed (${this.errorName(error)})`,
        )
      }
    }
  }

  private async loadCandidates(nutritionistId?: string) {
    const ownerFilter = nutritionistId ? { nutritionist: { id: nutritionistId } } : {}
    const activePlans = await this.source.getRepository(MealPlan).find({
      where: { status: MealPlanStatus.Active, ...ownerFilter },
      relations: { nutritionist: true, patientProfile: true },
      select: { id: true, nutritionist: { id: true }, patientProfile: { id: true } },
    })
    const pending = await this.source.getRepository(EnergyAdjustmentProposal).find({
      where: { status: EnergyAdjustmentProposalStatus.Pending, ...ownerFilter },
      relations: { nutritionist: true, patientProfile: true },
      select: { id: true, nutritionist: { id: true }, patientProfile: { id: true } },
    })
    const key = (patientProfileId: string, ownerId: string) => `${patientProfileId}:${ownerId}`
    const pendingKeys = new Set(pending.map((proposal) => key(proposal.patientProfile.id, proposal.nutritionist.id)))
    const candidates = new Map<string, Candidate>()
    const skippedPending = new Set<string>()
    for (const plan of activePlans) {
      const id = key(plan.patientProfile.id, plan.nutritionist.id)
      if (pendingKeys.has(id)) skippedPending.add(id)
      else candidates.set(id, { patientProfileId: plan.patientProfile.id, nutritionistId: plan.nutritionist.id })
    }
    return { candidates: [...candidates.values()], pendingCount: skippedPending.size }
  }

  private errorName(error: unknown) {
    return error instanceof Error ? error.name : 'UnknownError'
  }
}
