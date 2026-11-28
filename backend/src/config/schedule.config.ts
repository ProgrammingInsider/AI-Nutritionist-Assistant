import 'dotenv/config'

// Cron expressions are read once at startup because @Cron() needs them when the class is defined.
// Defaults suit local development; set slower values in production to stay within free-tier quotas.
const cron = (name: string, fallback: string) => process.env[name]?.trim() || fallback

export const SCHEDULER_ENABLED = process.env.SCHEDULER_ENABLED?.trim().toLowerCase() !== 'false'
export const EMAIL_WORKER_CRON = cron('EMAIL_WORKER_CRON', '* * * * *')
export const MONITORING_SUMMARY_CRON = cron('MONITORING_SUMMARY_CRON', '* * * * *')
