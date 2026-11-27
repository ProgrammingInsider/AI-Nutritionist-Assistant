import { Injectable, UnauthorizedException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'
import { compare, hash } from 'bcryptjs'

import { UsersService } from '../users/users.service'
import { LoginDto } from './dto/login.dto'
import { getJwtExpiresIn } from './jwt-duration'

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async login(dto: LoginDto) {
    const user = await this.users.findByEmailWithPassword(dto.email)

    if (!user || !(await compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid email or password')
    }

    return this.issueTokenPair(user.id, user.email, user.role)
  }

  async refresh(refreshToken: string) {
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string }>(refreshToken, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      })
      const user = await this.users.findByIdWithRefreshToken(payload.sub)
      if (!user?.refreshTokenHash || !(await compare(refreshToken, user.refreshTokenHash))) {
        throw new UnauthorizedException('Refresh token is invalid')
      }

      return this.issueTokenPair(user.id, user.email, user.role)
    } catch {
      throw new UnauthorizedException('Refresh token is invalid')
    }
  }

  async logout(userId: string) {
    await this.users.updateRefreshTokenHash(userId, null)
  }

  private async issueTokenPair(userId: string, email: string, role: string) {
    const payload = { sub: userId, email, role }
    const accessToken = await this.jwt.signAsync(payload)
    const refreshToken = await this.jwt.signAsync(payload, {
      secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      expiresIn: getJwtExpiresIn(this.config.get<string>('JWT_REFRESH_EXPIRES_IN'), '7d'),
    })
    await this.users.updateRefreshTokenHash(userId, await hash(refreshToken, 12))

    return {
      accessToken,
      refreshToken,
    }
  }
}
