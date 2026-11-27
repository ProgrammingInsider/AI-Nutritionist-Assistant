import { Check, Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm'

export type MonitoringRunStatus = 'running' | 'completed' | 'skipped' | 'failed'

@Entity({ name: 'monitoring_runs' })
@Index('IDX_monitoring_runs_started_at', ['startedAt'])
@Check('CHK_monitoring_runs_status', "\"status\" IN ('running', 'completed', 'skipped', 'failed')")
@Check(
  'CHK_monitoring_runs_counts',
  '"patients_checked" >= 0 AND "notifications_created" >= 0 AND "duplicates_skipped" >= 0',
)
export class MonitoringRun {
  @PrimaryGeneratedColumn('uuid') id!: string
  @Column({ type: 'date', name: 'monitoring_date' }) monitoringDate!: string
  @Column({ type: 'varchar', length: 80, name: 'time_zone' }) timeZone!: string
  @Column({ type: 'timestamptz', name: 'started_at', default: () => 'CURRENT_TIMESTAMP' }) startedAt!: Date
  @Column({ type: 'timestamptz', name: 'finished_at', nullable: true }) finishedAt!: Date | null
  @Column({ type: 'varchar', length: 20, default: 'running' }) status!: MonitoringRunStatus
  @Column({ type: 'integer', name: 'patients_checked', default: 0 }) patientsChecked!: number
  @Column({ type: 'integer', name: 'notifications_created', default: 0 }) notificationsCreated!: number
  @Column({ type: 'integer', name: 'duplicates_skipped', default: 0 }) duplicatesSkipped!: number
  @Column({ type: 'varchar', length: 80, name: 'error_code', nullable: true }) errorCode!: string | null
  @Column({ type: 'varchar', length: 240, nullable: true }) reason!: string | null
}
