import {
  BadGatewayException,
  GatewayTimeoutException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
import type { ConfigType } from '@nestjs/config'

import { usdaConfig } from '../../config/usda.config'

@Injectable()
export class UsdaClient {
  constructor(
    @Inject(usdaConfig.KEY)
    private readonly config: ConfigType<typeof usdaConfig>,
  ) {}

  async getJson<T extends Record<string, unknown>>(path: string, parameters: Record<string, string> = {}) {
    if (!this.config.apiKey || this.config.apiKey.startsWith('replace-with-')) {
      throw new ServiceUnavailableException('USDA FoodData Central is not configured')
    }
    if (!Number.isFinite(this.config.timeoutMs) || this.config.timeoutMs <= 0) {
      throw new ServiceUnavailableException('USDA timeout configuration is invalid')
    }

    const url = new URL(`${this.config.baseUrl.replace(/\/$/, '')}${path}`)
    url.searchParams.set('api_key', this.config.apiKey)
    for (const [key, value] of Object.entries(parameters)) url.searchParams.set(key, value)

    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(this.config.timeoutMs) })
      if (response.status === 404) throw new NotFoundException('USDA food not found')
      if (!response.ok) throw new BadGatewayException(`USDA request failed with status ${response.status}`)
      return (await response.json()) as T
    } catch (error) {
      if (error instanceof HttpException) throw error
      if (error instanceof Error && error.name === 'TimeoutError') {
        throw new GatewayTimeoutException('USDA request timed out')
      }
      throw new BadGatewayException('USDA FoodData Central could not be reached')
    }
  }
}
