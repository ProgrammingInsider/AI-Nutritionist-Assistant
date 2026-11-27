import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { emailSettings } from './email-config'
import type { EmailRequest } from './email-template'

export class EmailSendError extends Error {
  constructor(
    public readonly code: string,
    public readonly retryable: boolean,
    public readonly retryAfterMs = 0,
  ) {
    super(code)
  }
}

@Injectable()
export class ResendEmailService {
  private readonly endpoint = 'https://api.resend.com/emails'
  constructor(private readonly config: ConfigService) {}

  async send(payload: EmailRequest, deliveryId: string): Promise<string> {
    const settings = emailSettings(this.config)
    if (!settings.ready) throw new EmailSendError('EMAIL_NOT_CONFIGURED', false)
    let response: Response
    try {
      response = await fetch(this.endpoint, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(settings.timeoutMs),
        headers: {
          Authorization: `Bearer ${settings.apiKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': `notification/${deliveryId}`,
        },
        body: JSON.stringify(payload),
      })
    } catch {
      throw new EmailSendError('RESEND_NETWORK_OR_TIMEOUT', true)
    }
    const body = (await response.json().catch(() => null)) as { id?: unknown; name?: unknown } | null
    if (!response.ok) {
      const concurrent = response.status === 409 && body?.name === 'concurrent_idempotent_requests'
      const retryable = concurrent || response.status === 408 || response.status === 429 || response.status >= 500
      const retryAfter = response.headers.get('retry-after')
      const seconds = retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) * 1000 : 0
      const delay = seconds || (retryAfter ? Math.max(0, Date.parse(retryAfter) - Date.now()) : 0)
      throw new EmailSendError(`RESEND_HTTP_${response.status}`, retryable, Number.isFinite(delay) ? delay : 0)
    }
    if (!body || typeof body.id !== 'string' || !/^[\da-f-]{36}$/i.test(body.id))
      throw new EmailSendError('RESEND_INVALID_RESPONSE', true)
    return body.id
  }
}
