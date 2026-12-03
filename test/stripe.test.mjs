import test from 'node:test'
import assert from 'node:assert/strict'

import {
  hmacHex,
  parseSignatureHeader,
  planForPrice,
  stripeRequest,
  verifyWebhook,
} from '../lib/stripe.js'

test('signature header parsing', () => {
  const parsed = parseSignatureHeader('t=123,v1=abc,v1=def')
  assert.equal(parsed.t, 123)
  assert.deepEqual(parsed.v1, ['abc', 'def'])
  assert.deepEqual(parseSignatureHeader(''), { t: null, v1: [] })
})

test('a correct signature verifies', async () => {
  const payload = '{"id":"evt_1"}'
  const secret = 'whsec_test'
  const timestamp = 1700000000
  const signature = await hmacHex(secret, `${timestamp}.${payload}`)
  const result = await verifyWebhook({
    payload,
    header: `t=${timestamp},v1=${signature}`,
    secret,
    now: timestamp * 1000,
  })
  assert.equal(result.ok, true)
})

test('a bad signature fails', async () => {
  const result = await verifyWebhook({
    payload: '{"id":"evt_1"}',
    header: 't=1700000000,v1=deadbeef',
    secret: 'whsec_test',
    now: 1700000000 * 1000,
  })
  assert.equal(result.ok, false)
})

test('an old timestamp fails', async () => {
  const payload = '{}'
  const secret = 'whsec_test'
  const timestamp = 1700000000
  const signature = await hmacHex(secret, `${timestamp}.${payload}`)
  const result = await verifyWebhook({
    payload,
    header: `t=${timestamp},v1=${signature}`,
    secret,
    now: (timestamp + 3600) * 1000,
  })
  assert.equal(result.ok, false)
  assert.equal(result.reason, 'timestamp outside tolerance')
})

test('a missing signature fails', async () => {
  const result = await verifyWebhook({ payload: '{}', header: '', secret: 'whsec_test' })
  assert.equal(result.ok, false)
})

test('price ids map to plans', () => {
  const env = { STRIPE_PRICE_STARTER: 'price_a', STRIPE_PRICE_TEAM: 'price_b' }
  assert.deepEqual(planForPrice(env, 'price_a'), { plan: 'starter', limit: 50000 })
  assert.deepEqual(planForPrice(env, 'price_b'), { plan: 'team', limit: 500000 })
  assert.equal(planForPrice(env, 'price_unknown'), null)
  assert.equal(planForPrice(env, ''), null)
})

test('stripeRequest sends the bearer key and parses JSON', async () => {
  let seen
  const fetchImpl = async (url, init) => {
    seen = { url, init }
    return new Response(JSON.stringify({ id: 'cs_1', status: 'complete' }), { status: 200 })
  }
  const data = await stripeRequest({
    secret: 'sk_test_x',
    path: '/checkout/sessions/cs_1',
    fetchImpl,
  })
  assert.equal(data.status, 'complete')
  assert.equal(seen.url, 'https://api.stripe.com/v1/checkout/sessions/cs_1')
  assert.equal(seen.init.headers.authorization, 'Bearer sk_test_x')
})

test('stripeRequest throws on API errors', async () => {
  const fetchImpl = async () =>
    new Response(JSON.stringify({ error: { message: 'bad key' } }), { status: 401 })
  await assert.rejects(
    () => stripeRequest({ secret: 'sk_test_x', path: '/balance', fetchImpl }),
    /bad key/,
  )
})
