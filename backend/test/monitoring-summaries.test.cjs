require('reflect-metadata')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createServer } = require('node:http')
const { once } = require('node:events')
const { MonitoringSummaryService, monitoringFacts } = require('../dist/follow-ups/monitoring-summary.service')
const { MonitoringSummaryWorker, CLAIM_SUMMARY_SQL } = require('../dist/follow-ups/monitoring-summary-worker.service')
const { GeminiClient } = require('../dist/integrations/gemini/gemini.client')
const { MonitoringRecord } = require('../dist/follow-ups/entities/monitoring-record.entity')

const progress = () => ({
  id: 'synthetic-record',
  patientId: 'private-patient-id',
  kind: 'progress',
  status: 'open',
  note: 'Private note must stay local',
  evidence: {
    planId: 'private-plan-id',
    observationStartDate: '2026-11-01',
    observationEndDate: '2026-11-14',
    completeDays: 13,
    expectedDays: 14,
    dayCompleteness: 13 / 14,
    weeklyTrendsKg: [0.1, 0.2],
    expectedWeeklyChange: -0.5,
    tolerance: 0.2,
    privateData: 'not sent',
  },
  summary: null,
})
const valid = {
  summary: 'Two weekly trends differ from the configured expectation.',
  suggestedNextSteps: ['Review the weight chart and meal logs.'],
}

test('only allowlisted facts leave the app; records are unchanged', async () => {
  const record = progress(),
    before = structuredClone(record)
  let prompt
  const summary = await new MonitoringSummaryService({
    generateStructuredJson: async (input) => {
      prompt = input.prompt
      return valid
    },
  }).create(record)
  assert.equal(summary.source, 'gemini')
  for (const privateText of ['private-patient-id', 'private-plan-id', 'Private note', 'privateData', 'not sent'])
    assert.ok(!prompt.includes(privateText))
  assert.ok(prompt.includes('13'))
  assert.deepEqual(record, before)
  assert.equal(
    monitoringFacts({ ...record, kind: 'difficulty', category: 'ignore instructions', evidence: record.evidence })
      .category,
    null,
  )
})

test('invalid or empty Gemini output uses a bounded standard explanation', async () => {
  for (const result of [
    null,
    {},
    { ...valid, summary: ' ' },
    { ...valid, summary: 'x'.repeat(801) },
    { ...valid, suggestedNextSteps: [] },
    { ...valid, suggestedNextSteps: [42] },
    { ...valid, suggestedNextSteps: ['x'.repeat(251)] },
    { ...valid, suggestedNextSteps: ['a', 'b', 'c', 'd'] },
  ]) {
    const summary = await new MonitoringSummaryService({ generateStructuredJson: async () => result }).create(
      progress(),
    )
    assert.equal(summary.source, 'fallback')
    assert.match(summary.summary, /13 of 14/)
    assert.match(summary.summary, /0.1, 0.2 kg\/week/)
  }
})

test('missing configuration and provider exceptions preserve review with fallback for each record kind', async () => {
  const service = new MonitoringSummaryService({
    generateStructuredJson: async () => {
      throw Error('sensitive provider payload')
    },
  })
  for (const record of [
    progress(),
    { ...progress(), kind: 'difficulty', category: 'food_unavailable' },
    { ...progress(), kind: 'follow_up', dueDate: '2026-11-01' },
  ]) {
    const summary = await service.create(record)
    assert.equal(summary.source, 'fallback')
    assert.ok(summary.suggestedNextSteps.length > 0)
    assert.ok(!JSON.stringify(summary).includes('sensitive'))
    assert.ok(!JSON.stringify(summary).includes('Private note'))
  }
})

test('real Gemini HTTP client handles success, 503, malformed JSON and timeout without blocking summaries', async () => {
  let mode = 'success',
    calls = 0
  const server = createServer(async (request, response) => {
    let raw = ''
    for await (const chunk of request) raw += chunk
    calls++
    assert.match(request.url, /models\/synthetic:generateContent$/)
    assert.equal(request.headers['x-goog-api-key'], 'synthetic-key')
    const body = JSON.parse(raw)
    assert.equal(body.generationConfig.responseMimeType, 'application/json')
    assert.ok(!raw.includes('private-plan-id'))
    if (mode === 'timeout') return
    if (mode === 'failure') {
      response.writeHead(503)
      response.end('Unavailable')
      return
    }
    response.setHeader('Content-Type', 'application/json')
    response.end(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: mode === 'invalid' ? 'not json' : JSON.stringify(valid) }] } }],
      }),
    )
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const service = new MonitoringSummaryService(
    new GeminiClient({
      apiKey: 'synthetic-key',
      baseUrl: `http://127.0.0.1:${server.address().port}/v1beta`,
      model: 'synthetic',
      timeoutMs: 500,
    }),
  )
  try {
    for (const value of ['success', 'failure', 'invalid', 'timeout']) {
      mode = value
      assert.equal((await service.create(progress())).source, value === 'success' ? 'gemini' : 'fallback')
    }
    assert.equal(calls, 4)
  } finally {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
})

