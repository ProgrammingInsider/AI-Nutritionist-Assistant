import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { InjectDataSource } from '@nestjs/typeorm'
import { Between, DataSource, EntityManager, LessThan } from 'typeorm'
import { PatientProfile } from '../patients/entities/patient-profile.entity'
import { MealPlan } from '../meal-plans/entities/meal-plan.entity'
import { MealPlanStatus } from '../meal-plans/entities/meal-plan-status.enum'
import { MealCompletionLog } from '../meal-logs/entities/meal-completion-log.entity'
import { WeightEntry } from '../weight-entries/entities/weight-entry.entity'
import { AuditHistoryService } from '../audit-history/audit-history.service'
import { NotificationsService } from '../notifications/notifications.service'
import { NotificationType } from '../notifications/notification-types'
import { addCalendarDays, todayDate } from '../meal-plans/meal-plan-schedule'
import { MonitoringRecord } from './entities/monitoring-record.entity'
import { ProgressSettings } from './entities/progress-settings.entity'
import { assessProgress } from './progress-rule'
import type { CreateFollowUpDto, ReportDifficultyDto, UpdateProgressSettingsDto } from './follow-up.dto'

@Injectable()
export class FollowUpsService {
  constructor(
    @InjectDataSource() private readonly source: DataSource,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditHistoryService,
  ) {}

  async profile(manager: EntityManager, userId: string, patientId?: string) {
    const profile = await manager.getRepository(PatientProfile).findOne({
      where: patientId ? { id: patientId, nutritionist: { id: userId } } : { user: { id: userId } },
      relations: { nutritionist: true },
    })
    if (!profile) throw new NotFoundException('Patient not found')
    return profile
  }

  async myReports(userId: string) {
    const profile = await this.profile(this.source.manager, userId)
    const rows = await this.source
      .getRepository(MonitoringRecord)
      .find({ where: { patientId: profile.id, kind: 'difficulty' }, order: { createdAt: 'DESC', id: 'DESC' } })
    return rows.map(({ id, category, note, status, createdAt, reviewedAt, reviewNote }) => ({
      id,
      category,
      note,
      status,
      createdAt,
      reviewedAt,
      reviewNote,
    }))
  }

  async report(userId: string, input: ReportDifficultyDto) {
    return this.source.transaction(async (manager) => {
      const profile = await this.profile(manager, userId)
      const row = await manager.getRepository(MonitoringRecord).save(
        manager.getRepository(MonitoringRecord).create({
          patientId: profile.id,
          kind: 'difficulty',
          category: input.category,
          note: input.note.trim(),
          status: 'open',
        }),
      )
      await this.audit.record(manager, {
        actorUserId: userId,
        action: 'patient_difficulty.reported',
        subjectType: 'monitoring_record',
        subjectId: row.id,
        resultingState: 'open',
      })
      await this.notify(
        manager,
        profile,
        NotificationType.PatientDifficulty,
        todayDate(),
        'Patient difficulty reported',
        'One or more difficulties have been reported. Open the patient monitoring tab to review them.',
      )
      return { id: row.id, status: row.status }
    })
  }

  async overview(patientId: string, userId: string) {
    await this.profile(this.source.manager, userId, patientId)
    const records = await this.source
      .getRepository(MonitoringRecord)
      .find({ where: { patientId }, order: { createdAt: 'DESC', id: 'DESC' } })
    const settings = await this.source.getRepository(ProgressSettings).findOneBy({ patientId })
    const assessment = await this.assessment(this.source.manager, patientId, todayDate(), settings)
    return { records, settings, assessment }
  }

  async schedule(patientId: string, userId: string, input: CreateFollowUpDto) {
    return this.source.transaction(async (manager) => {
      await this.profile(manager, userId, patientId)
      const repository = manager.getRepository(MonitoringRecord)
      const row = await repository.save(
        repository.create({
          patientId,
          kind: 'follow_up',
          dueDate: input.dueDate,
          note: input.note?.trim() || null,
          status: 'open',
        }),
      )
      await this.audit.record(manager, {
        actorUserId: userId,
        action: 'follow_up.scheduled',
        subjectType: 'monitoring_record',
        subjectId: row.id,
        resultingState: 'open',
        context: { dueDate: row.dueDate },
      })
      return row
    })
  }

  async review(patientId: string, id: string, userId: string, note?: string) {
    return this.source.transaction(async (manager) => {
      await this.profile(manager, userId, patientId)
      const repository = manager.getRepository(MonitoringRecord)
      const row = await repository.findOne({ where: { id, patientId }, lock: { mode: 'pessimistic_write' } })
      if (!row) throw new NotFoundException('Monitoring record not found')
      if (row.status !== 'open') throw new ConflictException('This record has already been reviewed or completed')
      row.status = row.kind === 'follow_up' ? 'completed' : 'reviewed'
      row.reviewedBy = userId
      row.reviewedAt = new Date()
      row.reviewNote = note?.trim() || null
      await repository.save(row)
      await this.audit.record(manager, {
        actorUserId: userId,
        action: `monitoring_record.${row.status}`,
        subjectType: 'monitoring_record',
        subjectId: id,
        previousState: 'open',
        resultingState: row.status,
      })
      return row
    })
  }

