import { Table } from 'typeorm'
import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateFoods1761030000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'foods',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'name', type: 'varchar' },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'brand', type: 'varchar', isNullable: true },
          { name: 'serving_size', type: 'double precision' },
          { name: 'serving_unit', type: 'varchar' },
          { name: 'nutrient_basis', type: 'varchar', default: "'per_serving'" },
          { name: 'calories_kcal', type: 'double precision', isNullable: true },
          { name: 'protein_g', type: 'double precision', isNullable: true },
          { name: 'carbohydrates_g', type: 'double precision', isNullable: true },
          { name: 'fat_g', type: 'double precision', isNullable: true },
          { name: 'fibre_g', type: 'double precision', isNullable: true },
          { name: 'micronutrients', type: 'jsonb', isNullable: true },
          { name: 'dietary_tags', type: 'text', isArray: true, default: "'{}'" },
          { name: 'estimated_price', type: 'double precision', isNullable: true },
          { name: 'currency', type: 'varchar', length: '3', isNullable: true },
          { name: 'source', type: 'varchar', default: "'manual'" },
          { name: 'source_id', type: 'varchar', isNullable: true },
          { name: 'source_payload', type: 'jsonb', isNullable: true },
          { name: 'data_quality', type: 'varchar', default: "'partial'" },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
      }),
    )
    await queryRunner.query('CREATE UNIQUE INDEX "IDX_foods_source_source_id" ON "foods" ("source", "source_id")')
    await queryRunner.query('CREATE INDEX "IDX_foods_name" ON "foods" ("name")')
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('foods')
  }
}
