import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common'
import { hash } from 'bcryptjs'

import { UserRole } from '../users/entities/user-role.enum'
import { UsersService } from '../users/users.service'

export const DEMO_NUTRITIONIST_EMAIL = 'dietitian@example.com'

@Injectable()
export class DemoUserSeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DemoUserSeedService.name)

  constructor(private readonly users: UsersService) {}

  async onApplicationBootstrap() {
    if (process.env.SEED_DEMO_USERS !== 'true') return
    if (process.env.NODE_ENV === 'production') {
      this.logger.warn('SEED_DEMO_USERS is ignored in production')
      return
    }
    const password = process.env.DEMO_NUTRITIONIST_PASSWORD
    if (!password || password.length < 8) {
      this.logger.warn('Demo nutritionist not seeded: set DEMO_NUTRITIONIST_PASSWORD (at least 8 characters)')
      return
    }
    if (await this.users.findByEmail(DEMO_NUTRITIONIST_EMAIL)) return

    await this.users.create({
      email: DEMO_NUTRITIONIST_EMAIL,
      displayName: 'Dr. Amina Dietitian',
      role: UserRole.Nutritionist,
      passwordHash: await hash(password, 12),
    })
  }
}