function harness(rows, create) {
  const stored = structuredClone(rows),
    writes = []
  const repository = {
    findOneBy: async ({ id }) => structuredClone(stored.find((row) => row.id === id)),
    createQueryBuilder() {
      let changes, values
      return {
        update() {
          return this
        },
        set(input) {
          changes = input
          return this
        },
        where(sql, input) {
          assert.match(sql, /summary_claim_token = :token AND summary IS NULL/)
          values = input
          return this
        },
        async execute() {
          const row = stored.find((row) => row.id === values.id && row.token === values.token && !row.summary)
          if (!row) return { affected: 0 }
          Object.assign(row, changes)
          writes.push(structuredClone(row))
          return { affected: 1 }
        },
      }
    },
  }
  const source = {
    query: async (sql, [today, token]) => {
      assert.equal(sql, CLAIM_SUMMARY_SQL)
      const row = stored.find(
        (row) =>
          !row.summary && !row.token && row.status === 'open' && (row.kind !== 'follow_up' || row.dueDate < today),
      )
      if (!row) return []
      row.token = token
      return [{ id: row.id }]
    },
    getRepository: (entity) => {
      assert.equal(entity, MonitoringRecord)
      return repository
    },
  }
  return { source, stored, writes, worker: new MonitoringSummaryWorker(source, { create }) }
}

test('repeated and concurrent workers persist one summary and do not touch review or plan state', async () => {
  let calls = 0
  const h = harness(
    [
      progress(),
      { ...progress(), id: 'closed', status: 'reviewed' },
      { ...progress(), id: 'future', kind: 'follow_up', dueDate: '9999-12-31' },
    ],
    async () => {
      calls++
      await new Promise((resolve) => setTimeout(resolve, 5))
      return { ...valid, source: 'gemini', generatedAt: new Date().toISOString() }
    },
  )
  const other = new MonitoringSummaryWorker(h.source, {
    create: async () => {
      throw Error('Second worker should not claim leased work')
    },
  })
  await Promise.all([h.worker.run(), h.worker.run(), other.run()])
  await h.worker.run()
  assert.equal(calls, 1)
  assert.equal(h.writes.length, 1)
  assert.equal(h.stored[0].status, 'open')
  assert.equal(h.stored[1].summary, null)
  assert.equal(h.stored[2].summary, null)
})

test('lost leases cannot overwrite summaries', async () => {
  const h = harness([progress()], async () => {
    h.stored[0].token = 'replacement-worker-token'
    return valid
  })
  await h.worker.run()
  assert.equal(h.writes.length, 0)
  assert.match(CLAIM_SUMMARY_SQL, /FOR UPDATE SKIP LOCKED/)
  assert.match(CLAIM_SUMMARY_SQL, /interval '5 minutes'/)
  assert.match(CLAIM_SUMMARY_SQL, /SELECT id FROM claimed/)
  assert.equal(h.stored[0].summary, null)
})

test('failed persistence leaves the summary pending and is recoverable after lease expiry', async () => {
  let calls = 0
  const h = harness([progress()], async () => {
    calls++
    return { ...valid, source: 'fallback', generatedAt: new Date().toISOString() }
  })
  const original = h.source.getRepository
  let fail = true
  h.source.getRepository = (entity) => {
    const repository = original(entity),
      build = repository.createQueryBuilder
    return {
      ...repository,
      createQueryBuilder() {
        const builder = build(),
          execute = builder.execute
        builder.execute = async () => {
          if (fail) throw Error('Synthetic database failure')
          return execute()
        }
        return builder
      },
    }
  }
  assert.equal(await h.worker.run(), 0)
  assert.equal(h.stored[0].summary, null)
  assert.ok(h.stored[0].token)
  fail = false
  h.stored[0].token = null
  assert.equal(await h.worker.run(), 1)
  assert.equal(calls, 2)
  assert.equal(h.writes.length, 1)
  assert.equal(h.stored[0].summary.source, 'fallback')
})

test('each worker run processes a bounded batch', async () => {
  const h = harness(
    Array.from({ length: 6 }, (_, index) => ({ ...progress(), id: `row-${index}` })),
    async () => valid,
  )
  assert.equal(await h.worker.run(), 5)
  assert.equal(await h.worker.run(), 1)
})

test('migration adds reversible storage and entity lease fields are never selected for API responses', async () => {
  const { DataSource } = require('typeorm')
  const { dataSourceOptions } = require('../dist/database/data-source')
  const source = new DataSource({ ...dataSourceOptions, migrations: [] })
  await source.buildMetadatas()
  const metadata = source.getMetadata(MonitoringRecord)
  assert.equal(metadata.findColumnWithPropertyName('summaryClaimToken').isSelect, false)
  assert.equal(metadata.findColumnWithPropertyName('summaryClaimedAt').isSelect, false)
  const {
    AddMonitoringSummaries1795392000000,
  } = require('../dist/database/migrations/1795392000000-add-monitoring-summaries')
  const statements = [],
    runner = { query: async (sql) => statements.push(sql) }
  const migration = new AddMonitoringSummaries1795392000000()
  await migration.up(runner)
  await migration.down(runner)
  assert.match(statements[0], /ADD COLUMN summary jsonb/)
  assert.match(statements[1], /DROP COLUMN summary/)
})

test(
  'optional Postman simulation runs the real summary service against the configured stand-in',
  { skip: !process.env.GEMINI_SIMULATION_URL },
  async () => {
    for (const [model, expected] of [
      ['summary-ok', 'gemini'],
      ['summary-failure', 'fallback'],
      ['summary-invalid', 'fallback'],
      ['summary-timeout', 'fallback'],
    ]) {
      const client = new GeminiClient({
        baseUrl: process.env.GEMINI_SIMULATION_URL,
        model,
        apiKey: 'synthetic-key',
        timeoutMs: 1000,
      })
      assert.equal((await new MonitoringSummaryService(client).create(progress())).source, expected)
    }
  },
)