  async configure(patientId: string, userId: string, input: UpdateProgressSettingsDto) {
    return this.source.transaction(async (manager) => {
      await this.profile(manager, userId, patientId)
      const repository = manager.getRepository(ProgressSettings)
      const row = await repository.save(repository.create({ patientId, ...input }))
      await this.audit.record(manager, {
        actorUserId: userId,
        action: 'progress_monitoring.configured',
        subjectType: 'patient',
        subjectId: patientId,
        context: { expectedWeeklyChange: input.expectedWeeklyChange, tolerance: input.tolerance },
      })
      return row
    })
  }

  async assessment(manager: EntityManager, patientId: string, today: string, settings: ProgressSettings | null) {
    if (!settings || settings.expectedWeeklyChange === null)
      return assessProgress({ settings, today, plan: null, weights: [], completedMeals: [] })
    const plan = await manager.getRepository(MealPlan).findOne({
      where: { patientProfile: { id: patientId }, status: MealPlanStatus.Active },
      relations: { days: { meals: true } },
      order: { updatedAt: 'DESC', id: 'DESC' },
    })
    if (!plan) return assessProgress({ settings, today, plan: null, weights: [], completedMeals: [] })
    const start = addCalendarDays(today, -15)
    const end = addCalendarDays(today, -1)
    const weights = await manager.getRepository(WeightEntry).find({
      where: { patientProfile: { id: patientId }, recordedDate: Between(start, end) },
      order: { recordedDate: 'ASC' },
    })
    const rows = await manager.getRepository(MealCompletionLog).find({
      where: { patientProfile: { id: patientId }, mealPlan: { id: plan.id }, actualDate: Between(start, end) },
      relations: { mealPlanMeal: true },
    })
    const completedMeals = rows
      .filter((row) => row.status === 'completed')
      .map((row) => ({ actualDate: row.actualDate, mealId: row.mealPlanMeal.id }))
    return assessProgress({ settings, today, plan, weights, completedMeals })
  }

  async monitor(manager: EntityManager, today: string, checkedPatients = new Set<string>()) {
    let created = 0,
      duplicates = 0
    const count = (result: { created: boolean }) => {
      if (result.created) created++
      else duplicates++
    }
    const records = manager.getRepository(MonitoringRecord)
    const overdue = await records.find({
      where: { kind: 'follow_up', status: 'open', dueDate: LessThan(today) },
      relations: { patient: { nutritionist: true } },
    })
    for (const record of overdue) {
      checkedPatients.add(record.patientId)
      count(
        await this.notify(
          manager,
          record.patient,
          NotificationType.FollowUpOverdue,
          record.dueDate!,
          'Patient follow-up overdue',
          'A scheduled patient follow-up is overdue. Open the patient monitoring tab to review and complete it.',
        ),
      )
    }
    const settings = await manager
      .getRepository(ProgressSettings)
      .find({ relations: { patient: { nutritionist: true } } })
    for (const setting of settings) {
      checkedPatients.add(setting.patientId)
      if (setting.expectedWeeklyChange === null) continue
      const previous = await records.findOne({
        where: { patientId: setting.patientId, kind: 'progress' },
        order: { createdAt: 'DESC', id: 'DESC' },
      })
      if (
        previous &&
        (previous.status === 'open' || previous.createdAt.toISOString().slice(0, 10) > addCalendarDays(today, -7))
      )
        continue
      const result = await this.assessment(manager, setting.patientId, today, setting)
      if (result.outcome !== 'review') continue
      const record = await records.save(
        records.create({
          patientId: setting.patientId,
          kind: 'progress',
          status: 'open',
          evidence: result.evidence,
          note: result.reason,
        }),
      )
      await this.audit.record(manager, {
        actorUserId: setting.patient.nutritionist.id,
        action: 'progress_monitoring.flagged',
        subjectType: 'monitoring_record',
        subjectId: record.id,
        resultingState: 'open',
        context: { automated: true, source: 'scheduled_monitoring' },
      })
      count(
        await this.notify(
          manager,
          setting.patient,
          NotificationType.ProgressDifference,
          today,
          'Patient progress needs review',
          'Two consecutive weekly trends differ from the configured expectation. Open the patient monitoring tab for evidence. No target has changed.',
        ),
      )
    }
    return { created, duplicates }
  }

  private notify(
    manager: EntityManager,
    profile: PatientProfile,
    type: NotificationType,
    date: string,
    title: string,
    message: string,
  ) {
    return this.notifications.create(
      {
        type,
        recipientUserId: profile.nutritionist.id,
        relatedRecordType: 'patient',
        relatedRecordId: profile.id,
        eventDate: date,
        title,
        message,
      },
      manager,
    )
  }
}
