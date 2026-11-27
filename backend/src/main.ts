import { ValidationPipe } from '@nestjs/common'
import { NestFactory, Reflector } from '@nestjs/core'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import * as cookieParser from 'cookie-parser'

import { AppModule } from './app.module'
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard'
import { RolesGuard } from './auth/guards/roles.guard'
import { RequestContextInterceptor } from './common/request-context.interceptor'

async function bootstrap() {
  const app = await NestFactory.create(AppModule)
  const frontendUrls = (process.env.FRONTEND_URLS ?? 'http://localhost:3000,http://localhost:5173')
    .split(',')
    .map((url) => url.trim())
    .filter(Boolean)

  app.setGlobalPrefix('api')
  app.use(cookieParser())
  app.enableCors({
    origin: frontendUrls,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  })
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  )
  app.useGlobalInterceptors(app.get(RequestContextInterceptor))

  const reflector = app.get(Reflector)
  app.useGlobalGuards(new JwtAuthGuard(reflector), new RolesGuard(reflector))

  const swaggerConfig = new DocumentBuilder()
    .setTitle('AI Nutritionist Assistant API')
    .setDescription('Approval-controlled nutrition planning API')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build()
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, swaggerConfig))

  await app.listen(Number(process.env.PORT ?? 4000))
}

void bootstrap()
