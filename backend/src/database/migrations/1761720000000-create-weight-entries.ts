import { Table, TableForeignKey } from 'typeorm'
import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateWeightEntries1761720000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'weight_entries',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'patient_profile_id', type: 'uuid' },
          { name: 'recorded_date', type: 'date' },
          { name: 'weight_kg', type: 'double precision' },
          { name: 'note', type: 'text', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
        uniques: [{ name: 'UQ_weight_entries_patient_date', columnNames: ['patient_profile_id', 'recorded_date'] }],
      }),
    )
    await queryRunner.createForeignKey(
      'weight_entries',
      new TableForeignKey({
        columnNames: ['patient_profile_id'],
        referencedTableName: 'patient_profiles',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
      }),
    )
    await queryRunner.query(
      'CREATE INDEX "IDX_weight_entries_patient_profile_id" ON "weight_entries" ("patient_profile_id")',
    )
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('weight_entries')
  }
}
