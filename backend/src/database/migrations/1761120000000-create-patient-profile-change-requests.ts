import { Table, TableForeignKey } from 'typeorm'
import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreatePatientProfileChangeRequests1761120000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'patient_profile_change_requests',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'patient_profile_id', type: 'uuid' },
          { name: 'requested_changes', type: 'jsonb' },
          { name: 'status', type: 'varchar', default: "'pending'" },
          { name: 'reviewed_by_user_id', type: 'uuid', isNullable: true },
          { name: 'decision_reason', type: 'text', isNullable: true },
          { name: 'reviewed_at', type: 'timestamp', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
        ],
      }),
    )
    await queryRunner.createForeignKeys('patient_profile_change_requests', [
      new TableForeignKey({
        columnNames: ['patient_profile_id'],
        referencedTableName: 'patient_profiles',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
      new TableForeignKey({
        columnNames: ['reviewed_by_user_id'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
      }),
    ])
    await queryRunner.query(
      'CREATE INDEX "IDX_patient_change_requests_profile_status" ON "patient_profile_change_requests" ("patient_profile_id", "status")',
    )
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('patient_profile_change_requests')
  }
}
