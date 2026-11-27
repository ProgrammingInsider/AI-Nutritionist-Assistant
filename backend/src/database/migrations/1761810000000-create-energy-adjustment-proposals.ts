import { Table, TableForeignKey } from 'typeorm'
import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateEnergyAdjustmentProposals1761810000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'energy_adjustment_proposals',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'patient_profile_id', type: 'uuid' },
          { name: 'nutritionist_id', type: 'uuid' },
          { name: 'source_meal_plan_id', type: 'uuid' },
          { name: 'resulting_meal_plan_id', type: 'uuid', isNullable: true },
          { name: 'current_energy_kcal', type: 'double precision' },
          { name: 'proposed_energy_kcal', type: 'double precision' },
          { name: 'adjustment_kcal', type: 'double precision' },
          { name: 'status', type: 'varchar', default: "'pending'" },
          { name: 'confidence', type: 'varchar', length: '20' },
          { name: 'evidence', type: 'jsonb' },
          { name: 'uncertainty', type: 'jsonb' },
          { name: 'explanation', type: 'text' },
          { name: 'reviewed_by_user_id', type: 'uuid', isNullable: true },
          { name: 'review_reason', type: 'text', isNullable: true },
          { name: 'reviewed_at', type: 'timestamp', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
        ],
      }),
    )
    await queryRunner.createForeignKeys('energy_adjustment_proposals', [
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
      new TableForeignKey({
        columnNames: ['source_meal_plan_id'],
        referencedTableName: 'meal_plans',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
      }),
      new TableForeignKey({
        columnNames: ['resulting_meal_plan_id'],
        referencedTableName: 'meal_plans',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
      }),
      new TableForeignKey({
        columnNames: ['reviewed_by_user_id'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
      }),
    ])
    await queryRunner.query(
      'CREATE INDEX "IDX_energy_adjustment_proposals_patient_profile_id" ON "energy_adjustment_proposals" ("patient_profile_id")',
    )
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('energy_adjustment_proposals')
  }
}
