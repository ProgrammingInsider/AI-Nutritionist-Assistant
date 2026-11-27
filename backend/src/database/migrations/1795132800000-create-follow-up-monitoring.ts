import type { MigrationInterface, QueryRunner } from 'typeorm'
export class CreateFollowUpMonitoring1795132800000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`CREATE TABLE patient_monitoring_records (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), patient_id uuid NOT NULL REFERENCES patient_profiles(id) ON DELETE CASCADE,
      kind varchar NOT NULL CHECK (kind IN ('difficulty','follow_up','progress')),
      status varchar NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewed','completed')),
      category varchar, note text, due_date date, evidence jsonb, review_note text,
      reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL, reviewed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
      CHECK ((kind = 'follow_up' AND due_date IS NOT NULL AND status IN ('open','completed')) OR (kind IN ('difficulty','progress') AND due_date IS NULL AND status IN ('open','reviewed')))
    ); CREATE INDEX "IDX_monitoring_patient_status" ON patient_monitoring_records(patient_id,status);
    CREATE TABLE patient_progress_settings (patient_id uuid PRIMARY KEY REFERENCES patient_profiles(id) ON DELETE CASCADE,
      expected_weekly_change double precision CHECK (expected_weekly_change BETWEEN -5 AND 5), tolerance double precision NOT NULL CHECK (tolerance BETWEEN 0.01 AND 5), updated_at timestamptz NOT NULL DEFAULT now());`)
  }
  async down(runner: QueryRunner) {
    await runner.query('DROP TABLE patient_progress_settings; DROP TABLE patient_monitoring_records')
  }
}
