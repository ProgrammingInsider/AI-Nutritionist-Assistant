import { Injectable } from '@nestjs/common'

import { GeminiClient } from '../integrations/gemini/gemini.client'

type ExplanationInput = {
  currentEnergyKcal: number
  proposedEnergyKcal: number
  adjustmentKcal: number
  evidence: Record<string, unknown>
  uncertainty: string[]
}

@Injectable()
export class AdaptiveEnergyExplanationService {
  constructor(private readonly gemini: GeminiClient) {}

  async create(input: ExplanationInput) {
    const fallback = this.fallback(input)
    try {
      const result = await this.gemini.generateStructuredJson<{ explanation?: unknown }>({
        prompt: [
          'Write a concise explanation for a nutritionist reviewing an energy-target proposal.',
          'Use only the supplied calculated facts. Do not change any number, make medical claims, or give patient-facing advice.',
          `Calculated facts: ${JSON.stringify(input)}`,
        ].join('\n\n'),
        schema: {
          type: 'object',
          properties: { explanation: { type: 'string', maxLength: 800 } },
          required: ['explanation'],
          additionalProperties: false,
        },
        temperature: 0,
        maxOutputTokens: 250,
      })
      return typeof result.explanation === 'string' && result.explanation.trim() ? result.explanation.trim() : fallback
    } catch {
      return fallback
    }
  }

  private fallback(input: ExplanationInput) {
    const completeness = input.evidence.dayCompleteness
    const trend = input.evidence.weightTrendKgPerWeek
    return [
      `A ${input.adjustmentKcal > 0 ? 'increase' : 'decrease'} from ${input.currentEnergyKcal} to ${input.proposedEnergyKcal} kcal/day is proposed for nutritionist review.`,
      `Completed-day completeness was ${typeof completeness === 'number' ? `${Math.round(completeness * 100)}%` : 'unavailable'} and the calculated weight trend was ${typeof trend === 'number' ? `${trend.toFixed(2)} kg/week` : 'unavailable'}.`,
      'This is a simplified energy-balance proposal and remains inactive until approved.',
    ].join(' ')
  }
}
