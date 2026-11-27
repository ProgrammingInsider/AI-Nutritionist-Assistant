require('reflect-metadata')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { DataSource } = require('typeorm')
const { DashboardService } = require('../dist/dashboard/dashboard.service')
const { DashboardController } = require('../dist/dashboard/dashboard.controller')
const { DashboardDateQueryDto } = require('../dist/dashboard/dashboard.dto')
const { PatientProfile } = require('../dist/patients/entities/patient-profile.entity')
const { MealPlan } = require('../dist/meal-plans/entities/meal-plan.entity')
const { MealCompletionLog } = require('../dist/meal-logs/entities/meal-completion-log.entity')
const { WeightEntry } = require('../dist/weight-entries/entities/weight-entry.entity')
const { dataSourceOptions } = require('../dist/database/data-source')
const today = '2026-11-23'
const owner = '11111111-1111-4111-8111-111111111111'
const otherOwner = '22222222-2222-4222-8222-222222222222'
const patientUser = '33333333-3333-4333-8333-333333333333'
const otherPatient = '44444444-4444-4444-8444-444444444444'

async function harness() {
  const orm = new DataSource({ ...dataSourceOptions, migrations: [] })
  await orm.buildMetadatas()
  const calls = []
  const plan = {
    id: 'plan-a',
    startDate: '2026-11-01',
    effectiveUntil: '2026-12-31',
    numberOfDays: 3,
    isRecurring: true,
    dailyEnergyKcal: 1750,
    days: [1, 2, 3].map((dayNumber) => ({
      dayNumber,
      meals: ['breakfast', 'lunch', 'snack', 'dinner'].map((name) => ({ id: `${dayNumber}-${name}` })),
    })),
  }
  let availablePlan = plan
  let mealLogs = ['completed', 'completed', 'skipped', 'substituted'].map((status, index) => ({
    id: `log-${index}`,
    status,
    mealPlanMeal: plan.days[1].meals[index],
  }))
  const source = {
    getRepository(entity) {
      const repository = orm.getRepository(entity)
      return {
        async count(options) {
          calls.push({ kind: 'count', entity, options })
          assert.equal(entity, PatientProfile)
          return options.where.nutritionist.id === owner ? 7 : 0
        },
        async findOne(options) {
          calls.push({ kind: 'findOne', entity, options })
          if (entity === PatientProfile)
            return [patientUser, otherPatient].includes(options.where.user.id)
              ? { id: options.where.user.id === patientUser ? 'patient-a' : 'patient-b' }
              : null
          assert.equal(entity, WeightEntry)
          assert.equal(options.where.recordedDate._type, 'lessThanOrEqual')
          assert.equal(options.select.id, true)
          return options.where.patientProfile.id === 'patient-a' ? { weightKg: 70, recordedDate: '2026-11-22' } : null
        },
        async find(options) {
          calls.push({ kind: 'find', entity, options })
          assert.equal(entity, MealCompletionLog)
          return mealLogs
        },
        createQueryBuilder(alias) {
          const query = repository.createQueryBuilder(alias)
          function instrument(builder) {
            const cloneOriginal = Object.getPrototypeOf(builder).clone.bind(builder)
            builder.clone = () => instrument(cloneOriginal())
            const record = (kind) => {
              const call = {
                kind,
                entity,
                sql: builder.getSql(),
                params: builder.getParameters(),
                selected: builder.expressionMap.selects.map((entry) => entry.selection),
                limit: builder.expressionMap.take,
              }
              calls.push(call)
              return call
            }
            builder.getOne = async () => {
              const call = record('getOne')
              return call.params.patientId === 'patient-a' ? availablePlan : null
            }
            builder.getCount = async () => {
              const call = record('getCount')
              return call.params.userId === owner ? 3 : 0
            }
            builder.getManyAndCount = async () => {
              const call = record('getManyAndCount')
              if (call.params.userId !== owner) return [[], 0]
              const isRecord = alias === 'record'
              const patient = { id: 'patient-a', user: { displayName: 'Synthetic Patient' } }
              const item = {
                id: `synthetic-${call.params.kind ?? alias}`,
                createdAt: new Date('2026-11-20T12:00:00Z'),
                dueDate: null,
                effectiveUntil: '2026-11-25',
                ...(isRecord ? { patient } : { patientProfile: patient }),
              }
              return [[item], 8]
            }
            return builder
          }
          return instrument(query)
        },
      }
    },
  }
  return {
    service: new DashboardService(source),
    source,
    calls,
    plan,
    noPlan() {
      availablePlan = null
    },
    logs(value) {
      mealLogs = value
    },
  }
}

