import { Table, TableForeignKey } from 'typeorm'
import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateMealCompletionLogs1761630000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'meal_completion_logs',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'patient_profile_id', type: 'uuid' },
          { name: 'meal_plan_id', type: 'uuid' },
          { name: 'meal_plan_meal_id', type: 'uuid', isUnique: true },
          { name: 'status', type: 'varchar' },
          { name: 'consumed_percent', type: 'double precision', isNullable: true },
          { name: 'note', type: 'text', isNullable: true },
          { name: 'logged_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
      }),
    )
    await queryRunner.createForeignKeys('meal_completion_logs', [
      new TableForeignKey({
        columnNames: ['patient_profile_id'],
        referencedTableName: 'patient_profiles',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
      }),
      new TableForeignKey({
        columnNames: ['meal_plan_id'],
        referencedTableName: 'meal_plans',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
      }),
      new TableForeignKey({
        columnNames: ['meal_plan_meal_id'],
        referencedTableName: 'meal_plan_meals',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
      }),
    ])
    await queryRunner.query(
      'CREATE INDEX "IDX_meal_completion_logs_patient_profile_id" ON "meal_completion_logs" ("patient_profile_id")',
    )
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('meal_completion_logs')
  }
}
