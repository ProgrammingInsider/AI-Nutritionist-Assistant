import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { PatientProfile } from './entities/patient-profile.entity'
import { PatientProfileChangeRequest } from './entities/patient-profile-change-request.entity'
import { PatientChangeRequestsService } from './patient-change-requests.service'
import { PatientsController } from './patients.controller'
import { PatientsService } from './patients.service'

@Module({
  imports: [TypeOrmModule.forFeature([PatientProfile, PatientProfileChangeRequest])],
  controllers: [PatientsController],
  providers: [PatientsService, PatientChangeRequestsService],
})
export class PatientsModule {}
