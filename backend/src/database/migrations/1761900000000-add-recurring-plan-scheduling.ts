import { TableColumn } from 'typeorm'
import type { MigrationInterface, QueryRunner } from 'typeorm'

export class AddRecurringPlanScheduling1761900000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumns('meal_plans', [
      new TableColumn({ name: 'is_recurring', type: 'boolean', default: false }),
      new TableColumn({ name: 'effective_until', type: 'date', isNullable: true }),
    ])
    await queryRunner.query(
      `UPDATE meal_plans SET effective_until = start_date + (number_of_days - 1) WHERE start_date IS NOT NULL`,
    )

    await queryRunner.addColumn(
      'meal_completion_logs',
      new TableColumn({ name: 'actual_date', type: 'date', isNullable: true }),
    )
    await queryRunner.query(`
      UPDATE meal_completion_logs AS log
      SET actual_date = COALESCE(day.planned_date, log.logged_at::date)
      FROM meal_plan_meals AS meal
      JOIN meal_plan_days AS day ON day.id = meal.meal_plan_day_id
      WHERE meal.id = log.meal_plan_meal_id
    `)
    await queryRunner.query(`UPDATE meal_completion_logs SET actual_date = logged_at::date WHERE actual_date IS NULL`)
    await queryRunner.changeColumn(
      'meal_completion_logs',
      'actual_date',
      new TableColumn({ name: 'actual_date', type: 'date', isNullable: false }),
    )
    const constraints = (await queryRunner.query(`
      SELECT con.conname
      FROM pg_constraint con
      JOIN pg_class rel ON rel.oid = con.conrelid
      JOIN pg_attribute att ON att.attrelid = rel.oid AND att.attnum = con.conkey[1]
      WHERE rel.relname = 'meal_completion_logs' AND con.contype = 'u' AND array_length(con.conkey, 1) = 1 AND att.attname = 'meal_plan_meal_id'
    `)) as Array<{ conname: string }>
    for (const constraint of constraints)
      await queryRunner.query(`ALTER TABLE meal_completion_logs DROP CONSTRAINT "${constraint.conname}"`)
    await queryRunner.query(
      'ALTER TABLE meal_completion_logs ADD CONSTRAINT "UQ_meal_completion_logs_meal_actual_date" UNIQUE (meal_plan_meal_id, actual_date)',
    )
    await queryRunner.query('CREATE INDEX "IDX_meal_completion_logs_actual_date" ON meal_completion_logs (actual_date)')
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE meal_completion_logs DROP CONSTRAINT IF EXISTS "UQ_meal_completion_logs_meal_actual_date"',
    )
    await queryRunner.dropColumn('meal_completion_logs', 'actual_date')
    await queryRunner.dropColumn('meal_plans', 'effective_until')
    await queryRunner.dropColumn('meal_plans', 'is_recurring')
  }
}
