import { Injectable, NotFoundException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { PatientProfile } from '../patients/entities/patient-profile.entity'
import { WeightEntryDateRangeDto } from './dto/weight-entry-date-range.dto'
import { UpsertWeightEntryDto } from './dto/upsert-weight-entry.dto'
import { WeightEntry } from './entities/weight-entry.entity'

@Injectable()
export class WeightEntriesService {
  constructor(
    @InjectRepository(WeightEntry) private readonly entries: Repository<WeightEntry>,
    @InjectRepository(PatientProfile) private readonly profiles: Repository<PatientProfile>,
  ) {}

  async upsertForPatient(patientUserId: string, date: string, input: UpsertWeightEntryDto) {
    const profile = await this.profiles.findOne({ where: { user: { id: patientUserId } } })
    if (!profile) throw new NotFoundException('Patient profile not found')

    const entry =
      (await this.entries.findOne({ where: { patientProfile: { id: profile.id }, recordedDate: date } })) ??
      this.entries.create({ patientProfile: profile, recordedDate: date })
    entry.weightKg = input.weightKg
    entry.note = input.note?.trim() || null
    return this.entries.save(entry)
  }

  async findForPatient(patientUserId: string, dates: WeightEntryDateRangeDto) {
    const profile = await this.profiles.findOne({ where: { user: { id: patientUserId } } })
    if (!profile) throw new NotFoundException('Patient profile not found')
    return this.findForProfile(profile.id, dates)
  }

  async findForNutritionist(patientProfileId: string, nutritionistId: string, dates: WeightEntryDateRangeDto) {
    const profile = await this.profiles.findOne({
      where: { id: patientProfileId, nutritionist: { id: nutritionistId } },
    })
    if (!profile) throw new NotFoundException('Patient not found')
    return this.findForProfile(profile.id, dates)
  }

  private async findForProfile(patientProfileId: string, dates: WeightEntryDateRangeDto) {
    const query = this.entries
      .createQueryBuilder('entry')
      .where('entry.patient_profile_id = :patientProfileId', { patientProfileId })
      .orderBy('entry.recorded_date', 'ASC')
    if (dates.from) query.andWhere('entry.recorded_date >= :from', { from: dates.from })
    if (dates.to) query.andWhere('entry.recorded_date <= :to', { to: dates.to })
    return query.getMany()
  }
}
