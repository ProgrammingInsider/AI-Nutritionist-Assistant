import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateNotificationFoundation1761990000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "notifications" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "recipient_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
        "type" varchar(64) NOT NULL,
        "title" varchar(160) NOT NULL,
        "message" varchar(2000) NOT NULL,
        "related_record_type" varchar(32) NOT NULL,
        "related_record_id" uuid NOT NULL,
        "event_date" date,
        "event_key" varchar(64) NOT NULL,
        "read_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_notifications_event_key" UNIQUE ("event_key"),
        CONSTRAINT "CHK_notifications_event_key_length" CHECK (length("event_key") = 64)
      );
      CREATE INDEX "IDX_notifications_recipient_created" ON "notifications" ("recipient_user_id", "created_at");
      CREATE INDEX "IDX_notifications_recipient_read" ON "notifications" ("recipient_user_id", "read_at");
      CREATE TABLE "email_deliveries" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "notification_id" uuid NOT NULL REFERENCES "notifications"("id") ON DELETE CASCADE,
        "recipient_email" varchar(320) NOT NULL,
        "status" varchar(20) NOT NULL DEFAULT 'pending',
        "attempt_count" integer NOT NULL DEFAULT 0,
        "provider" varchar(80), "provider_message_id" text, "last_error" text,
        "last_attempt_at" timestamptz, "next_attempt_at" timestamptz DEFAULT now(),
        "processing_started_at" timestamptz, "sent_at" timestamptz, "delivered_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(), "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_email_deliveries_notification" UNIQUE ("notification_id"),
        CONSTRAINT "CHK_email_deliveries_attempt_count" CHECK ("attempt_count" >= 0),
        CONSTRAINT "CHK_email_deliveries_status" CHECK ("status" IN ('pending', 'processing', 'sent', 'delivered', 'failed', 'bounced'))
      );
      CREATE INDEX "IDX_email_deliveries_status_next_attempt" ON "email_deliveries" ("status", "next_attempt_at");
    `)
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "email_deliveries"')
    await queryRunner.query('DROP TABLE "notifications"')
  }
}
