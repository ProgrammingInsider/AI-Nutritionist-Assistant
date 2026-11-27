import { registerAs } from '@nestjs/config'

export const usdaConfig = registerAs('usda', () => ({
  apiKey: process.env.USDA_FDC_API_KEY ?? '',
  baseUrl: process.env.USDA_FDC_BASE_URL ?? 'https://api.nal.usda.gov/fdc/v1',
  timeoutMs: Number(process.env.USDA_FDC_TIMEOUT_MS ?? 8_000),
}))
