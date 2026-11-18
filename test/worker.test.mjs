import test from 'node:test'
import assert from 'node:assert/strict'

import worker from '../server/worker.mjs'

const BASE = 'https://api.test'

function get(path) {
  return worker.fetch(new Request(`${BASE}${path}`))
}

function post(path, body, headers = {}) {
  return worker.fetch(new Request(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }))
}

test('GET /health returns ok', async () => {
  const res = await get('/health')
  assert.equal(res.status, 200)
  assert.equal(await res.text(), 'ok')
  assert.ok(res.headers.get('x-request-id'))
})

test('GET / returns service info', async () => {
  const res = await get('/')
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.service, 'essay-guard')
  assert.equal(body.status, 'up')
})

test('GET /v1/tics returns fifteen tics', async () => {
  const res = await get('/v1/tics')
  assert.equal(res.status, 200)
  const tics = await res.json()
  assert.equal(tics.length, 15)
  assert.ok(tics.some((tic) => tic.id === 'comma-chained-sequence'))
})

test('POST /v1/check flags a filler adverb', async () => {
  const res = await post('/v1/check', { text: 'The system usually caches a copy for the next request.' })
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.flag, true)
  assert.ok(body.names.includes('Redundant descriptor'))
  assert.match(body.message, /Return only the rewritten answer/)
})

test('POST /v1/check leaves clean prose alone', async () => {
  const res = await post('/v1/check', {
    text: 'A cache stores a copy of a value close to the request. The copy is removed when it expires.',
  })
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.flag, false)
  assert.equal(body.guide, 'skipped')
})

test('POST /v1/check rejects a missing text field', async () => {
  const res = await post('/v1/check', {})
  assert.equal(res.status, 400)
  assert.equal((await res.json()).error.code, 'invalid_text')
})

test('POST /v1/check rejects broken JSON', async () => {
  const res = await post('/v1/check', '{not json')
  assert.equal(res.status, 400)
  assert.equal((await res.json()).error.code, 'invalid_json')
})

test('POST /v1/check rejects the wrong content type', async () => {
  const res = await worker.fetch(new Request(`${BASE}/v1/check`, {
    method: 'POST',
    headers: { 'content-type': 'text/plain' },
    body: 'The system usually caches a copy.',
  }))
  assert.equal(res.status, 415)
  assert.equal((await res.json()).error.code, 'unsupported_media_type')
})

test('POST /v1/check rejects text over 20k characters', async () => {
  const res = await post('/v1/check', { text: 'a'.repeat(20001) })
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

test('POST /mcp answers initialize', async () => {
  const res = await post('/mcp', {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } },
  })
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.result.serverInfo.name, 'essay-guard')
})

test('POST /mcp runs check_prose', async () => {
  const res = await post('/mcp', {
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: {
      name: 'check_prose',
      arguments: { text: 'The system usually caches a copy for the next request.' },
    },
  })
  assert.equal(res.status, 200)
  const body = await res.json()
  const verdict = JSON.parse(body.result.content[0].text)
  assert.equal(verdict.flag, true)
  assert.ok(verdict.names.includes('Redundant descriptor'))
})

test('POST /mcp acknowledges notifications with 202', async () => {
  const res = await post('/mcp', { jsonrpc: '2.0', method: 'notifications/initialized' })
  assert.equal(res.status, 202)
})

test('POST /mcp rejects broken JSON with 400', async () => {
  const res = await post('/mcp', '{oops')
  assert.equal(res.status, 400)
})
