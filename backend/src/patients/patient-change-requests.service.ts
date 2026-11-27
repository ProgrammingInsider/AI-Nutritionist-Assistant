import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm'
import { DataSource, Repository } from 'typeorm'

import { ReviewPatientChangeRequestDto } from './dto/review-patient-change-request.dto'
import { SubmitPatientChangeRequestDto } from './dto/submit-patient-change-request.dto'
import { PatientChangeRequestStatus } from './entities/patient-change-request-status.enum'
import { PatientProfileChangeRequest } from './entities/patient-profile-change-request.entity'
import { PatientProfile } from './entities/patient-profile.entity'
import { PatientsService } from './patients.service'
import { User } from '../users/entities/user.entity'

@Injectable()
export class PatientChangeRequestsService {
  constructor(
    @InjectRepository(PatientProfileChangeRequest)
    private readonly requests: Repository<PatientProfileChangeRequest>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly patients: PatientsService,
  ) {}

  async submit(patientUserId: string, input: SubmitPatientChangeRequestDto) {
    const profile = await this.patients.findOneForPatientUser(patientUserId)
    const requestedChanges = this.buildRequestedChanges(profile, input)
    return this.requests.save(
      this.requests.create({
        patientProfile: profile,
        requestedChanges,
        status: PatientChangeRequestStatus.Pending,
        reviewedBy: null,
        decisionReason: null,
        reviewedAt: null,
      }),
    )
  }

  async findForPatient(patientUserId: string) {
    const profile = await this.patients.findOneForPatientUser(patientUserId)
    return this.requests.find({
      where: { patientProfile: { id: profile.id } },
      order: { createdAt: 'DESC' },
    })
  }

  async findForNutritionist(patientProfileId: string, nutritionistId: string) {
    await this.patients.findOneForNutritionist(patientProfileId, nutritionistId)
    return this.requests.find({
      where: { patientProfile: { id: patientProfileId } },
      order: { createdAt: 'DESC' },
    })
  }

  async approve(id: string, nutritionistId: string, input: ReviewPatientChangeRequestDto) {
    return this.dataSource.transaction(async (manager) => {
      const request = await this.findRequestWithProfile(manager, id)
      this.assertPendingAndOwned(request, nutritionistId)

      const mergedAssessment = this.patients.normalizeAndValidateAssessment({
        ...request.patientProfile,
        ...request.requestedChanges,
      })
      await manager.getRepository(PatientProfile).update(request.patientProfile.id, mergedAssessment)

      request.status = PatientChangeRequestStatus.Approved
      request.reviewedBy = { id: nutritionistId } as User
      request.decisionReason = input.decisionReason?.trim() || null
      request.reviewedAt = new Date()
      return manager.getRepository(PatientProfileChangeRequest).save(request)
    })
  }

  async reject(id: string, nutritionistId: string, input: ReviewPatientChangeRequestDto) {
    const request = await this.findRequestWithProfile(this.dataSource.manager, id)
    this.assertPendingAndOwned(request, nutritionistId)
    request.status = PatientChangeRequestStatus.Rejected
    request.reviewedBy = { id: nutritionistId } as User
    request.decisionReason = input.decisionReason?.trim() || null
    request.reviewedAt = new Date()
    return this.requests.save(request)
  }

  private buildRequestedChanges(profile: PatientProfile, input: SubmitPatientChangeRequestDto) {
    const { fields, assessment } = this.patients.mergeAndValidateAssessment(profile, input)
    return Object.fromEntries(fields.map((field) => [field, assessment[field]]))
  }

  private async findRequestWithProfile(dataSource: Pick<DataSource, 'getRepository'>, id: string) {
    const request = await dataSource.getRepository(PatientProfileChangeRequest).findOne({
      where: { id },
      relations: { patientProfile: { nutritionist: true, user: true } },
    })
    if (!request) throw new NotFoundException('Patient change request not found')
    return request
  }

  private assertPendingAndOwned(request: PatientProfileChangeRequest, nutritionistId: string) {
    if (request.patientProfile.nutritionist.id !== nutritionistId) {
      throw new NotFoundException('Patient change request not found')
    }
    if (request.status !== PatientChangeRequestStatus.Pending) {
      throw new ConflictException('This patient change request has already been reviewed')
    }
  }
}
