import {
  BadGatewayException,
  GatewayTimeoutException,
  HttpException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common'
import type { ConfigType } from '@nestjs/config'

import { geminiConfig } from '../../config/gemini.config'

type GeminiGenerateResponse = {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
}

@Injectable()
export class GeminiClient {
  constructor(
    @Inject(geminiConfig.KEY)
    private readonly config: ConfigType<typeof geminiConfig>,
  ) {}

  async generateStructuredJson<T>(input: {
    prompt: string
    schema: object
    temperature?: number
    maxOutputTokens?: number
  }): Promise<T> {
    if (!this.config.apiKey || this.config.apiKey.startsWith('replace-with-')) {
      throw new ServiceUnavailableException('Gemini is not configured')
    }
    if (!Number.isFinite(this.config.timeoutMs) || this.config.timeoutMs <= 0) {
      throw new ServiceUnavailableException('Gemini timeout configuration is invalid')
    }

    const url = `${this.config.baseUrl.replace(/\/$/, '')}/models/${encodeURIComponent(this.config.model)}:generateContent`
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.config.apiKey },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: input.prompt }] }],
          generationConfig: {
            temperature: input.temperature ?? 0.2,
            maxOutputTokens: input.maxOutputTokens ?? 4096,
            responseMimeType: 'application/json',
            responseJsonSchema: input.schema,
          },
        }),
        signal: AbortSignal.timeout(this.config.timeoutMs),
      })
      if (!response.ok) throw new BadGatewayException(`Gemini request failed with status ${response.status}`)

      const payload = (await response.json()) as GeminiGenerateResponse
      const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('')
      if (!text) throw new BadGatewayException('Gemini returned no candidate content')
      try {
        return JSON.parse(text) as T
      } catch {
        throw new BadGatewayException('Gemini returned invalid JSON')
      }
    } catch (error) {
      if (error instanceof HttpException) throw error
      if (error instanceof Error && error.name === 'TimeoutError') {
        throw new GatewayTimeoutException('Gemini request timed out')
      }
      throw new BadGatewayException('Gemini could not be reached')
    }
  }
}
