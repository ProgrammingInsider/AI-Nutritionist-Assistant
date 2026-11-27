import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtModule } from '@nestjs/jwt'
import { PassportModule } from '@nestjs/passport'

import { UsersModule } from '../users/users.module'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { DemoUserSeedService } from './demo-user-seed.service'
import { getJwtExpiresIn } from './jwt-duration'
import { JwtStrategy } from './strategies/jwt.strategy'

@Module({
  imports: [
    UsersModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        signOptions: {
          expiresIn: getJwtExpiresIn(config.get<string>('JWT_ACCESS_EXPIRES_IN'), '15m'),
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, DemoUserSeedService, JwtStrategy],
})
export class AuthModule {}
