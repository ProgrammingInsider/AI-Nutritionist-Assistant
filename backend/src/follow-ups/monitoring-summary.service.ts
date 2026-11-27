import { Injectable } from '@nestjs/common'
import { GeminiClient } from '../integrations/gemini/gemini.client'
import type { MonitoringRecord } from './entities/monitoring-record.entity'

export type MonitoringSummary = {
  summary: string
  suggestedNextSteps: string[]
  source: 'gemini' | 'fallback'
  generatedAt: string
}

export function monitoringFacts(record: MonitoringRecord) {
  const evidence: Record<string, unknown> = {}
  if (record.kind === 'progress') {
    for (const key of [
      'observationStartDate',
      'observationEndDate',
      'completeDays',
      'expectedDays',
      'dayCompleteness',
      'expectedWeeklyChange',
      'tolerance',
      'weeklyTrendsKg',
    ]) {
      const value = record.evidence?.[key]
      if (typeof value === 'number' && Number.isFinite(value)) evidence[key] = value
      else if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) evidence[key] = value
      else if (
        Array.isArray(value) &&
        value.length === 2 &&
        value.every((entry) => typeof entry === 'number' && Number.isFinite(entry))
      )
        evidence[key] = value
    }
  }
  return {
    kind: record.kind,
    category:
      record.kind === 'difficulty' &&
      ['hunger', 'food_unavailable', 'following_plan', 'other'].includes(record.category ?? '')
        ? record.category
        : null,
    dueDate: record.kind === 'follow_up' ? record.dueDate : null,
    evidence,
  }
}

@Injectable()
export class MonitoringSummaryService {
  constructor(private readonly gemini: GeminiClient) {}

  async create(record: MonitoringRecord): Promise<MonitoringSummary> {
    const facts = monitoringFacts(record)
    const generatedAt = new Date().toISOString()
    try {
      const result = await this.gemini.generateStructuredJson<{ summary?: unknown; suggestedNextSteps?: unknown }>({
        prompt: [
          'Summarize a monitoring flag for the responsible nutritionist. Return a concise summary and 1 to 3 suggested review steps.',
          'Use only supplied facts. Preserve numbers and units: trends, expectation and tolerance are kg/week; dayCompleteness is a fraction.',
          'progress means two consecutive weekly trends differ from the configured expectation. follow_up means an open scheduled follow-up is overdue. difficulty means a patient reported the category; details remain in the app.',
          'Missing data alone is not non-adherence. Do not invent causes, diagnose, prescribe, recommend calorie/portion changes or bypass safeguards. Suggest reviewing records, discussing context or using the existing adaptive assessment where appropriate. All decisions remain with the nutritionist.',
          `Facts: ${JSON.stringify(facts)}`,
        ].join('\n\n'),
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string', maxLength: 800 },
            suggestedNextSteps: { type: 'array', minItems: 1, maxItems: 3, items: { type: 'string', maxLength: 250 } },
          },
          required: ['summary', 'suggestedNextSteps'],
          additionalProperties: false,
        },
        temperature: 0,
        maxOutputTokens: 600,
      })
      if (
        typeof result?.summary === 'string' &&
        result.summary.trim() &&
        result.summary.length <= 800 &&
        Array.isArray(result.suggestedNextSteps) &&
        result.suggestedNextSteps.length >= 1 &&
        result.suggestedNextSteps.length <= 3 &&
        result.suggestedNextSteps.every((step) => typeof step === 'string' && step.trim() && step.length <= 250)
      ) {
        return {
          summary: result.summary.trim(),
          suggestedNextSteps: result.suggestedNextSteps.map((step: string) => step.trim()),
          source: 'gemini',
          generatedAt,
        }
      }
    } catch {}
    if (record.kind === 'difficulty')
      return {
        summary: `The patient reported a difficulty (${facts.category?.replace(/_/g, ' ') ?? 'other'}). The original report is available in this record.`,
        suggestedNextSteps: [
          'Read the original report and discuss the difficulty with the patient.',
          'Record your review and arrange a follow-up if needed.',
        ],
        source: 'fallback',
        generatedAt,
      }
    if (record.kind === 'follow_up')
      return {
        summary: `The follow-up scheduled for ${record.dueDate} is overdue and still open.`,
        suggestedNextSteps: [
          'Review the follow-up note and contact the patient if appropriate.',
          'Mark the follow-up completed after it has taken place.',
        ],
        source: 'fallback',
        generatedAt,
      }
    const e = facts.evidence
    const trends = Array.isArray(e.weeklyTrendsKg)
      ? ` Observed weekly trends: ${e.weeklyTrendsKg.join(', ')} kg/week.`
      : ''
    return {
      summary: `Two consecutive weekly trends differ from the configured expectation.${trends} Expected change: ${e.expectedWeeklyChange ?? 'unavailable'} kg/week; tolerance: ${e.tolerance ?? 'unavailable'} kg/week. Completed days: ${e.completeDays ?? 'unavailable'} of ${e.expectedDays ?? 'unavailable'}.`,
      suggestedNextSteps: [
        'Review the weight chart, meal logs and patient context.',
        'Consider running the adaptive assessment if a target review is warranted.',
      ],
      source: 'fallback',
      generatedAt,
    }
  }
}
