import type { MigrationInterface, QueryRunner } from 'typeorm'

export class AddMonitoringSummaries1795392000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`ALTER TABLE patient_monitoring_records ADD COLUMN summary jsonb,
      ADD COLUMN summary_claim_token uuid, ADD COLUMN summary_claimed_at timestamptz;
      CREATE INDEX "IDX_monitoring_summary_pending" ON patient_monitoring_records(created_at, id) WHERE summary IS NULL AND status = 'open';`)
  }
  async down(runner: QueryRunner) {
    await runner.query(`DROP INDEX "IDX_monitoring_summary_pending";
      ALTER TABLE patient_monitoring_records DROP COLUMN summary, DROP COLUMN summary_claim_token, DROP COLUMN summary_claimed_at;`)
  }
}
