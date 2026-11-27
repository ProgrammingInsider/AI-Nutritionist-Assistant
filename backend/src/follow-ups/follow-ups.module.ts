import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { AuditHistoryModule } from '../audit-history/audit-history.module'
import { NotificationsModule } from '../notifications/notifications.module'
import { MonitoringRecord } from './entities/monitoring-record.entity'
import { ProgressSettings } from './entities/progress-settings.entity'
import { FollowUpsController } from './follow-ups.controller'
import { FollowUpsService } from './follow-ups.service'
import { IntegrationsModule } from '../integrations/integrations.module'
import { MonitoringSummaryService } from './monitoring-summary.service'
import { MonitoringSummaryWorker } from './monitoring-summary-worker.service'
@Module({
  imports: [
    TypeOrmModule.forFeature([MonitoringRecord, ProgressSettings]),
    AuditHistoryModule,
    NotificationsModule,
    IntegrationsModule,
  ],
  controllers: [FollowUpsController],
  providers: [FollowUpsService, MonitoringSummaryService, MonitoringSummaryWorker],
  exports: [FollowUpsService],
})
export class FollowUpsModule {}