test('nutritionist summary uses scoped SQL aggregates and limited minimal previews', async () => {
  const h = await harness(),
    result = await h.service.nutritionist(owner, today)
  assert.deepEqual(result.counts, { patients: 7, activePlans: 3, pendingPlans: 8, pendingProposals: 8 })
  assert.equal(result.attentionGroups.length, 6)
  assert.equal(result.previewLimit, 5)
  for (const call of h.calls.filter((entry) => entry.sql)) {
    assert.match(call.sql, /"patient"\."nutritionist_id"/)
    assert.equal(call.params.userId, owner)
    if (call.entity === MealPlan) assert.match(call.sql, /"plan"\."nutritionist_id"/)
    if (call.kind === 'getManyAndCount') {
      assert.equal(call.limit, 5)
      assert.ok(call.selected.every((entry) => !/note|evidence|summary|email|password|health/i.test(entry)))
    }
  }
  const active = h.calls.find((entry) => entry.kind === 'getCount')
  assert.match(active.sql, /"start_date" <=/)
  assert.match(active.sql, /"effective_until" >=/)
  const followUp = h.calls.find((entry) => entry.params?.kind === 'follow_up')
  assert.match(followUp.sql, /"due_date" </)
  assert.equal(followUp.params.date, today)
  const expiry = h.calls.find((entry) => entry.params?.end)
  assert.equal(expiry.params.end, '2026-11-26')
  assert.ok(!JSON.stringify(result).includes('nutritionist_id'))
})

test('another nutritionist gets an empty overview, not someone else’s previews', async () => {
  const h = await harness(),
    result = await h.service.nutritionist(otherOwner, today)
  assert.deepEqual(result.counts, { patients: 0, activePlans: 0, pendingPlans: 0, pendingProposals: 0 })
  assert.ok(result.attentionGroups.every((group) => group.total === 0 && group.items.length === 0))
})

test('latest-weight pagination selects the primary key required by TypeORM distinct lookup', async () => {
  const h = await harness()
  await h.service.patient(patientUser, today)
  const options = h.calls.find((call) => call.kind === 'findOne' && call.entity === WeightEntry).options
  const orm = new DataSource({ ...dataSourceOptions, migrations: [] })
  await orm.buildMetadatas()
  const statements = []
  const runner = {
    isReleased: false,
    isTransactionActive: false,
    query: async (sql) => {
      statements.push(sql)
      return { records: [], raw: [], affected: 0 }
    },
    release: async () => {},
  }
  await orm
    .getRepository(WeightEntry)
    .createQueryBuilder('WeightEntry', runner)
    .setFindOptions({ ...options, take: 1 })
    .getOne()
  assert.equal(statements.length, 1)
  assert.match(statements[0], /SELECT DISTINCT "distinctAlias"\."WeightEntry_id"/)
  assert.match(statements[0], /"WeightEntry"\."id" AS "WeightEntry_id"/)
  assert.match(statements[0], /LIMIT 1/)
  const result = await h.service.patient(patientUser, today)
  assert.deepEqual(Object.keys(result.latestWeight).sort(), ['recordedDate', 'weightKg'])
})

test('patient progress uses the recurring day and separates completed from recorded meals', async () => {
  const h = await harness(),
    result = await h.service.patient(patientUser, today)
  assert.deepEqual(result.mealProgress, { total: 4, completed: 2, recorded: 4 })
  assert.deepEqual(result.latestWeight, { weightKg: 70, recordedDate: '2026-11-22' })
  assert.equal(result.currentPlan.dailyEnergyKcal, 1750)
  const logs = h.calls.find((entry) => entry.kind === 'find')
  assert.equal(logs.options.where.actualDate, today)
  assert.deepEqual(logs.options.where.patientProfile, { id: 'patient-a' })
  assert.deepEqual(logs.options.where.mealPlan, { id: 'plan-a' })
  const query = h.calls.find((entry) => entry.kind === 'getOne')
  assert.equal(query.params.patientId, 'patient-a')
  assert.equal(query.params.status, 'active')
  assert.match(query.sql, /"effective_until" >=/)
})

