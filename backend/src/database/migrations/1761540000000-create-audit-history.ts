import { Table, TableForeignKey } from 'typeorm'
import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateAuditHistory1761540000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'audit_history',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'actor_user_id', type: 'uuid' },
          { name: 'action', type: 'varchar', length: '100' },
          { name: 'subject_type', type: 'varchar', length: '100' },
          { name: 'subject_id', type: 'uuid' },
          { name: 'previous_state', type: 'varchar', length: '50', isNullable: true },
          { name: 'resulting_state', type: 'varchar', length: '50', isNullable: true },
          { name: 'reason', type: 'text', isNullable: true },
          { name: 'context', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
        ],
      }),
    )
    await queryRunner.createForeignKey(
      'audit_history',
      new TableForeignKey({
        columnNames: ['actor_user_id'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
      }),
    )
    await queryRunner.query(
      'CREATE INDEX "IDX_audit_history_subject" ON "audit_history" ("subject_type", "subject_id")',
    )
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('audit_history')
  }
}
