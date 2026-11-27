import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { NotificationsModule } from '../notifications/notifications.module'
import { MonitoringRun } from './entities/monitoring-run.entity'
import { MonitoringService } from './monitoring.service'
import { FollowUpsModule } from '../follow-ups/follow-ups.module'

@Module({
  imports: [TypeOrmModule.forFeature([MonitoringRun]), NotificationsModule, FollowUpsModule],
  providers: [MonitoringService],
})
export class MonitoringModule {}
