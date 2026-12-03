import test from 'node:test'
import assert from 'node:assert/strict'

import {
  PLANS,
  generateKey,
  hashKey,
  monthStamp,
  nextMonthStart,
  parseBearer,
  secondsUntilReset,
} from '../lib/keys.js'

test('generated keys use the live prefix and are unique', () => {
  const a = generateKey()
  const b = generateKey()
  assert.match(a, /^tg_live_/)
  assert.ok(a.length > 20)
  assert.notEqual(a, b)
})

test('hashing is deterministic and hex', async () => {
  const hash = await hashKey('tg_live_abc')
  assert.match(hash, /^[0-9a-f]{64}$/)
  assert.equal(hash, await hashKey('tg_live_abc'))
  assert.notEqual(hash, await hashKey('tg_live_abd'))
})

test('parseBearer reads the header', () => {
  assert.equal(parseBearer('Bearer tg_live_x'), 'tg_live_x')
  assert.equal(parseBearer('bearer tg_live_x'), 'tg_live_x')
  assert.equal(parseBearer(''), null)
  assert.equal(parseBearer('Basic abc'), null)
  assert.equal(parseBearer(undefined), null)
})

test('monthStamp is UTC year-month', () => {
  assert.equal(monthStamp(new Date('2026-11-17T22:00:00Z')), '2026-11')
  assert.equal(monthStamp(new Date('2026-12-01T00:00:00Z')), '2026-12')
})

test('quota reset helpers look at the next month', () => {
  const date = new Date('2026-11-17T12:00:00Z')
  assert.equal(nextMonthStart(date), Date.UTC(2026, 11, 1))
  assert.ok(secondsUntilReset(date) > 0)
})

test('plans are ordered free < starter < team', () => {
  assert.ok(PLANS.free.limit < PLANS.starter.limit)
  assert.ok(PLANS.starter.limit < PLANS.team.limit)
})
