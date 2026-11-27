import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm'
import { hash } from 'bcryptjs'
import { DataSource, Repository } from 'typeorm'

import { User } from '../users/entities/user.entity'
import { UserRole } from '../users/entities/user-role.enum'
import { PatientAssessmentDto } from './dto/patient-assessment.dto'
import { CreatePatientDto } from './dto/create-patient.dto'
import { UpdatePatientAssessmentDto } from './dto/update-patient-assessment.dto'
import { PatientProfile } from './entities/patient-profile.entity'

const patientAssessmentFields = [
  'heightCm',
  'currentWeightKg',
  'dateOfBirth',
  'sex',
  'goals',
  'activityLevel',
  'healthNotes',
  'allergies',
  'prohibitedFoods',
  'dietaryRestrictions',
  'preferences',
  'weeklyBudget',
  'mealsPerDay',
] as const

@Injectable()
export class PatientsService {
  constructor(
    @InjectRepository(PatientProfile) private readonly profiles: Repository<PatientProfile>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async create(nutritionistId: string, input: CreatePatientDto) {
    const email = input.email.trim().toLowerCase()
    const exists = await this.dataSource.getRepository(User).exist({ where: { email } })
    if (exists) throw new ConflictException('A user already exists with this email address')

    const assessment = this.normalizeAndValidateAssessment(input)
    return this.dataSource.transaction(async (manager) => {
      const patientUser = await manager.getRepository(User).save(
        manager.getRepository(User).create({
          email,
          displayName: input.displayName.trim(),
          role: UserRole.Patient,
          passwordHash: await hash(input.password, 12),
        }),
      )

      return manager.getRepository(PatientProfile).save(
        manager.getRepository(PatientProfile).create({
          ...assessment,
          user: patientUser,
          nutritionist: { id: nutritionistId } as User,
        }),
      )
    })
  }

  async findAllForNutritionist(nutritionistId: string, search?: string) {
    const query = this.profiles
      .createQueryBuilder('profile')
      .leftJoinAndSelect('profile.user', 'patient')
      .where('profile.nutritionist_id = :nutritionistId', { nutritionistId })
      .orderBy('profile.updated_at', 'DESC')

    const term = search?.trim()
    if (term) {
      query.andWhere('(patient.display_name ILIKE :term OR patient.email ILIKE :term)', {
        term: `%${term}%`,
      })
    }

    return query.getMany()
  }

  async findOneForNutritionist(id: string, nutritionistId: string) {
    const profile = await this.profiles
      .createQueryBuilder('profile')
      .leftJoinAndSelect('profile.user', 'patient')
      .where('profile.id = :id', { id })
      .andWhere('profile.nutritionist_id = :nutritionistId', { nutritionistId })
      .getOne()

    if (!profile) throw new NotFoundException('Patient not found')
    return profile
  }

  async findOneForPatientUser(userId: string) {
    const profile = await this.profiles
      .createQueryBuilder('profile')
      .leftJoinAndSelect('profile.user', 'patient')
      .where('profile.user_id = :userId', { userId })
      .getOne()

    if (!profile) throw new NotFoundException('Patient profile not found')
    return profile
  }

  async updateAssessment(id: string, nutritionistId: string, input: UpdatePatientAssessmentDto) {
    const profile = await this.findOneForNutritionist(id, nutritionistId)
    const { assessment } = this.mergeAndValidateAssessment(profile, input)
    await this.profiles.update(id, assessment)
    return this.findOneForNutritionist(id, nutritionistId)
  }

  mergeAndValidateAssessment(profile: PatientProfile, input: PatientAssessmentDto) {
    const fields = patientAssessmentFields.filter((field) => input[field] !== undefined)
    if (!fields.length) throw new BadRequestException('At least one assessment field must be provided')

    const submittedChanges = Object.fromEntries(fields.map((field) => [field, input[field]]))
    return {
      fields,
      assessment: this.normalizeAndValidateAssessment({ ...profile, ...submittedChanges } as PatientProfile),
    }
  }

  normalizeAndValidateAssessment(input: PatientAssessmentDto | PatientProfile) {
    const allergies = this.normalizeList(input.allergies)
    const prohibitedFoods = this.normalizeList(input.prohibitedFoods)
    const preferences = this.normalizeList(input.preferences)
    const unsafePreferences = preferences.filter((preference) =>
      new Set([...allergies, ...prohibitedFoods]).has(preference),
    )

    if (unsafePreferences.length) {
      throw new BadRequestException(
        `Preferences conflict with allergies or prohibited foods: ${unsafePreferences.join(', ')}`,
      )
    }

    return {
      heightCm: input.heightCm ?? null,
      currentWeightKg: input.currentWeightKg ?? null,
      dateOfBirth: input.dateOfBirth ?? null,
      sex: input.sex ?? null,
      goals: this.normalizeList(input.goals),
      activityLevel: input.activityLevel?.trim() || null,
      healthNotes: input.healthNotes?.trim() || null,
      allergies,
      prohibitedFoods,
      dietaryRestrictions: this.normalizeList(input.dietaryRestrictions),
      preferences,
      weeklyBudget: input.weeklyBudget ?? null,
      mealsPerDay: input.mealsPerDay ?? null,
    }
  }

  private normalizeList(values?: string[]) {
    return [...new Set((values ?? []).map((value) => value.trim().toLowerCase()).filter(Boolean))]
  }
}
