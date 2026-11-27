import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateMonitoringRuns1762076400000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "monitoring_runs" (
      "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      "monitoring_date" date NOT NULL,
      "time_zone" varchar(80) NOT NULL,
      "started_at" timestamptz NOT NULL DEFAULT now(),
      "finished_at" timestamptz,
      "status" varchar(20) NOT NULL DEFAULT 'running',
      "patients_checked" integer NOT NULL DEFAULT 0,
      "notifications_created" integer NOT NULL DEFAULT 0,
      "duplicates_skipped" integer NOT NULL DEFAULT 0,
      "error_code" varchar(80),
      "reason" varchar(240),
      CONSTRAINT "CHK_monitoring_runs_status" CHECK ("status" IN ('running', 'completed', 'skipped', 'failed')),
      CONSTRAINT "CHK_monitoring_runs_counts" CHECK ("patients_checked" >= 0 AND "notifications_created" >= 0 AND "duplicates_skipped" >= 0)
    )`)
    await queryRunner.query('CREATE INDEX "IDX_monitoring_runs_started_at" ON "monitoring_runs" ("started_at")')
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "monitoring_runs"')
  }
}
