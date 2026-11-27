import { ConfigService } from '@nestjs/config'

export const EMAIL_MAX_ATTEMPTS = 5
export const EMAIL_BATCH_SIZE = 10
export const EMAIL_LEASE_MS = 5 * 60_000
export const EMAIL_RETRY_WINDOW_MS = 23 * 60 * 60_000

export function emailSettings(config: ConfigService) {
  const enabled = config.get<string>('EMAIL_ENABLED') === 'true'
  const apiKey = config.get<string>('RESEND_API_KEY')?.trim() || ''
  const from = config.get<string>('EMAIL_FROM')?.trim() || ''
  const frontendUrl = config.get<string>('FRONTEND_URL')?.trim() || ''
  const timeout = Number(config.get<string>('EMAIL_TIMEOUT_MS') || 10000)
  let validUrl = false
  try {
    const url = new URL(frontendUrl)
    validUrl = ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash
  } catch {}
  const mailbox = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/
  const fromAddress = from.match(/<([^<>]+)>$/)?.[1] || from
  const ready =
    enabled &&
    apiKey.startsWith('re_') &&
    mailbox.test(fromAddress) &&
    !/[\r\n]/.test(from) &&
    validUrl &&
    Number.isFinite(timeout) &&
    timeout >= 100 &&
    timeout <= 30000
  return { enabled, ready, apiKey, from, frontendUrl, timeoutMs: timeout }
}
