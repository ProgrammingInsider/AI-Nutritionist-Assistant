import { Table, TableForeignKey } from 'typeorm'
import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreatePatientProfiles1760950000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'patient_profiles',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'user_id', type: 'uuid', isUnique: true },
          { name: 'nutritionist_id', type: 'uuid' },
          { name: 'height_cm', type: 'double precision', isNullable: true },
          { name: 'current_weight_kg', type: 'double precision', isNullable: true },
          { name: 'date_of_birth', type: 'date', isNullable: true },
          { name: 'sex', type: 'varchar', isNullable: true },
          { name: 'goals', type: 'text', isArray: true, default: "'{}'" },
          { name: 'activity_level', type: 'varchar', isNullable: true },
          { name: 'health_notes', type: 'text', isNullable: true },
          { name: 'allergies', type: 'text', isArray: true, default: "'{}'" },
          { name: 'prohibited_foods', type: 'text', isArray: true, default: "'{}'" },
          { name: 'dietary_restrictions', type: 'text', isArray: true, default: "'{}'" },
          { name: 'preferences', type: 'text', isArray: true, default: "'{}'" },
          { name: 'weekly_budget', type: 'double precision', isNullable: true },
          { name: 'meals_per_day', type: 'smallint', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
      }),
    )
    await queryRunner.createForeignKeys('patient_profiles', [
      new TableForeignKey({
        columnNames: ['user_id'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
      new TableForeignKey({
        columnNames: ['nutritionist_id'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
      }),
    ])
    await queryRunner.query(
      'CREATE INDEX "IDX_patient_profiles_nutritionist_id" ON "patient_profiles" ("nutritionist_id")',
    )
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('patient_profiles')
  }
}
