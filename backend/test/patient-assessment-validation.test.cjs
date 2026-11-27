require('reflect-metadata')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { plainToInstance } = require('class-transformer')
const { validateSync } = require('class-validator')
const { PatientAssessmentDto } = require('../dist/patients/dto/patient-assessment.dto')
const { ACTIVITY_LEVELS } = require('../dist/patients/activity-levels')

const errorsFor = (input) => validateSync(plainToInstance(PatientAssessmentDto, input)).map((error) => error.property)

test('every standard activity level is accepted', () => {
  for (const activityLevel of ACTIVITY_LEVELS) assert.deepEqual(errorsFor({ activityLevel }), [])
})

test('free-text or differently cased activity levels are rejected', () => {
  for (const activityLevel of ['walks sometimes', 'lightly active', 'Light', ''])
    assert.deepEqual(errorsFor({ activityLevel }), ['activityLevel'])
})

test('activity level stays optional and can be cleared', () => {
  assert.deepEqual(errorsFor({}), [])
  assert.deepEqual(errorsFor({ activityLevel: null }), [])
})
