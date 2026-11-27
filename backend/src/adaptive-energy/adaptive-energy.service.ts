import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm'
import { DataSource, Repository } from 'typeorm'

import { AuditHistoryService } from '../audit-history/audit-history.service'
import { GenerateMealPlanDto } from '../meal-plans/dto/generate-meal-plan.dto'
import { MealPlan } from '../meal-plans/entities/meal-plan.entity'
import { MealPlanRecoveryWorkflowService } from '../meal-plans/meal-plan-recovery-workflow.service'
import { User } from '../users/entities/user.entity'
import { AdaptiveEnergyExplanationService } from './adaptive-energy-explanation.service'
import { AdaptiveEnergyModelService } from './adaptive-energy-model.service'
import { EnergyAdjustmentProposal } from './entities/energy-adjustment-proposal.entity'
import { EnergyAdjustmentProposalStatus } from './entities/energy-adjustment-proposal-status.enum'
import type { AssessAdaptiveEnergyDto } from './dto/assess-adaptive-energy.dto'

@Injectable()
export class AdaptiveEnergyService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(EnergyAdjustmentProposal) private readonly proposals: Repository<EnergyAdjustmentProposal>,
    private readonly model: AdaptiveEnergyModelService,
    private readonly explanation: AdaptiveEnergyExplanationService,
    private readonly recoveryWorkflow: MealPlanRecoveryWorkflowService,
    private readonly auditHistory: AuditHistoryService,
  ) {}

  async assess(patientProfileId: string, nutritionistId: string, input: AssessAdaptiveEnergyDto = {}) {
    const assessment = await this.model.assess(patientProfileId, nutritionistId, input)
    if (assessment.outcome === 'deferred') return assessment

    const existing = await this.proposals.findOne({
      where: {
        patientProfile: { id: patientProfileId },
        nutritionist: { id: nutritionistId },
        status: EnergyAdjustmentProposalStatus.Pending,
      },
    })
    if (existing) {
      throw new ConflictException('A pending energy-adjustment proposal already exists for this patient')
    }

    const explanation = await this.explanation.create({
      currentEnergyKcal: assessment.currentEnergyKcal,
      proposedEnergyKcal: assessment.proposedEnergyKcal,
      adjustmentKcal: assessment.adjustmentKcal,
      evidence: assessment.evidence,
      uncertainty: assessment.uncertainty,
    })
    const proposal = await this.proposals.save(
      this.proposals.create({
        patientProfile: { id: patientProfileId },
        nutritionist: { id: nutritionistId } as User,
        sourceMealPlan: assessment.sourcePlan,
        resultingMealPlan: null,
        currentEnergyKcal: assessment.currentEnergyKcal,
        proposedEnergyKcal: assessment.proposedEnergyKcal,
        adjustmentKcal: assessment.adjustmentKcal,
        status: EnergyAdjustmentProposalStatus.Pending,
        confidence: assessment.confidence,
        evidence: assessment.evidence,
        uncertainty: assessment.uncertainty,
        explanation,
        reviewedBy: null,
        reviewReason: null,
        reviewedAt: null,
      }),
    )
    return { outcome: 'proposal' as const, proposal }
  }

  async findForNutritionist(patientProfileId: string, nutritionistId: string) {
    return this.proposals.find({
      where: { patientProfile: { id: patientProfileId }, nutritionist: { id: nutritionistId } },
      relations: { sourceMealPlan: true, resultingMealPlan: true, reviewedBy: true },
      order: { createdAt: 'DESC' },
    })
  }

  async approve(id: string, nutritionistId: string, reason?: string) {
    const proposal = await this.findPending(id, nutritionistId)
    const source = await this.loadSourcePlan(proposal)
    const input = this.toGenerationInput(source, proposal.proposedEnergyKcal)
    const generation = await this.recoveryWorkflow.generateValidatedPlan(
      proposal.patientProfile.id,
      nutritionistId,
      input,
    )
    if (generation.outcome === 'escalated') {
      return { outcome: 'recovery_escalated' as const, proposal, escalation: generation.escalation }
    }

    await this.dataSource.transaction(async (manager) => {
      const proposalRepository = manager.getRepository(EnergyAdjustmentProposal)
      const current = await proposalRepository.findOne({ where: { id, nutritionist: { id: nutritionistId } } })
      if (!current || current.status !== EnergyAdjustmentProposalStatus.Pending) {
        throw new ConflictException('This proposal is no longer pending')
      }
      current.status = EnergyAdjustmentProposalStatus.Approved
      current.reviewedBy = { id: nutritionistId } as User
      current.reviewReason = reason?.trim() || null
      current.reviewedAt = new Date()
      current.resultingMealPlan = { id: generation.plan.id } as MealPlan
      await proposalRepository.save(current)
      await this.auditHistory.record(manager, {
        actorUserId: nutritionistId,
        action: 'energy_adjustment_proposal.approved',
        subjectType: 'energy_adjustment_proposal',
        subjectId: current.id,
        previousState: EnergyAdjustmentProposalStatus.Pending,
        resultingState: EnergyAdjustmentProposalStatus.Approved,
        reason,
        context: {
          currentEnergyKcal: current.currentEnergyKcal,
          proposedEnergyKcal: current.proposedEnergyKcal,
          resultingMealPlanId: generation.plan.id,
        },
      })
    })
    return {
      outcome: 'approved' as const,
      proposal: await this.findOneForNutritionist(id, nutritionistId),
      plan: generation.plan,
    }
  }

  async reject(id: string, nutritionistId: string, reason?: string) {
    return this.reviewWithoutGeneration(id, nutritionistId, EnergyAdjustmentProposalStatus.Rejected, reason)
  }

  async defer(id: string, nutritionistId: string, reason?: string) {
    return this.reviewWithoutGeneration(id, nutritionistId, EnergyAdjustmentProposalStatus.Deferred, reason)
  }

  private async reviewWithoutGeneration(
    id: string,
    nutritionistId: string,
    outcome: EnergyAdjustmentProposalStatus.Rejected | EnergyAdjustmentProposalStatus.Deferred,
    reason?: string,
  ) {
    await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(EnergyAdjustmentProposal)
      const proposal = await repository.findOne({ where: { id, nutritionist: { id: nutritionistId } } })
      if (!proposal) throw new NotFoundException('Energy-adjustment proposal not found')
      if (proposal.status !== EnergyAdjustmentProposalStatus.Pending) {
        throw new ConflictException('Only pending energy-adjustment proposals can be reviewed')
      }
      proposal.status = outcome
      proposal.reviewedBy = { id: nutritionistId } as User
      proposal.reviewReason = reason?.trim() || null
      proposal.reviewedAt = new Date()
      await repository.save(proposal)
      await this.auditHistory.record(manager, {
        actorUserId: nutritionistId,
        action: `energy_adjustment_proposal.${outcome}`,
        subjectType: 'energy_adjustment_proposal',
        subjectId: proposal.id,
        previousState: EnergyAdjustmentProposalStatus.Pending,
        resultingState: outcome,
        reason,
      })
    })
    return this.findOneForNutritionist(id, nutritionistId)
  }

  private async findPending(id: string, nutritionistId: string) {
    const proposal = await this.proposals.findOne({
      where: { id, nutritionist: { id: nutritionistId } },
      relations: { patientProfile: true, sourceMealPlan: true },
    })
    if (!proposal) throw new NotFoundException('Energy-adjustment proposal not found')
    if (proposal.status !== EnergyAdjustmentProposalStatus.Pending) {
      throw new ConflictException('Only pending energy-adjustment proposals can be approved')
    }
    return proposal
  }

  private async findOneForNutritionist(id: string, nutritionistId: string) {
    const proposal = await this.proposals.findOne({
      where: { id, nutritionist: { id: nutritionistId } },
      relations: { sourceMealPlan: true, resultingMealPlan: true, reviewedBy: true },
    })
    if (!proposal) throw new NotFoundException('Energy-adjustment proposal not found')
    return proposal
  }

  private async loadSourcePlan(proposal: EnergyAdjustmentProposal) {
    const source = await this.dataSource.getRepository(MealPlan).findOne({ where: { id: proposal.sourceMealPlan.id } })
    if (!source) throw new NotFoundException('Source meal plan not found')
    return source
  }

  private toGenerationInput(source: MealPlan, dailyEnergyKcal: number): GenerateMealPlanDto {
    const energyRatio = source.dailyEnergyKcal > 0 ? dailyEnergyKcal / source.dailyEnergyKcal : 1
    const scale = (grams: number) => Math.round(grams * energyRatio)
    return {
      numberOfDays: source.numberOfDays,
      startDate: new Date().toISOString().slice(0, 10),
      isRecurring: source.isRecurring,
      ...(source.isRecurring && source.effectiveUntil ? { effectiveUntil: source.effectiveUntil } : {}),
      dailyEnergyKcal,
      ...(source.dailyProteinG !== null ? { dailyProteinG: source.dailyProteinG } : {}),
      ...(source.dailyCarbohydratesG !== null ? { dailyCarbohydratesG: scale(source.dailyCarbohydratesG) } : {}),
      ...(source.dailyFatG !== null ? { dailyFatG: scale(source.dailyFatG) } : {}),
      ...(source.dailyFibreG !== null ? { dailyFibreG: source.dailyFibreG } : {}),
      ...(source.dailyBudget !== null ? { dailyBudget: source.dailyBudget } : {}),
      ...(source.currency ? { currency: source.currency } : {}),
    }
  }
}
