import { Injectable, NotFoundException } from '@nestjs/common'
import { InjectDataSource } from '@nestjs/typeorm'
import { DataSource, LessThanOrEqual } from 'typeorm'
import { PatientProfile } from '../patients/entities/patient-profile.entity'
import { MealPlan } from '../meal-plans/entities/meal-plan.entity'
import { MealPlanStatus } from '../meal-plans/entities/meal-plan-status.enum'
import { EnergyAdjustmentProposal } from '../adaptive-energy/entities/energy-adjustment-proposal.entity'
import { EnergyAdjustmentProposalStatus } from '../adaptive-energy/entities/energy-adjustment-proposal-status.enum'
import { MonitoringRecord } from '../follow-ups/entities/monitoring-record.entity'
import { MealCompletionLog } from '../meal-logs/entities/meal-completion-log.entity'
import { WeightEntry } from '../weight-entries/entities/weight-entry.entity'
import { addCalendarDays, scheduledDayNumber, todayDate } from '../meal-plans/meal-plan-schedule'
import { PLAN_EXPIRY_NOTICE_DAYS } from '../monitoring/monitoring-config'
import type { AttentionType, NutritionistDashboardDto, PatientDashboardDto } from './dashboard.dto'

const PREVIEW_LIMIT = 5

@Injectable()
export class DashboardService {
  constructor(@InjectDataSource() private readonly source: DataSource) {}

  async nutritionist(userId: string, date = todayDate()): Promise<NutritionistDashboardDto> {
    const patients = this.source.getRepository(PatientProfile).count({ where: { nutritionist: { id: userId } } })
    const plans = this.source
      .getRepository(MealPlan)
      .createQueryBuilder('plan')
      .innerJoinAndSelect('plan.patientProfile', 'patient')
      .innerJoinAndSelect('patient.user', 'patientUser')
      .where('plan.nutritionist_id = :userId AND patient.nutritionist_id = :userId', { userId })
    const active = plans
      .clone()
      .andWhere('plan.status = :status AND plan.startDate <= :date AND plan.effectiveUntil >= :date', {
        status: MealPlanStatus.Active,
        date,
      })
    const pending = plans
      .clone()
      .andWhere('plan.status = :status', { status: MealPlanStatus.Validated })
      .andWhere('(plan.effectiveUntil IS NULL OR plan.effectiveUntil >= :date)', { date })
    const expiring = active
      .clone()
      .andWhere('plan.effectiveUntil <= :end', { end: addCalendarDays(date, PLAN_EXPIRY_NOTICE_DAYS) })
    const proposals = this.source
      .getRepository(EnergyAdjustmentProposal)
      .createQueryBuilder('proposal')
      .innerJoinAndSelect('proposal.patientProfile', 'patient')
      .innerJoinAndSelect('patient.user', 'patientUser')
      .where('proposal.nutritionist_id = :userId AND patient.nutritionist_id = :userId AND proposal.status = :status', {
        userId,
        status: EnergyAdjustmentProposalStatus.Pending,
      })
    const monitoring = this.source
      .getRepository(MonitoringRecord)
      .createQueryBuilder('record')
      .innerJoinAndSelect('record.patient', 'patient')
      .innerJoinAndSelect('patient.user', 'patientUser')
      .where('patient.nutritionist_id = :userId AND record.status = :status', { userId, status: 'open' })
    const monitoringGroup = async (type: 'difficulty' | 'follow_up' | 'progress') => {
      const query = monitoring.clone().andWhere('record.kind = :kind', { kind: type })
      if (type === 'follow_up') query.andWhere('record.dueDate < :date', { date })
      const [rows, total] = await query
        .select(['record.id', 'record.dueDate', 'record.createdAt', 'patient.id', 'patientUser.displayName'])
        .orderBy(type === 'follow_up' ? 'record.dueDate' : 'record.createdAt', 'ASC')
        .addOrderBy('record.id', 'ASC')
        .take(PREVIEW_LIMIT)
        .getManyAndCount()
      return {
        type,
        total,
        items: rows.map((row) => ({
          id: row.id,
          patientId: row.patient.id,
          patientName: row.patient.user.displayName,
          date: row.dueDate ?? row.createdAt.toISOString().slice(0, 10),
        })),
      }
    }
    const planGroup = async (type: 'plan_review' | 'plan_expiry', query: typeof plans) => {
      const [rows, total] = await query
        .select(['plan.id', 'plan.effectiveUntil', 'plan.createdAt', 'patient.id', 'patientUser.displayName'])
        .orderBy(type === 'plan_expiry' ? 'plan.effectiveUntil' : 'plan.createdAt', 'ASC')
        .addOrderBy('plan.id', 'ASC')
        .take(PREVIEW_LIMIT)
        .getManyAndCount()
      return {
        type,
        total,
        items: rows.map((row) => ({
          id: row.id,
          patientId: row.patientProfile.id,
          patientName: row.patientProfile.user.displayName,
          date: type === 'plan_expiry' ? row.effectiveUntil! : row.createdAt.toISOString().slice(0, 10),
        })),
      }
    }
    const proposalGroup = async () => {
      const [rows, total] = await proposals
        .select(['proposal.id', 'proposal.createdAt', 'patient.id', 'patientUser.displayName'])
        .orderBy('proposal.createdAt', 'ASC')
        .addOrderBy('proposal.id', 'ASC')
        .take(PREVIEW_LIMIT)
        .getManyAndCount()
      return {
        type: 'adaptive_review' as AttentionType,
        total,
        items: rows.map((row) => ({
          id: row.id,
          patientId: row.patientProfile.id,
          patientName: row.patientProfile.user.displayName,
          date: row.createdAt.toISOString().slice(0, 10),
        })),
      }
    }
    const [patientCount, activeCount, difficulty, followUp, progress, planReview, adaptiveReview, planExpiry] =
      await Promise.all([
        patients,
        active.getCount(),
        monitoringGroup('difficulty'),
        monitoringGroup('follow_up'),
        monitoringGroup('progress'),
        planGroup('plan_review', pending),
        proposalGroup(),
        planGroup('plan_expiry', expiring),
      ])
    return {
      date,
      counts: {
        patients: patientCount,
        activePlans: activeCount,
        pendingPlans: planReview.total,
        pendingProposals: adaptiveReview.total,
      },
      attentionGroups: [difficulty, followUp, progress, planReview, adaptiveReview, planExpiry],
      previewLimit: PREVIEW_LIMIT,
    }
  }

