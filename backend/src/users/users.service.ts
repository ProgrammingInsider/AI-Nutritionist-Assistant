import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { UserRole } from './entities/user-role.enum'
import { User } from './entities/user.entity'

@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private readonly users: Repository<User>) {}

  findById(id: string) {
    return this.users.findOneBy({ id })
  }

  findByEmail(email: string) {
    return this.users.findOne({ where: { email: email.trim().toLowerCase() } })
  }

  findByEmailWithPassword(email: string) {
    return this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('LOWER(user.email) = LOWER(:email)', { email: email.trim() })
      .getOne()
  }

  findByIdWithRefreshToken(id: string) {
    return this.users
      .createQueryBuilder('user')
      .addSelect('user.refreshTokenHash')
      .where('user.id = :id', { id })
      .getOne()
  }

  async create(input: { email: string; displayName: string; role: UserRole; passwordHash: string }) {
    return this.users.save(this.users.create({ ...input, email: input.email.trim().toLowerCase() }))
  }

  async updateRefreshTokenHash(id: string, refreshTokenHash: string | null) {
    await this.users.update(id, { refreshTokenHash })
  }
}
