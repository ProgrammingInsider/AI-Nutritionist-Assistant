import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { PatientProfile } from '../patients/entities/patient-profile.entity'
import { WeightEntry } from './entities/weight-entry.entity'
import { WeightEntriesController } from './weight-entries.controller'
import { WeightEntriesService } from './weight-entries.service'

@Module({
  imports: [TypeOrmModule.forFeature([WeightEntry, PatientProfile])],
  controllers: [WeightEntriesController],
  providers: [WeightEntriesService],
  exports: [WeightEntriesService],
})
export class WeightEntriesModule {}
