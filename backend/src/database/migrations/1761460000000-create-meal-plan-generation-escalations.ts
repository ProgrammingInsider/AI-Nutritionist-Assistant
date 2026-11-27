import { Table, TableForeignKey } from 'typeorm'
import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateMealPlanGenerationEscalations1761460000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'meal_plan_generation_escalations',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'patient_profile_id', type: 'uuid' },
          { name: 'nutritionist_id', type: 'uuid' },
          { name: 'attempt_count', type: 'smallint' },
          { name: 'reason', type: 'text' },
          { name: 'attempts', type: 'jsonb' },
          { name: 'status', type: 'varchar', default: "'open'" },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
        ],
      }),
    )
    await queryRunner.createForeignKeys('meal_plan_generation_escalations', [
      new TableForeignKey({
        columnNames: ['patient_profile_id'],
        referencedTableName: 'patient_profiles',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
      }),
      new TableForeignKey({
        columnNames: ['nutritionist_id'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
      }),
    ])
    await queryRunner.query(
      'CREATE INDEX "IDX_meal_plan_escalations_patient_profile_id" ON "meal_plan_generation_escalations" ("patient_profile_id")',
    )
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('meal_plan_generation_escalations')
  }
}
