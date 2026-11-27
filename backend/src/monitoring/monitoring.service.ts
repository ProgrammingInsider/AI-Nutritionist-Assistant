import { Injectable, Logger } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm'
import { DataSource, EntityManager, In, Repository } from 'typeorm'

import { MealPlan } from '../meal-plans/entities/meal-plan.entity'
import { MealPlanStatus } from '../meal-plans/entities/meal-plan-status.enum'
import { MealCompletionLog } from '../meal-logs/entities/meal-completion-log.entity'
import { WeightEntry } from '../weight-entries/entities/weight-entry.entity'
import { EnergyAdjustmentProposal } from '../adaptive-energy/entities/energy-adjustment-proposal.entity'
import { EnergyAdjustmentProposalStatus } from '../adaptive-energy/entities/energy-adjustment-proposal-status.enum'
import { NotificationsService } from '../notifications/notifications.service'
import { addCalendarDays } from '../meal-plans/meal-plan-schedule'
import { MonitoringRun } from './entities/monitoring-run.entity'
import { MONITORING_CRON, MONITORING_TIMEZONE, monitoringDate } from './monitoring-config'
import { collectMonitoringAlerts, type MonitoringSnapshot } from './monitoring-rules'
import { FollowUpsService } from '../follow-ups/follow-ups.service'

export const MONITORING_LOCK_KEY = 173205081

@Injectable()
export class MonitoringService {
  private readonly logger = new Logger(MonitoringService.name)
  constructor(
    @InjectDataSource() private readonly source: DataSource,
    @InjectRepository(MonitoringRun) private readonly runs: Repository<MonitoringRun>,
    private readonly notifications: NotificationsService,
    private readonly followUps: FollowUpsService,
  ) {}

  @Cron(MONITORING_CRON, { name: 'notification-monitoring', timeZone: MONITORING_TIMEZONE })
  async runScheduled() {
    return this.run()
  }

  async run(now = new Date()) {
    let run: MonitoringRun
    try {
      run = await this.runs.save(
        this.runs.create({
          monitoringDate: monitoringDate(now),
          timeZone: MONITORING_TIMEZONE,
          startedAt: now,
          finishedAt: null,
          status: 'running',
          patientsChecked: 0,
          notificationsCreated: 0,
          duplicatesSkipped: 0,
          errorCode: null,
          reason: null,
        }),
      )
    } catch {
      this.logger.error('Monitoring run could not be recorded. Check database availability and pending migrations.')
      return
    }
    try {
      const result = await this.source.transaction(async (manager) => {
        const [lock] = await manager.query('SELECT pg_try_advisory_xact_lock($1) AS acquired', [MONITORING_LOCK_KEY])
        if (!lock.acquired) {
          await manager.getRepository(MonitoringRun).update(run.id, {
            status: 'skipped',
            finishedAt: new Date(),
            reason: 'Another monitoring run is processing',
          })
          return { status: 'skipped' as const, patientsChecked: 0, notificationsCreated: 0, duplicatesSkipped: 0 }
        }
        const snapshot = await this.loadSnapshot(manager, run.monitoringDate)
        const { alerts } = collectMonitoringAlerts(snapshot, run.monitoringDate)
        const checkedPatients = new Set(
          [...snapshot.activePlans, ...snapshot.pendingPlans, ...snapshot.pendingProposals].map(
            (entry) => entry.patientProfile.id,
          ),
        )
        let notificationsCreated = 0
        let duplicatesSkipped = 0
        for (const alert of alerts) {
          const result = await this.notifications.create(alert, manager)
          if (result.created) notificationsCreated++
          else duplicatesSkipped++
        }
        const followUpStats = await this.followUps.monitor(manager, run.monitoringDate, checkedPatients)
        notificationsCreated += followUpStats.created
        duplicatesSkipped += followUpStats.duplicates
        const stats = {
          status: 'completed' as const,
          patientsChecked: checkedPatients.size,
          notificationsCreated,
          duplicatesSkipped,
        }
        await manager.getRepository(MonitoringRun).update(run.id, { ...stats, finishedAt: new Date() })
        return stats
      })
      this.logger.log(
        `Monitoring run ${run.id}: ${result.status}; created=${result.notificationsCreated}; duplicates=${result.duplicatesSkipped}`,
      )
      return { id: run.id, ...result }
    } catch (error) {
      const code =
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        typeof error.code === 'string' &&
        /^[A-Z0-9_]{1,40}$/.test(error.code)
          ? error.code
          : 'MONITORING_FAILED'
      try {
        await this.runs.update(run.id, {
          status: 'failed',
          finishedAt: new Date(),
          errorCode: code,
          reason: 'Monitoring failed; alerts from this run were rolled back',
        })
      } catch {
        this.logger.error(`Monitoring run ${run.id}: failed; could not update run record`)
      }
      this.logger.error(`Monitoring run ${run.id}: failed (${code})`)
      return { id: run.id, status: 'failed' as const }
    }
  }

