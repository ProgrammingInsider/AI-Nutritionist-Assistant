import { registerAs } from '@nestjs/config'

export const geminiConfig = registerAs('gemini', () => ({
  apiKey: process.env.GEMINI_API_KEY ?? '',
  model: process.env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite',
  baseUrl: process.env.GEMINI_BASE_URL ?? 'https://generativelanguage.googleapis.com/v1beta',
  timeoutMs: Number(process.env.GEMINI_TIMEOUT_MS ?? 20_000),
}))
