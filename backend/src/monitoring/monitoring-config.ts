import 'dotenv/config'

export const MONITORING_CRON = process.env.MONITORING_CRON?.trim() || '* * * * *'
export const MONITORING_TIMEZONE = process.env.MONITORING_TIMEZONE?.trim() || 'UTC'
export const WEIGHT_REMINDER_AGE_DAYS = 7
export const PLAN_EXPIRY_NOTICE_DAYS = 3

export function monitoringDate(now: Date, timeZone = MONITORING_TIMEZONE) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const part = (type: string) => parts.find((item) => item.type === type)!.value
  return `${part('year')}-${part('month')}-${part('day')}`
}