test('wrong-template logs are ignored; partial meals are recorded but not completed', async () => {
  const h = await harness()
  h.logs([
    { id: 'one', status: 'partial', mealPlanMeal: { id: '2-breakfast' } },
    { id: 'other-day', status: 'completed', mealPlanMeal: { id: '1-lunch' } },
  ])
  assert.deepEqual((await h.service.patient(patientUser, today)).mealProgress, { total: 4, completed: 0, recorded: 1 })
})

test('single-use plans do not repeat; no plan or weights return explicit empty states', async () => {
  const h = await harness()
  h.plan.isRecurring = false
  assert.deepEqual((await h.service.patient(patientUser, today)).mealProgress, { total: 0, completed: 0, recorded: 0 })
  h.noPlan()
  assert.equal((await h.service.patient(patientUser, today)).currentPlan, null)
  const other = await h.service.patient(otherPatient, today)
  assert.equal(other.currentPlan, null)
  assert.equal(other.latestWeight, null)
  await assert.rejects(h.service.patient('missing-user', today), /Patient profile not found/)
})

test('dashboard query validates strict dates and rejects full timestamps', async () => {
  const { validate } = require('class-validator'),
    { plainToInstance } = require('class-transformer')
  for (const date of ['2026-02-30', '2026-13-01', 'today', '2026-11-23T00:00:00Z'])
    assert.ok((await validate(plainToInstance(DashboardDateQueryDto, { date }))).length > 0)
  assert.equal((await validate(plainToInstance(DashboardDateQueryDto, { date: today }))).length, 0)
})

test('real HTTP requests enforce JWTs, roles, dates and signed-in user scope', async () => {
  const { NestFactory, Reflector } = require('@nestjs/core')
  const { ValidationPipe } = require('@nestjs/common')
  const { ConfigService } = require('@nestjs/config')
  const { JwtService } = require('@nestjs/jwt')
  const { UsersService } = require('../dist/users/users.service')
  const { JwtStrategy } = require('../dist/auth/strategies/jwt.strategy')
  const { JwtAuthGuard } = require('../dist/auth/guards/jwt-auth.guard')
  const { RolesGuard } = require('../dist/auth/guards/roles.guard')
  const h = await harness()
  const secret = 'synthetic-local-dashboard-test-secret'
  const users = [
    { id: owner, role: 'nutritionist' },
    { id: otherOwner, role: 'nutritionist' },
    { id: patientUser, role: 'patient' },
    { id: otherPatient, role: 'patient' },
  ]
  const app = await NestFactory.create(
    {
      module: class DashboardTestModule {},
      controllers: [DashboardController],
      providers: [
        DashboardService,
        JwtStrategy,
        { provide: DataSource, useValue: h.source },
        {
          provide: ConfigService,
          useValue: new ConfigService({ JWT_ACCESS_SECRET: secret }, { skipProcessEnv: true }),
        },
        { provide: UsersService, useValue: { findById: async (id) => users.find((user) => user.id === id) } },
      ],
    },
    { logger: false },
  )
  app.setGlobalPrefix('api')
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  const reflector = app.get(Reflector)
  app.useGlobalGuards(new JwtAuthGuard(reflector), new RolesGuard(reflector))
  await app.listen(0, '127.0.0.1')
  const base = await app.getUrl(),
    jwt = new JwtService({ secret })
  const request = (path, id) =>
    fetch(`${base}/api/dashboard/${path}`, {
      headers: id ? { Authorization: `Bearer ${jwt.sign({ sub: id }, { expiresIn: '1m' })}` } : {},
    })
  try {
    assert.equal((await request('nutritionist')).status, 401)
    assert.equal((await request('patient', owner)).status, 403)
    assert.equal((await request('nutritionist', patientUser)).status, 403)
    assert.equal((await request('patient?date=2026-02-30', patientUser)).status, 400)
    assert.equal((await request(`patient?date=${today}&patientId=patient-b`, patientUser)).status, 400)
    const own = await request('nutritionist', owner)
    assert.equal(own.status, 200)
    assert.equal((await own.json()).counts.patients, 7)
    const foreign = await request(`nutritionist?nutritionistId=${owner}`, otherOwner)
    assert.equal(foreign.status, 200)
    assert.equal((await foreign.json()).counts.patients, 0)
    const patient = await request(`patient?date=${today}`, patientUser)
    assert.equal(patient.status, 200)
    assert.equal((await patient.json()).mealProgress.completed, 2)
    const other = await request(`patient?date=${today}`, otherPatient)
    assert.equal(other.status, 200)
    assert.equal((await other.json()).currentPlan, null)
  } finally {
    await app.close()
  }
})