  private async loadSnapshot(manager: EntityManager, today: string): Promise<MonitoringSnapshot> {
    const plans = manager.getRepository(MealPlan)
    const activePlans = await plans.find({
      where: { status: MealPlanStatus.Active },
      relations: { nutritionist: true, patientProfile: { user: true }, days: { meals: true } },
      select: {
        id: true,
        status: true,
        startDate: true,
        effectiveUntil: true,
        numberOfDays: true,
        isRecurring: true,
        updatedAt: true,
        nutritionist: { id: true },
        patientProfile: { id: true, user: { id: true } },
        days: { id: true, dayNumber: true, meals: { id: true } },
      },
      order: { updatedAt: 'DESC', id: 'DESC' },
    })
    const pendingPlans = await plans.find({
      where: { status: MealPlanStatus.Validated },
      relations: { nutritionist: true, patientProfile: { user: true } },
      select: {
        id: true,
        status: true,
        startDate: true,
        effectiveUntil: true,
        numberOfDays: true,
        isRecurring: true,
        nutritionist: { id: true },
        patientProfile: { id: true, user: { id: true } },
      },
    })
    const pendingProposals = await manager.getRepository(EnergyAdjustmentProposal).find({
      where: { status: EnergyAdjustmentProposalStatus.Pending },
      relations: { nutritionist: true, patientProfile: true },
      select: { id: true, nutritionist: { id: true }, patientProfile: { id: true } },
    })
    const loggedMeals = new Set<string>()
    const latestWeights = new Map<string, string>()
    if (activePlans.length) {
      const logs = await manager.getRepository(MealCompletionLog).find({
        where: { mealPlan: { id: In(activePlans.map((plan) => plan.id)) }, actualDate: addCalendarDays(today, -1) },
        relations: { mealPlan: true, mealPlanMeal: true },
        select: { id: true, mealPlan: { id: true }, mealPlanMeal: { id: true } },
      })
      for (const log of logs) loggedMeals.add(`${log.mealPlan.id}:${log.mealPlanMeal.id}`)
      const rows = await manager
        .getRepository(WeightEntry)
        .createQueryBuilder('weight')
        .select('weight.patient_profile_id', 'patientId')
        .addSelect("TO_CHAR(MAX(weight.recorded_date), 'YYYY-MM-DD')", 'latestDate')
        .where('weight.patient_profile_id IN (:...patientIds)', {
          patientIds: [...new Set(activePlans.map((plan) => plan.patientProfile.id))],
        })
        .andWhere('weight.recorded_date <= :today', { today })
        .groupBy('weight.patient_profile_id')
        .getRawMany<{ patientId: string; latestDate: string }>()
      for (const row of rows) latestWeights.set(row.patientId, row.latestDate)
    }
    return { activePlans, pendingPlans, pendingProposals, loggedMeals, latestWeights }
  }
}
