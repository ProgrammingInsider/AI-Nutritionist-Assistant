import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { EmailDelivery } from '../notifications/entities/email-delivery.entity'
import { EmailWorkerService } from './email-worker.service'
import { ResendEmailService } from './resend-email.service'

@Module({
  imports: [TypeOrmModule.forFeature([EmailDelivery])],
  providers: [ResendEmailService, EmailWorkerService],
})
export class EmailModule {}
