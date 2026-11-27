import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { AuditHistory } from './entities/audit-history.entity'
import { AuditHistoryService } from './audit-history.service'

@Module({
  imports: [TypeOrmModule.forFeature([AuditHistory])],
  providers: [AuditHistoryService],
  exports: [AuditHistoryService],
})
export class AuditHistoryModule {}