  async patient(userId: string, date = todayDate()): Promise<PatientDashboardDto> {
    const profile = await this.source
      .getRepository(PatientProfile)
      .findOne({ where: { user: { id: userId } }, select: { id: true } })
    if (!profile) throw new NotFoundException('Patient profile not found')
    const [plan, weight] = await Promise.all([
      this.source
        .getRepository(MealPlan)
        .createQueryBuilder('plan')
        .leftJoinAndSelect('plan.days', 'day')
        .leftJoinAndSelect('day.meals', 'meal')
        .where('plan.patient_profile_id = :patientId AND plan.status = :status', {
          patientId: profile.id,
          status: MealPlanStatus.Active,
        })
        .andWhere('plan.startDate <= :date AND plan.effectiveUntil >= :date', { date })
        .select([
          'plan.id',
          'plan.startDate',
          'plan.effectiveUntil',
          'plan.numberOfDays',
          'plan.isRecurring',
          'plan.dailyEnergyKcal',
          'plan.updatedAt',
          'day.id',
          'day.dayNumber',
          'meal.id',
        ])
        .orderBy('plan.updatedAt', 'DESC')
        .addOrderBy('plan.id', 'DESC')
        .getOne(),
      this.source.getRepository(WeightEntry).findOne({
        where: { patientProfile: { id: profile.id }, recordedDate: LessThanOrEqual(date) },
        select: { id: true, weightKg: true, recordedDate: true },
        order: { recordedDate: 'DESC' },
      }),
    ])
    const latestWeight = weight ? { weightKg: weight.weightKg, recordedDate: weight.recordedDate } : null
    if (!plan) return { date, currentPlan: null, latestWeight, mealProgress: { total: 0, completed: 0, recorded: 0 } }
    const mealIds = new Set(
      plan.days.find((day) => day.dayNumber === scheduledDayNumber(plan, date))?.meals.map((meal) => meal.id) ?? [],
    )
    const logs = await this.source.getRepository(MealCompletionLog).find({
      where: { patientProfile: { id: profile.id }, mealPlan: { id: plan.id }, actualDate: date },
      relations: { mealPlanMeal: true },
      select: { id: true, status: true, mealPlanMeal: { id: true } },
    })
    const scheduledLogs = new Map(
      logs.filter((log) => mealIds.has(log.mealPlanMeal.id)).map((log) => [log.mealPlanMeal.id, log]),
    )
    return {
      date,
      currentPlan: {
        id: plan.id,
        startDate: plan.startDate!,
        effectiveUntil: plan.effectiveUntil!,
        numberOfDays: plan.numberOfDays,
        isRecurring: plan.isRecurring,
        dailyEnergyKcal: plan.dailyEnergyKcal,
      },
      latestWeight,
      mealProgress: {
        total: mealIds.size,
        completed: [...scheduledLogs.values()].filter((log) => log.status === 'completed').length,
        recorded: scheduledLogs.size,
      },
    }
  }
}
