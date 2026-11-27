import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm'

import { UserRole } from './user-role.enum'

@Entity({ name: 'users' })
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ unique: true })
  email!: string

  @Column({ name: 'password_hash', select: false })
  passwordHash!: string

  @Column({ type: 'varchar', name: 'refresh_token_hash', select: false, nullable: true })
  refreshTokenHash!: string | null

  @Column({ type: 'varchar' })
  role!: UserRole

  @Column({ name: 'display_name' })
  displayName!: string

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date
}
