import { randomUUID } from 'node:crypto'
import { Injectable, Logger } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { InjectDataSource } from '@nestjs/typeorm'
import { DataSource } from 'typeorm'
import { MONITORING_SUMMARY_CRON } from '../config/schedule.config'
import { monitoringDate } from '../monitoring/monitoring-config'
import { MonitoringRecord } from './entities/monitoring-record.entity'
import { MonitoringSummaryService } from './monitoring-summary.service'

export const CLAIM_SUMMARY_SQL = `WITH candidate AS (
  SELECT id FROM patient_monitoring_records
  WHERE summary IS NULL AND status = 'open'
    AND (kind IN ('difficulty','progress') OR (kind = 'follow_up' AND due_date < $1))
    AND (summary_claimed_at IS NULL OR summary_claimed_at < now() - interval '5 minutes')
  ORDER BY created_at, id LIMIT 1 FOR UPDATE SKIP LOCKED
), claimed AS (UPDATE patient_monitoring_records r SET summary_claim_token = $2, summary_claimed_at = now()
  FROM candidate WHERE r.id = candidate.id RETURNING r.id) SELECT id FROM claimed`

@Injectable()
export class MonitoringSummaryWorker {
  private running = false
  private readonly logger = new Logger(MonitoringSummaryWorker.name)
  constructor(
    @InjectDataSource() private readonly source: DataSource,
    private readonly summaries: MonitoringSummaryService,
  ) {}

  @Cron(MONITORING_SUMMARY_CRON, { name: 'monitoring-summaries' })
  async run() {
    if (this.running) return
    this.running = true
    let completed = 0
    try {
      for (let index = 0; index < 5; index++) {
        const token = randomUUID()
        const [claim] = await this.source.query(CLAIM_SUMMARY_SQL, [monitoringDate(new Date()), token])
        if (!claim) break
        const repository = this.source.getRepository(MonitoringRecord)
        const record = await repository.findOneBy({ id: claim.id })
        if (!record) continue
        const summary = await this.summaries.create(record)
        const result = await repository
          .createQueryBuilder()
          .update()
          .set({ summary, summaryClaimToken: null, summaryClaimedAt: null })
          .where('id = :id AND summary_claim_token = :token AND summary IS NULL', { id: record.id, token })
          .execute()
        completed += result.affected ?? 0
      }
      if (completed) this.logger.log(`Saved ${completed} monitoring summaries`)
    } catch {
      this.logger.error(
        'Monitoring summary processing failed; unfinished work will be retried after its lease expires. Check database availability and migrations.',
      )
    } finally {
      this.running = false
    }
    return completed
  }
}
