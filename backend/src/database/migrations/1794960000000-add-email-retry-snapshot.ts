import type { MigrationInterface, QueryRunner } from 'typeorm'

export class AddEmailRetrySnapshot1794960000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "email_deliveries" ADD COLUMN "first_attempt_at" timestamptz, ADD COLUMN "request_payload" jsonb',
    )
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "email_deliveries" DROP COLUMN "request_payload", DROP COLUMN "first_attempt_at"',
    )
  }
}
