import { Table, TableForeignKey } from 'typeorm'
import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateMealPlanFoundation1761200000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'meal_plans',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'patient_profile_id', type: 'uuid' },
          { name: 'nutritionist_id', type: 'uuid' },
          { name: 'generation_source', type: 'varchar', default: "'gemini'" },
          { name: 'status', type: 'varchar', default: "'draft'" },
          { name: 'start_date', type: 'date', isNullable: true },
          { name: 'number_of_days', type: 'smallint' },
          { name: 'daily_energy_kcal', type: 'double precision' },
          { name: 'daily_protein_g', type: 'double precision', isNullable: true },
          { name: 'daily_carbohydrates_g', type: 'double precision', isNullable: true },
          { name: 'daily_fat_g', type: 'double precision', isNullable: true },
          { name: 'daily_fibre_g', type: 'double precision', isNullable: true },
          { name: 'daily_budget', type: 'double precision', isNullable: true },
          { name: 'currency', type: 'varchar', length: '3', isNullable: true },
          { name: 'notes', type: 'text', isNullable: true },
          { name: 'validation_summary', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
      }),
    )
    await queryRunner.createTable(
      new Table({
        name: 'meal_plan_days',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'meal_plan_id', type: 'uuid' },
          { name: 'day_number', type: 'smallint' },
          { name: 'planned_date', type: 'date', isNullable: true },
        ],
      }),
    )
    await queryRunner.createTable(
      new Table({
        name: 'meal_plan_meals',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'meal_plan_day_id', type: 'uuid' },
          { name: 'meal_type', type: 'varchar' },
          { name: 'title', type: 'varchar', isNullable: true },
          { name: 'sort_order', type: 'smallint' },
        ],
      }),
    )
    await queryRunner.createTable(
      new Table({
        name: 'meal_plan_items',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'meal_plan_meal_id', type: 'uuid' },
          { name: 'food_id', type: 'uuid' },
          { name: 'portion_quantity', type: 'double precision' },
          { name: 'portion_unit', type: 'varchar' },
        ],
      }),
    )
    await queryRunner.createForeignKeys('meal_plans', [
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
    await queryRunner.createForeignKey(
      'meal_plan_days',
      new TableForeignKey({
        columnNames: ['meal_plan_id'],
        referencedTableName: 'meal_plans',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    )
    await queryRunner.createForeignKey(
      'meal_plan_meals',
      new TableForeignKey({
        columnNames: ['meal_plan_day_id'],
        referencedTableName: 'meal_plan_days',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    )
    await queryRunner.createForeignKeys('meal_plan_items', [
      new TableForeignKey({
        columnNames: ['meal_plan_meal_id'],
        referencedTableName: 'meal_plan_meals',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
      new TableForeignKey({
        columnNames: ['food_id'],
        referencedTableName: 'foods',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
      }),
    ])
    await queryRunner.query('CREATE INDEX "IDX_meal_plans_patient_profile_id" ON "meal_plans" ("patient_profile_id")')
    await queryRunner.query(
      'CREATE UNIQUE INDEX "IDX_meal_plan_days_plan_day" ON "meal_plan_days" ("meal_plan_id", "day_number")',
    )
    await queryRunner.query(
      'CREATE UNIQUE INDEX "IDX_meal_plan_meals_day_order" ON "meal_plan_meals" ("meal_plan_day_id", "sort_order")',
    )
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('meal_plan_items')
    await queryRunner.dropTable('meal_plan_meals')
    await queryRunner.dropTable('meal_plan_days')
    await queryRunner.dropTable('meal_plans')
  }
}
