import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common'
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'

import { Roles } from '../auth/decorators/roles.decorator'
import type { User } from '../users/entities/user.entity'
import { UserRole } from '../users/entities/user-role.enum'
import { CreatePatientDto } from './dto/create-patient.dto'
import { UpdatePatientAssessmentDto } from './dto/update-patient-assessment.dto'
import { SubmitPatientChangeRequestDto } from './dto/submit-patient-change-request.dto'
import { ReviewPatientChangeRequestDto } from './dto/review-patient-change-request.dto'
import { PatientChangeRequestsService } from './patient-change-requests.service'
import { PatientsService } from './patients.service'

type AuthenticatedRequest = { user: User }

@ApiTags('patients')
@ApiBearerAuth()
@Roles(UserRole.Nutritionist)
@Controller('patients')
export class PatientsController {
  constructor(
    private readonly patients: PatientsService,
    private readonly changeRequests: PatientChangeRequestsService,
  ) {}

  @Post()
  create(@Req() request: AuthenticatedRequest, @Body() dto: CreatePatientDto) {
    return this.patients.create(request.user.id, dto)
  }

  @Get()
  findAll(@Req() request: AuthenticatedRequest, @Query('search') search?: string) {
    return this.patients.findAllForNutritionist(request.user.id, search)
  }

  @Get('me')
  @Roles(UserRole.Patient)
  findMyProfile(@Req() request: AuthenticatedRequest) {
    return this.patients.findOneForPatientUser(request.user.id)
  }

  @Post('me/change-requests')
  @Roles(UserRole.Patient)
  submitChangeRequest(@Req() request: AuthenticatedRequest, @Body() dto: SubmitPatientChangeRequestDto) {
    return this.changeRequests.submit(request.user.id, dto)
  }

  @Get('me/change-requests')
  @Roles(UserRole.Patient)
  findMyChangeRequests(@Req() request: AuthenticatedRequest) {
    return this.changeRequests.findForPatient(request.user.id)
  }

  @Get(':id/change-requests')
  findChangeRequests(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.changeRequests.findForNutritionist(id, request.user.id)
  }

  @Get(':id')
  findOne(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.patients.findOneForNutritionist(id, request.user.id)
  }

  @Patch(':id')
  updateAssessment(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: UpdatePatientAssessmentDto,
  ) {
    return this.patients.updateAssessment(id, request.user.id, dto)
  }

  @Post('change-requests/:id/approve')
  approveChangeRequest(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: ReviewPatientChangeRequestDto,
  ) {
    return this.changeRequests.approve(id, request.user.id, dto)
  }

  @Post('change-requests/:id/reject')
  rejectChangeRequest(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: ReviewPatientChangeRequestDto,
  ) {
    return this.changeRequests.reject(id, request.user.id, dto)
  }
}
