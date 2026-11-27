import type { JwtSignOptions } from '@nestjs/jwt'

type JwtExpiresIn = NonNullable<JwtSignOptions['expiresIn']>

const durationPattern = /^\d+(?:ms|s|m|h|d|w|y)$/

export function getJwtExpiresIn(value: string | undefined, fallback: string): JwtExpiresIn {
  const duration = value ?? fallback
  if (!durationPattern.test(duration)) {
    throw new Error(`Invalid JWT expiry duration: ${duration}`)
  }

  return duration as JwtExpiresIn
}
