import 'dotenv/config'
import 'reflect-metadata'
import { DataSource, type DataSourceOptions } from 'typeorm'

import { User } from '../users/entities/user.entity'
import { PatientProfile } from '../patients/entities/patient-profile.entity'
import { PatientProfileChangeRequest } from '../patients/entities/patient-profile-change-request.entity'
import { Food } from '../foods/entities/food.entity'
import { MealPlanDay } from '../meal-plans/entities/meal-plan-day.entity'
import { MealPlanItem } from '../meal-plans/entities/meal-plan-item.entity'
import { MealPlanMeal } from '../meal-plans/entities/meal-plan-meal.entity'
import { MealPlan } from '../meal-plans/entities/meal-plan.entity'
import { MealPlanGenerationEscalation } from '../meal-plans/entities/meal-plan-generation-escalation.entity'
import { AuditHistory } from '../audit-history/entities/audit-history.entity'
import { MealCompletionLog } from '../meal-logs/entities/meal-completion-log.entity'
import { WeightEntry } from '../weight-entries/entities/weight-entry.entity'
import { EnergyAdjustmentProposal } from '../adaptive-energy/entities/energy-adjustment-proposal.entity'
import { Notification } from '../notifications/entities/notification.entity'
import { EmailDelivery } from '../notifications/entities/email-delivery.entity'
import { MonitoringRun } from '../monitoring/entities/monitoring-run.entity'
import { MonitoringRecord } from '../follow-ups/entities/monitoring-record.entity'
import { ProgressSettings } from '../follow-ups/entities/progress-settings.entity'

export const dataSourceOptions: DataSourceOptions = {
  type: 'postgres',
  url: process.env.DATABASE_URL,
  entities: [
    User,
    PatientProfile,
    PatientProfileChangeRequest,
    Food,
    MealPlan,
    MealPlanGenerationEscalation,
    AuditHistory,
    MealCompletionLog,
    WeightEntry,
    EnergyAdjustmentProposal,
    Notification,
    EmailDelivery,
    MonitoringRun,
    MonitoringRecord,
    ProgressSettings,
    MealPlanDay,
    MealPlanMeal,
    MealPlanItem,
  ],
  migrations: ['src/database/migrations/*{.ts,.js}'],
  synchronize: false,
}

export default new DataSource(dataSourceOptions)
