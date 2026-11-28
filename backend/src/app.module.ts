import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { ScheduleModule } from '@nestjs/schedule'
import { TypeOrmModule } from '@nestjs/typeorm'

import { AuthModule } from './auth/auth.module'
import { RequestContextInterceptor } from './common/request-context.interceptor'
import { geminiConfig } from './config/gemini.config'
import { SCHEDULER_ENABLED } from './config/schedule.config'
import { usdaConfig } from './config/usda.config'
import { dataSourceOptions } from './database/data-source'
import { HealthController } from './health/health.controller'
import { PatientsModule } from './patients/patients.module'
import { FoodsModule } from './foods/foods.module'
import { MealPlansModule } from './meal-plans/meal-plans.module'
import { AiOrchestrationModule } from './ai-orchestration/ai-orchestration.module'
import { AuditHistoryModule } from './audit-history/audit-history.module'
import { MealLogsModule } from './meal-logs/meal-logs.module'
import { WeightEntriesModule } from './weight-entries/weight-entries.module'
import { AdaptiveEnergyModule } from './adaptive-energy/adaptive-energy.module'
import { UsersModule } from './users/users.module'
import { NotificationsModule } from './notifications/notifications.module'
import { MonitoringModule } from './monitoring/monitoring.module'
import { EmailModule } from './email/email.module'
import { FollowUpsModule } from './follow-ups/follow-ups.module'
import { DashboardModule } from './dashboard/dashboard.module'

const { migrations: _migrations, ...runtimeDataSourceOptions } = dataSourceOptions

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env', load: [geminiConfig, usdaConfig] }),
    // Off for one-off scripts (such as the demo seed) so they never run background jobs.
    ...(SCHEDULER_ENABLED ? [ScheduleModule.forRoot()] : []),
    TypeOrmModule.forRoot({ ...runtimeDataSourceOptions, autoLoadEntities: true }),
    UsersModule,
    AuthModule,
    PatientsModule,
    FoodsModule,
    MealPlansModule,
    AiOrchestrationModule,
    AuditHistoryModule,
    MealLogsModule,
    WeightEntriesModule,
    AdaptiveEnergyModule,
    NotificationsModule,
    MonitoringModule,
    EmailModule,
    FollowUpsModule,
    DashboardModule,
  ],
  controllers: [HealthController],
  providers: [RequestContextInterceptor],
})
export class AppModule {}
