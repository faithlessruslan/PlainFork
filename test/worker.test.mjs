import test from 'node:test'
import assert from 'node:assert/strict'

import worker from '../server/worker.mjs'
import { hashKey } from '../lib/keys.js'

const BASE = 'https://api.test'
const TEST_KEY = 'tg_live_test_key_for_tests'
let store

function makeStore() {
  const keys = new Map()
  const usage = new Map()
  return {
    async findKey(hash) { return keys.get(hash) ?? null },
    async getUsage(keyId, month) { return usage.get(`${keyId}:${month}`) ?? 0 },
    async recordUse(keyId, month) {
      const name = `${keyId}:${month}`
      usage.set(name, (usage.get(name) ?? 0) + 1)
    },
    seed(hash, key) { keys.set(hash, key) },
  }
}

async function seededStore({ limit = 1000, revokedAt = null } = {}) {
  const instance = makeStore()
  instance.seed(await hashKey(TEST_KEY), {
    id: 'key-1',
    plan: 'free',
    monthly_limit: limit,
    revoked_at: revokedAt,
  })
  return instance
}

function get(path, env = {}) {
  return worker.fetch(new Request(`${BASE}${path}`), env)
}

function post(path, body, { env = {}, key = TEST_KEY } = {}) {
  const headers = { 'content-type': 'application/json' }
  if (key !== null) headers.authorization = `Bearer ${key}`
  return worker.fetch(new Request(`${BASE}${path}`, {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }), env)
}

test('GET /health returns ok without a key', async () => {
  const res = await get('/health')
  assert.equal(res.status, 200)
  assert.equal(await res.text(), 'ok')
  assert.ok(res.headers.get('x-request-id'))
})

test('GET / and /v1/tics stay public', async () => {
  const root = await get('/')
  assert.equal(root.status, 200)
  assert.equal((await root.json()).service, 'essay-guard')

  const tics = await get('/v1/tics')
  assert.equal(tics.status, 200)
  const body = await tics.json()
  assert.equal(body.length, 15)
  assert.ok(body.some((tic) => tic.id === 'comma-chained-sequence'))
})

test('check without a key returns 401 missing_key', async () => {
  store = await seededStore()
  const res = await post('/v1/check', { text: 'The system usually caches a copy.' }, { env: { STORE: store }, key: null })
  assert.equal(res.status, 401)
  assert.equal((await res.json()).error.code, 'missing_key')
  assert.match(res.headers.get('www-authenticate'), /Bearer/)
})

test('check with a bad key returns 401 invalid_key', async () => {
  store = await seededStore()
  const res = await post('/v1/check', { text: 'The system usually caches a copy.' }, { env: { STORE: store }, key: 'tg_live_wrong' })
  assert.equal(res.status, 401)
  assert.equal((await res.json()).error.code, 'invalid_key')
})

test('a revoked key is refused', async () => {
  store = await seededStore({ revokedAt: '2026-01-01T00:00:00Z' })
  const res = await post('/v1/check', { text: 'The system usually caches a copy.' }, { env: { STORE: store } })
  assert.equal(res.status, 401)
})

test('check with a valid key flags and reports quota headers', async () => {
  store = await seededStore()
  const res = await post('/v1/check', { text: 'The system usually caches a copy for the next request.' }, { env: { STORE: store } })
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.flag, true)
  assert.ok(body.names.includes('Redundant descriptor'))
  assert.equal(res.headers.get('x-quota-limit'), '1000')
  assert.equal(res.headers.get('x-quota-remaining'), '999')
})

test('a used-up quota returns 429 with Retry-After', async () => {
  store = await seededStore({ limit: 2 })
  const month = new Date().toISOString().slice(0, 7)
  await store.recordUse('key-1', month)
  await store.recordUse('key-1', month)
  const res = await post('/v1/check', { text: 'The system usually caches a copy.' }, { env: { STORE: store } })
  assert.equal(res.status, 429)
  const body = await res.json()
  assert.equal(body.error.code, 'quota_exceeded')
  assert.ok(Number(res.headers.get('retry-after')) > 0)
})

test('an invalid body is rejected but not counted', async () => {
  store = await seededStore()
  const res = await post('/v1/check', {}, { env: { STORE: store } })
  assert.equal(res.status, 400)
  assert.equal(await store.getUsage('key-1', new Date().toISOString().slice(0, 7)), 0)
})

test('check rejects the wrong content type', async () => {
  store = await seededStore()
  const res = await worker.fetch(new Request(`${BASE}/v1/check`, {
    method: 'POST',
    headers: { 'content-type': 'text/plain', authorization: `Bearer ${TEST_KEY}` },
    body: 'The system usually caches a copy.',
  }), { STORE: store })
  assert.equal(res.status, 415)
})

test('check rejects text over 20k characters', async () => {
  store = await seededStore()
  const res = await post('/v1/check', { text: 'a'.repeat(20001) }, { env: { STORE: store } })
  assert.equal(res.status, 413)
  assert.equal((await res.json()).error.code, 'text_too_large')
})

test('unknown route returns 404 JSON', async () => {
  const res = await get('/nope')
  assert.equal(res.status, 404)
  assert.equal((await res.json()).error.code, 'not_found')
})

test('wrong method returns 405 with Allow', async () => {
  const res = await get('/v1/check')
  assert.equal(res.status, 405)
  assert.equal(res.headers.get('allow'), 'POST')
})

test('MCP requires a key', async () => {
  store = await seededStore()
  const res = await post('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }, { env: { STORE: store }, key: null })
  assert.equal(res.status, 401)
})

test('MCP answers initialize with a key', async () => {
  store = await seededStore()
  const res = await post('/mcp', {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } },
  }, { env: { STORE: store } })
  assert.equal(res.status, 200)
  assert.equal((await res.json()).result.serverInfo.name, 'essay-guard')
})

test('MCP runs check_prose with a key', async () => {
  store = await seededStore()
  const res = await post('/mcp', {
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: {
      name: 'check_prose',
      arguments: { text: 'The system usually caches a copy for the next request.' },
    },
  }, { env: { STORE: store } })
  assert.equal(res.status, 200)
  const body = await res.json()
  const verdict = JSON.parse(body.result.content[0].text)
  assert.equal(verdict.flag, true)
})

test('MCP notifications return 202 with a key', async () => {
  store = await seededStore()
  const res = await post('/mcp', { jsonrpc: '2.0', method: 'notifications/initialized' }, { env: { STORE: store } })
  assert.equal(res.status, 202)
})

test('MCP rejects broken JSON', async () => {
  store = await seededStore()
  const res = await post('/mcp', '{oops', { env: { STORE: store } })
  assert.equal(res.status, 400)
})
