import type { WeightEntry } from '../weight-entries/entities/weight-entry.entity'
import { daysBetweenDates, todayDate } from '../meal-plans/meal-plan-schedule'

export const MAX_LATEST_WEIGHT_AGE_DAYS = 7
export const WEIGHT_OBSERVATION_WINDOW_DAYS = 21
export const WEIGHT_CHANGE_REVIEW_PERCENT = 5
export const WEIGHT_CHANGE_REVIEW_INTERVAL_DAYS = 7

type WeightRecord = Pick<WeightEntry, 'recordedDate' | 'weightKg'>
type WeightDataQuality =
  | { usable: true; abruptWeightChangeBypassed?: boolean }
  | { usable: false; reason: string; evidence: Record<string, unknown>; uncertainty: string[] }

export function checkWeightDataQuality(
  entries: WeightRecord[],
  asOfDate = todayDate(),
  bypassWeightChangeCheck = false,
): WeightDataQuality {
  const defer = (reason: string, evidence: Record<string, unknown>): WeightDataQuality => ({
    usable: false,
    reason,
    evidence: { assessmentDate: asOfDate, ...evidence },
    uncertainty: [
      'These engineering checks request review; they do not establish that a recorded weight is incorrect.',
    ],
  })
  for (const entry of entries) {
    const timestamp = Date.parse(`${entry.recordedDate}T00:00:00.000Z`)
    if (
      !Number.isFinite(timestamp) ||
      new Date(timestamp).toISOString().slice(0, 10) !== entry.recordedDate ||
      !Number.isFinite(entry.weightKg) ||
      entry.weightKg <= 0
    ) {
      return defer('A weight entry has an unusable date or weight. Review the entries before assessment.', {
        dataQualityCheck: 'invalid_weight_entry',
      })
    }
  }
  const sorted = [...entries].sort((a, b) => a.recordedDate.localeCompare(b.recordedDate))
  const future = sorted.filter((entry) => entry.recordedDate > asOfDate)
  if (future.length)
    return defer(`Weight entries dated after ${asOfDate} must be reviewed before assessment.`, {
      dataQualityCheck: 'future_weight_entry',
      futureWeightDates: future.map((entry) => entry.recordedDate),
    })
  const latest = sorted.at(-1)
  if (!latest) return defer('No weight entries are available.', { dataQualityCheck: 'missing_weight_entries' })
  const ageDays = daysBetweenDates(latest.recordedDate, asOfDate)
  if (ageDays > MAX_LATEST_WEIGHT_AGE_DAYS) {
    return defer(
      `The latest weight is ${ageDays} days old. Record a weight within the last ${MAX_LATEST_WEIGHT_AGE_DAYS} days before assessment.`,
      {
        dataQualityCheck: 'stale_weight_entries',
        latestWeightDate: latest.recordedDate,
        latestWeightAgeDays: ageDays,
        maximumWeightAgeDays: MAX_LATEST_WEIGHT_AGE_DAYS,
      },
    )
  }
  const recent = sorted.filter(
    (entry) => daysBetweenDates(entry.recordedDate, latest.recordedDate) < WEIGHT_OBSERVATION_WINDOW_DAYS,
  )
  let abruptWeightChangeBypassed = false
  for (let index = 1; index < recent.length; index++) {
    const previous = recent[index - 1]
    const current = recent[index]
    const intervalDays = daysBetweenDates(previous.recordedDate, current.recordedDate)
    if (intervalDays === 0)
      return defer(`Multiple weights exist for ${current.recordedDate}. Review the entries before assessment.`, {
        dataQualityCheck: 'duplicate_weight_date',
        recordedDate: current.recordedDate,
      })
    const changePercent = (Math.abs(current.weightKg - previous.weightKg) / previous.weightKg) * 100
    const allowedPercent = WEIGHT_CHANGE_REVIEW_PERCENT * Math.max(1, intervalDays / WEIGHT_CHANGE_REVIEW_INTERVAL_DAYS)
    if (changePercent > allowedPercent + 1e-9) {
      if (bypassWeightChangeCheck) {
        abruptWeightChangeBypassed = true
        continue
      }
      return defer(
        `Weight changed from ${previous.weightKg} kg (${previous.recordedDate}) to ${current.weightKg} kg (${current.recordedDate}). Review these entries before assessment.`,
        {
          dataQualityCheck: 'abrupt_weight_change',
          previousWeightDate: previous.recordedDate,
          currentWeightDate: current.recordedDate,
          previousWeightKg: previous.weightKg,
          currentWeightKg: current.weightKg,
          intervalDays,
          weightChangePercent: Number(changePercent.toFixed(2)),
          reviewThresholdPercent: Number(allowedPercent.toFixed(2)),
        },
      )
    }
  }
  return abruptWeightChangeBypassed ? { usable: true, abruptWeightChangeBypassed: true } : { usable: true }
}
