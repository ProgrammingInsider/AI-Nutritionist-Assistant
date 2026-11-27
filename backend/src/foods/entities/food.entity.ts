import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm'

import { FoodDataQuality } from './food-data-quality.enum'
import { FoodSource } from './food-source.enum'

@Entity({ name: 'foods' })
@Index(['source', 'sourceId'], { unique: true })
export class Food {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ type: 'varchar' })
  name!: string

  @Column({ type: 'text', nullable: true })
  description!: string | null

  @Column({ type: 'varchar', nullable: true })
  brand!: string | null

  @Column({ type: 'double precision', name: 'serving_size' })
  servingSize!: number

  @Column({ type: 'varchar', name: 'serving_unit' })
  servingUnit!: string

  @Column({ type: 'varchar', name: 'nutrient_basis', default: 'per_serving' })
  nutrientBasis!: 'per_serving' | 'per_100g'

  @Column({ type: 'double precision', name: 'calories_kcal', nullable: true })
  caloriesKcal!: number | null

  @Column({ type: 'double precision', name: 'protein_g', nullable: true })
  proteinG!: number | null

  @Column({ type: 'double precision', name: 'carbohydrates_g', nullable: true })
  carbohydratesG!: number | null

  @Column({ type: 'double precision', name: 'fat_g', nullable: true })
  fatG!: number | null

  @Column({ type: 'double precision', name: 'fibre_g', nullable: true })
  fibreG!: number | null

  @Column({ type: 'jsonb', nullable: true })
  micronutrients!: Record<string, number | null> | null

  @Column({ type: 'text', name: 'dietary_tags', array: true, default: () => "'{}'" })
  dietaryTags!: string[]

  @Column({ type: 'double precision', name: 'estimated_price', nullable: true })
  estimatedPrice!: number | null

  @Column({ type: 'varchar', length: 3, nullable: true })
  currency!: string | null

  @Column({ type: 'varchar', default: FoodSource.Manual })
  source!: FoodSource

  @Column({ type: 'varchar', name: 'source_id', nullable: true })
  sourceId!: string | null

  @Column({ type: 'jsonb', name: 'source_payload', nullable: true })
  sourcePayload!: Record<string, unknown> | null

  @Column({ type: 'varchar', name: 'data_quality', default: FoodDataQuality.Partial })
  dataQuality!: FoodDataQuality

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date
}
