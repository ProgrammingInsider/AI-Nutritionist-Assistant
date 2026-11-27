import type { MigrationInterface, QueryRunner } from 'typeorm'

export class MakeMealPlanItemPortionsNullable1761280000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "meal_plan_items" ALTER COLUMN "portion_quantity" DROP NOT NULL')
    await queryRunner.query('ALTER TABLE "meal_plan_items" ALTER COLUMN "portion_unit" DROP NOT NULL')
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "meal_plan_items" ALTER COLUMN "portion_quantity" SET NOT NULL')
    await queryRunner.query('ALTER TABLE "meal_plan_items" ALTER COLUMN "portion_unit" SET NOT NULL')
  }
}
