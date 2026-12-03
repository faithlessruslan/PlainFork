import test from 'node:test'
import assert from 'node:assert/strict'

import worker from '../server/worker.mjs'
import { hashKey } from '../lib/keys.js'
import { hashToken, resetAttempts } from '../lib/auth.js'

const BASE = 'https://api.test'
const TEST_KEY = 'tg_live_test_key_for_tests'
let store

function makeStore() {
  const keys = new Map()
  const usage = new Map()
  const bySession = new Map()
  const bySubscription = new Map()
  const events = new Map()
  const clients = new Map()
  const codes = new Map()
  const tokens = new Map()
  const users = new Map()
  const sessions = new Map()
  const loginTokens = new Map()
  const audits = []
  return {
    async findKey(hash) {
      return keys.get(hash) ?? null
    },
    async getUsage(keyId, month) {
      return usage.get(`${keyId}:${month}`) ?? 0
    },
    async recordUse(keyId, month) {
      const name = `${keyId}:${month}`
      usage.set(name, (usage.get(name) ?? 0) + 1)
    },
    seed(hash, key) {
      keys.set(hash, key)
    },
    async createKey(row) {
      const stored = {
        ...row,
        user_id: row.userId ?? null,
        monthly_limit: row.monthlyLimit,
        revoked_at: row.revokedAt ?? null,
      }
      keys.set(row.id, stored)
      if (row.checkoutSessionId) bySession.set(row.checkoutSessionId, stored)
      if (row.stripeSubscriptionId) bySubscription.set(row.stripeSubscriptionId, stored)
    },
    async findKeyByEmail(email) {
      const wanted = String(email ?? '').toLowerCase()
      const matches = [...keys.values()].filter(
        (row) => String(row.email ?? '').toLowerCase() === wanted,
      )
      return matches.length === 0 ? null : matches[matches.length - 1]
    },
    async findKeyBySession(sessionId) {
      return bySession.get(sessionId) ?? null
    },
    async findKeyBySubscription(subscriptionId) {
      return bySubscription.get(subscriptionId) ?? null
    },
    async updatePlan(keyId, plan, monthlyLimit) {
      const row = [...keys.values()].find((entry) => entry.id === keyId)
      if (row !== undefined) {
        row.plan = plan
        row.monthlyLimit = monthlyLimit
      }
    },
    async findKeyById(keyId) {
      return [...keys.values()].find((row) => row.id === keyId) ?? null
    },
    async createClient(row) {
      clients.set(row.clientId, row)
    },
    async findClient(clientId) {
      return clients.get(clientId) ?? null
    },
    async createCode(row) {
      codes.set(row.codeHash, {
        code_hash: row.codeHash,
        client_id: row.clientId,
        key_id: row.keyId,
        redirect_uri: row.redirectUri,
        code_challenge: row.codeChallenge,
        expires_at: row.expiresAt,
        used_at: null,
      })
    },
    async findCode(codeHash) {
      return codes.get(codeHash) ?? null
    },
    async markCodeUsed(codeHash, usedAt) {
      const row = codes.get(codeHash)
      if (row !== undefined) row.used_at = usedAt
    },
    async createToken(row) {
      tokens.set(row.tokenHash, {
        token_hash: row.tokenHash,
        refresh_hash: row.refreshHash,
        key_id: row.keyId,
        client_id: row.clientId,
        created_at: row.createdAt,
        expires_at: row.expiresAt,
      })
    },
    async findToken(tokenHash) {
      return tokens.get(tokenHash) ?? null
    },
    async findTokenByRefresh(refreshHash) {
      return [...tokens.values()].find((row) => row.refresh_hash === refreshHash) ?? null
    },
    async deleteToken(tokenHash) {
      tokens.delete(tokenHash)
    },
    async hasEvent(eventId) {
      return events.has(eventId)
    },
    async recordEvent(eventId, type, createdAt) {
      events.set(eventId, { type, createdAt })
    },
    async findUserByEmail(email) {
      const wanted = String(email ?? '').toLowerCase()
      return [...users.values()].find((row) => row.email === wanted) ?? null
    },
    async findUserById(id) {
      return users.get(id) ?? null
    },
    async createUser(row) {
      if ([...users.values()].some((entry) => entry.email === row.email))
        throw new Error('duplicate')
      users.set(row.id, {
        id: row.id,
        email: row.email,
        name: row.name ?? null,
        created_at: row.createdAt,
      })
    },
    async createLoginToken(row) {
      loginTokens.set(row.tokenHash, {
        token_hash: row.tokenHash,
        email: row.email,
        created_at: row.createdAt,
        expires_at: row.expiresAt,
        used_at: null,
      })
    },
    async findLoginToken(hash) {
      return loginTokens.get(hash) ?? null
    },
    async markLoginTokenUsed(hash, usedAt) {
      const row = loginTokens.get(hash)
      if (row === undefined || row.used_at != null) return 0
      row.used_at = usedAt
      return 1
    },
    async createSession(row) {
      sessions.set(row.tokenHash, {
        token_hash: row.tokenHash,
        user_id: row.userId,
        expires_at: row.expiresAt,
      })
    },
    async findSession(hash) {
      const row = sessions.get(hash)
      if (row === undefined) return null
      const user = users.get(row.user_id)
      return { ...row, email: user?.email ?? '', name: user?.name ?? null }
    },
    async deleteSession(hash) {
      sessions.delete(hash)
    },
    async deleteUserSessions(userId) {
      for (const [hash, row] of [...sessions]) {
        if (row.user_id === userId) sessions.delete(hash)
      }
    },
    async listKeysByUser(userId) {
      return [...keys.values()].filter((row) => row.user_id === userId)
    },
    async revokeKey(keyId, userId) {
      const row = [...keys.values()].find((entry) => entry.id === keyId && entry.user_id === userId)
      if (row !== undefined) row.revoked_at = new Date().toISOString()
    },
    async touchKey(keyId) {
      const row = [...keys.values()].find((entry) => entry.id === keyId)
      if (row !== undefined) row.last_used_at = new Date().toISOString()
    },
    async recordAudit(row) {
      audits.push(row)
    },
    keys,
    events,
    users,
    sessions,
    loginTokens,
    audits,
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
  return worker.fetch(
    new Request(`${BASE}${path}`, {
      method: 'POST',
      headers,
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    env,
  )
}

test('GET /health returns ok without a key', async () => {
  const res = await get('/health')
  assert.equal(res.status, 200)
  assert.equal(await res.text(), 'ok')
  assert.ok(res.headers.get('x-request-id'))
})

test('the OpenAI domain challenge answers when configured', async () => {
  const configured = await get('/.well-known/openai-apps-challenge', {
    OPENAI_APPS_CHALLENGE: 'challenge-token',
  })
  assert.equal(configured.status, 200)
  assert.equal(await configured.text(), 'challenge-token')

  const missing = await get('/.well-known/openai-apps-challenge')
  assert.equal(missing.status, 404)
})

test('MCP tools are read-only and check_prose takes text only', async () => {
  store = await seededStore()
  const res = await post(
    '/mcp',
    { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
    { env: { STORE: store } },
  )
  assert.equal(res.status, 200)
  const tools = (await res.json()).result.tools
  assert.equal(tools.length, 4)
  for (const tool of tools) {
    assert.equal(tool.annotations.readOnlyHint, true, tool.name)
    assert.equal(tool.annotations.destructiveHint, false, tool.name)
    assert.equal(tool.annotations.openWorldHint, false, tool.name)
  }
  const check = tools.find((tool) => tool.name === 'check_prose')
  assert.deepEqual(Object.keys(check.inputSchema.properties), ['text'])
})

test('GET / serves the landing page and /api serves JSON', async () => {
  const root = await get('/', {
    STRIPE_LINK_STARTER: 'https://buy.stripe.com/test_starter',
    CHECKOUT_LIVE: 'true',
  })
  assert.equal(root.status, 200)
  const html = await root.text()
  assert.match(html, /PlainFork/)
  assert.match(html, /\$19/)
  assert.match(html, /<\/html>/)

  const api = await get('/api')
  assert.equal(api.status, 200)
  assert.equal((await api.json()).service, 'plainfork')

  for (const path of ['/docs', '/privacy', '/terms', '/support']) {
    const page = await get(path)
    assert.equal(page.status, 200, path)
    const text = await page.text()
    assert.match(text, /<\/html>/, path)
    assert.match(text, /PlainFork/, path)
    assert.doesNotMatch(text, /Essay Guard/, path)
  }

  const tics = await get('/v1/tics')
  assert.equal(tics.status, 200)
  const body = await tics.json()
  assert.equal(body.length, 16)
  assert.ok(body.some((tic) => tic.id === 'comma-chained-sequence'))
})

test('check without a key returns 401 missing_key', async () => {
  store = await seededStore()
  const res = await post(
    '/v1/check',
    { text: 'The system usually caches a copy.' },
    { env: { STORE: store }, key: null },
  )
  assert.equal(res.status, 401)
  assert.equal((await res.json()).error.code, 'missing_key')
  assert.match(res.headers.get('www-authenticate'), /Bearer/)
  assert.match(res.headers.get('www-authenticate'), /resource_metadata="https:\/\/api\.test\//)
})

test('check with a bad key returns 401 invalid_key', async () => {
  store = await seededStore()
  const res = await post(
    '/v1/check',
    { text: 'The system usually caches a copy.' },
    { env: { STORE: store }, key: 'tg_live_wrong' },
  )
  assert.equal(res.status, 401)
  assert.equal((await res.json()).error.code, 'invalid_key')
})

test('a revoked key is refused', async () => {
  store = await seededStore({ revokedAt: '2026-01-01T00:00:00Z' })
  const res = await post(
    '/v1/check',
    { text: 'The system usually caches a copy.' },
    { env: { STORE: store } },
  )
  assert.equal(res.status, 401)
})

test('check with a valid key flags and reports quota headers', async () => {
  store = await seededStore()
  const res = await post(
    '/v1/check',
    { text: 'The system usually caches a copy for the next request.' },
    { env: { STORE: store } },
  )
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
  const res = await post(
    '/v1/check',
    { text: 'The system usually caches a copy.' },
    { env: { STORE: store } },
  )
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
  const res = await worker.fetch(
    new Request(`${BASE}/v1/check`, {
      method: 'POST',
      headers: { 'content-type': 'text/plain', authorization: `Bearer ${TEST_KEY}` },
      body: 'The system usually caches a copy.',
    }),
    { STORE: store },
  )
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
  const res = await post(
    '/mcp',
    { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
    { env: { STORE: store }, key: null },
  )
  assert.equal(res.status, 401)
})

test('MCP answers initialize with a key', async () => {
  store = await seededStore()
  const res = await post(
    '/mcp',
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'test', version: '1' },
      },
    },
    { env: { STORE: store } },
  )
  assert.equal(res.status, 200)
  assert.equal((await res.json()).result.serverInfo.name, 'plainfork')
})

test('MCP runs check_prose with a key', async () => {
  store = await seededStore()
  const res = await post(
    '/mcp',
    {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: 'check_prose',
        arguments: { text: 'The system usually caches a copy for the next request.' },
      },
    },
    { env: { STORE: store } },
  )
  assert.equal(res.status, 200)
  const body = await res.json()
  const verdict = JSON.parse(body.result.content[0].text)
  assert.equal(verdict.flag, true)
})

test('MCP notifications return 202 with a key', async () => {
  store = await seededStore()
  const res = await post(
    '/mcp',
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { env: { STORE: store } },
  )
  assert.equal(res.status, 202)
})

test('MCP rejects broken JSON', async () => {
  store = await seededStore()
  const res = await post('/mcp', '{oops', { env: { STORE: store } })
  assert.equal(res.status, 400)
})

test('GET /pricing renders the two plans with checkout links', async () => {
  const res = await get('/pricing', {
    STORE: await seededStore(),
    CHECKOUT_LIVE: 'true',
    STRIPE_LINK_STARTER: 'https://buy.stripe.com/test_starter',
    STRIPE_LINK_TEAM: 'https://buy.stripe.com/test_team',
  })
  assert.equal(res.status, 200)
  const html = await res.text()
  assert.match(html, /\$19/)
  assert.match(html, /\$99/)
  assert.match(html, /buy\.stripe\.com\/test_starter/)
})

test('GET /welcome mints one key from a paid session', async () => {
  const instance = await seededStore()
  const session = {
    id: 'cs_test_1',
    status: 'complete',
    customer: 'cus_1',
    subscription: 'sub_1',
    customer_details: { email: 'buyer@example.com' },
    line_items: { data: [{ price: { id: 'price_starter_test' } }] },
  }
  const env = {
    STORE: instance,
    STRIPE_SECRET_KEY: 'sk_test_fake',
    STRIPE_PRICE_STARTER: 'price_starter_test',
    STRIPE_FETCH: async () => new Response(JSON.stringify(session), { status: 200 }),
  }
  const first = await get('/welcome?session_id=cs_test_1', env)
  assert.equal(first.status, 200)
  const html = await first.text()
  assert.match(html, /tg_live_/)
  assert.match(html, /starter/)
  const created = [...instance.keys.values()].find((row) => row.email === 'buyer@example.com')
  assert.equal(created.plan, 'starter')
  assert.equal(created.monthlyLimit, 50000)

  const second = await get('/welcome?session_id=cs_test_1', env)
  assert.equal(second.status, 409)
  assert.match(await second.text(), /already claimed/)
})

test('GET /welcome without a session id is 400', async () => {
  const res = await get('/welcome', { STORE: await seededStore() })
  assert.equal(res.status, 400)
})

test('webhook rejects a bad signature', async () => {
  const res = await worker.fetch(
    new Request(`${BASE}/stripe/webhook`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'stripe-signature': 't=1,v1=deadbeef' },
      body: JSON.stringify({ id: 'evt_1', type: 'ping' }),
    }),
    { STORE: await seededStore(), STRIPE_WEBHOOK_SECRET: 'whsec_test_secret' },
  )
  assert.equal(res.status, 400)
  assert.equal((await res.json()).error.code, 'invalid_signature')
})

test('webhook applies a subscription cancellation', async () => {
  const { hmacHex } = await import('../lib/stripe.js')
  const instance = await seededStore()
  await instance.createKey({
    id: 'key-sub',
    keyHash: 'hash',
    email: 'buyer@example.com',
    plan: 'starter',
    monthlyLimit: 50000,
    createdAt: new Date().toISOString(),
    stripeCustomerId: 'cus_1',
    stripeSubscriptionId: 'sub_1',
    checkoutSessionId: 'cs_1',
  })
  const payload = JSON.stringify({
    id: 'evt_cancel_1',
    type: 'customer.subscription.deleted',
    data: {
      object: {
        id: 'sub_1',
        status: 'canceled',
        items: { data: [{ price: { id: 'price_starter_test' } }] },
      },
    },
  })
  const secret = 'whsec_test_secret'
  const timestamp = Math.floor(Date.now() / 1000)
  const signature = await hmacHex(secret, `${timestamp}.${payload}`)
  const res = await worker.fetch(
    new Request(`${BASE}/stripe/webhook`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'stripe-signature': `t=${timestamp},v1=${signature}`,
      },
      body: payload,
    }),
    { STORE: instance, STRIPE_WEBHOOK_SECRET: secret, STRIPE_PRICE_STARTER: 'price_starter_test' },
  )
  assert.equal(res.status, 200)
  assert.equal((await res.json()).received, true)
  const row = [...instance.keys.values()].find((entry) => entry.id === 'key-sub')
  assert.equal(row.plan, 'free')
  assert.equal(row.monthlyLimit, 1000)
})

test('welcome emails the key when Resend is configured', async () => {
  const instance = await seededStore()
  const session = {
    id: 'cs_test_email_1',
    status: 'complete',
    customer: 'cus_3',
    subscription: 'sub_3',
    customer_details: { email: 'buyer2@example.com' },
    line_items: { data: [{ price: { id: 'price_starter_test' } }] },
  }
  let emailed
  const env = {
    STORE: instance,
    STRIPE_SECRET_KEY: 'sk_test_fake',
    STRIPE_PRICE_STARTER: 'price_starter_test',
    STRIPE_FETCH: async () => new Response(JSON.stringify(session), { status: 200 }),
    RESEND_API_KEY: 're_test',
    EMAIL_FROM: 'PlainFork <boarding@plainfork.com>',
    RESEND_FETCH: async (url, init) => {
      emailed = JSON.parse(init.body)
      return new Response(JSON.stringify({ id: 'email_2' }), { status: 200 })
    },
  }
  const res = await get('/welcome?session_id=cs_test_email_1', env)
  assert.equal(res.status, 200)
  const html = await res.text()
  assert.match(html, /sent/)
  assert.deepEqual(emailed.to, ['buyer2@example.com'])
  assert.match(emailed.text, /tg_live_/)
})

test('webhook checkout completion mints and emails a key once', async () => {
  const { hmacHex } = await import('../lib/stripe.js')
  const instance = await seededStore()
  const secret = 'whsec_test_secret'
  let emails = 0
  const env = {
    STORE: instance,
    STRIPE_WEBHOOK_SECRET: secret,
    RESEND_API_KEY: 're_test',
    EMAIL_FROM: 'PlainFork <boarding@plainfork.com>',
    RESEND_FETCH: async () => {
      emails += 1
      return new Response(JSON.stringify({ id: 'email_3' }), { status: 200 })
    },
  }
  const payload = JSON.stringify({
    id: 'evt_checkout_email_1',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_test_fallback_1',
        amount_total: 1900,
        customer: 'cus_4',
        subscription: 'sub_4',
        customer_details: { email: 'buyer3@example.com' },
      },
    },
  })
  const timestamp = Math.floor(Date.now() / 1000)
  const signature = await hmacHex(secret, `${timestamp}.${payload}`)
  const send = () =>
    worker.fetch(
      new Request(`${BASE}/stripe/webhook`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'stripe-signature': `t=${timestamp},v1=${signature}`,
        },
        body: payload,
      }),
      env,
    )

  const first = await send()
  assert.equal(first.status, 200)
  const created = [...instance.keys.values()].find(
    (row) => row.checkoutSessionId === 'cs_test_fallback_1',
  )
  assert.equal(created.plan, 'starter')
  assert.equal(emails, 1)

  const second = await send()
  assert.equal(second.status, 200)
  assert.equal((await second.json()).duplicate, true)
  assert.equal(emails, 1)
})

test('GET /status reports all components operational', async () => {
  const env = {
    DB: { prepare: () => ({ first: async () => ({ ok: 1 }) }) },
    RESEND_API_KEY: 're_test',
    STRIPE_SECRET_KEY: 'sk_test',
  }
  const res = await get('/status', env)
  assert.equal(res.status, 200)
  const html = await res.text()
  assert.match(html, /operational/)
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff')
})

test('GET /status.json returns degraded without a database or keys', async () => {
  const res = await get('/status.json', {})
  assert.equal(res.status, 503)
  const body = await res.json()
  assert.equal(body.status, 'degraded')
  assert.equal(body.components.Database, 'degraded')
  assert.ok(body.checked_at)
})

test('GET /status.json returns operational with everything wired', async () => {
  const env = {
    DB: { prepare: () => ({ first: async () => ({ ok: 1 }) }) },
    RESEND_API_KEY: 're_test',
    STRIPE_SECRET_KEY: 'sk_test',
  }
  const res = await get('/status.json', env)
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.status, 'operational')
  assert.equal(body.components.Email, 'operational')
})

test('www redirects to the apex domain', async () => {
  const res = await worker.fetch(new Request('https://www.plainfork.com/docs?x=1'))
  assert.equal(res.status, 301)
  assert.equal(res.headers.get('location'), 'https://plainfork.com/docs?x=1')
})

test('GET /billing shows how to change a plan', async () => {
  const res = await get('/billing')
  assert.equal(res.status, 200)
  const html = await res.text()
  assert.match(html, /hello@plainfork\.com/)
  assert.match(html, /Stripe receipt email/)
})

test('the landing page links to billing and status', async () => {
  const res = await get('/', {})
  const html = await res.text()
  assert.match(html, /href="\/billing"/)
  assert.match(html, /href="\/status"/)
})

test('GET /demo serves the demo page', async () => {
  const res = await get('/demo')
  assert.equal(res.status, 200)
  const html = await res.text()
  assert.match(html, /<textarea/)
  assert.match(html, /demo\/check/)
})

test('POST /demo/check works without a key', async () => {
  const res = await post(
    '/demo/check',
    { text: 'The system usually caches a copy for the next request.' },
    { key: null },
  )
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.flag, true)
  assert.ok(body.names.includes('Redundant descriptor'))
})

test('POST /demo/check caps text at 2000 characters', async () => {
  const res = await post('/demo/check', { text: 'a'.repeat(2001) }, { key: null })
  assert.equal(res.status, 413)
  assert.equal((await res.json()).error.code, 'text_too_large')
})

test('pricing hides checkout until live mode is on', async () => {
  const res = await get('/', {
    STRIPE_LINK_STARTER: 'https://buy.stripe.com/test_starter',
    CHECKOUT_LIVE: 'false',
  })
  const html = await res.text()
  assert.match(html, /Coming soon/)
  assert.equal(html.includes('buy.stripe.com'), false)
})

async function signupEnv() {
  const instance = await seededStore()
  resetAttempts()
  const sent = []
  return {
    instance,
    sent,
    env: {
      STORE: instance,
      RESEND_API_KEY: 're_test',
      EMAIL_FROM: 'PlainFork <boarding@plainfork.com>',
      RESEND_FETCH: async (url, init) => {
        sent.push(JSON.parse(init.body))
        return new Response(JSON.stringify({ id: 'email_signup' }), { status: 200 })
      },
    },
  }
}

test('GET /signup serves the free key form', async () => {
  const res = await get('/signup')
  assert.equal(res.status, 200)
  const html = await res.text()
  assert.match(html, /type="email"/)
  assert.match(html, /16 patterns/)
})

test('POST /signup emails a magic link and stores only its hash', async () => {
  const { instance, sent, env } = await signupEnv()
  const res = await post('/signup', { email: 'New.User@Example.com' }, { env, key: null })
  assert.equal(res.status, 200)
  assert.equal((await res.json()).emailed, 'sent')
  assert.equal(sent.length, 1)
  assert.deepEqual(sent[0].to, ['new.user@example.com'])
  assert.match(sent[0].text, /\/auth\/verify\?t=/)
  assert.equal(
    [...instance.keys.values()].some((row) => row.email === 'new.user@example.com'),
    false,
  )
  const raw = /\/auth\/verify\?t=([A-Za-z0-9_-]+)/.exec(sent[0].text)[1]
  assert.equal(instance.loginTokens.has(raw), false)
  assert.ok(instance.loginTokens.has(await hashToken(raw)))
})

test('POST /signup replies the same for known and unknown emails', async () => {
  const { instance, env } = await signupEnv()
  await instance.createUser({
    id: 'user-1',
    email: 'known@example.com',
    createdAt: new Date().toISOString(),
  })
  const known = await post('/signup', { email: 'known@example.com' }, { env, key: null })
  const unknown = await post('/signup', { email: 'unknown@example.com' }, { env, key: null })
  assert.equal(known.status, 200)
  assert.equal(unknown.status, 200)
  assert.deepEqual(await known.json(), await unknown.json())
})

test('POST /signup rejects a bad email', async () => {
  const { env } = await signupEnv()
  for (const email of ['', 'not-an-email', 'a@b', 'x'.repeat(201) + '@example.com']) {
    const res = await post('/signup', { email }, { env, key: null })
    assert.equal(res.status, 400, email)
  }
})

test('signup is closed when SIGNUP_OPEN is false', async () => {
  const { env } = await signupEnv()
  const res = await post(
    '/signup',
    { email: 'closed@example.com' },
    { env: { ...env, SIGNUP_OPEN: 'false' }, key: null },
  )
  assert.equal(res.status, 403)
  assert.equal((await res.json()).error.code, 'signup_closed')
})

test('the landing page links to signup', async () => {
  const res = await get('/', {})
  assert.match(await res.text(), /href="\/signup"/)
})

test('GET /connect serves copy buttons for each client', async () => {
  const res = await get('/connect')
  assert.equal(res.status, 200)
  const html = await res.text()
  assert.match(html, /Copy Claude Code command/)
  assert.match(html, /Copy Cursor config/)
  assert.match(html, /Copy writing instructions/)
  assert.match(html, /api\.plainfork\.com\/mcp/)
})

test('GET /favicon.ico is served from the asset binding', async () => {
  let requested = ''
  const env = {
    ASSETS: {
      async fetch(request) {
        requested = new URL(request.url).pathname
        return new Response('ico-bytes', {
          status: 200,
          headers: { 'content-type': 'image/x-icon' },
        })
      },
    },
  }
  const res = await worker.fetch(new Request(`${BASE}/favicon.ico`), env)
  assert.equal(res.status, 200)
  assert.equal(requested, '/favicon.ico')
  assert.equal(res.headers.get('content-type'), 'image/x-icon')
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff')
})

test('the landing page links to connect', async () => {
  const res = await get('/', {})
  assert.match(await res.text(), /href="\/connect"/)
})

function base64url(bytes) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function pkcePair() {
  const verifier = 'v'.repeat(64)
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return { verifier, challenge: base64url(new Uint8Array(digest)) }
}

async function form(path, fields, env) {
  return worker.fetch(
    new Request(`${BASE}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(fields).toString(),
    }),
    env,
  )
}

test('OAuth metadata endpoints are public', async () => {
  const resource = await get('/.well-known/oauth-protected-resource')
  assert.equal(resource.status, 200)
  const rm = await resource.json()
  assert.ok(rm.authorization_servers.includes('https://api.plainfork.com'))

  const server = await get('/.well-known/oauth-authorization-server')
  assert.equal(server.status, 200)
  const sm = await server.json()
  assert.equal(sm.code_challenge_methods_supported[0], 'S256')
  assert.ok(sm.registration_endpoint.endsWith('/oauth/register'))
})

test('OAuth: register, authorize, exchange, then call MCP', async () => {
  const instance = await seededStore()
  const env = { STORE: instance }
  const redirectUri = 'https://client.example/callback'

  const reg = await post(
    '/oauth/register',
    {
      client_name: 'Test Client',
      redirect_uris: [redirectUri],
      token_endpoint_auth_method: 'none',
    },
    { env, key: null },
  )
  assert.equal(reg.status, 201)
  const clientId = (await reg.json()).client_id
  assert.match(clientId, /^client_/)

  const { verifier, challenge } = await pkcePair()
  const authorizeUrl = `/oauth/authorize?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&code_challenge=${challenge}&code_challenge_method=S256&state=xyz`
  const page = await get(authorizeUrl, env)
  assert.equal(page.status, 200)
  assert.match(await page.text(), /Test Client/)

  const approved = await form(
    '/oauth/authorize',
    {
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      code_challenge: challenge,
      code_challenge_method: 'S256',
      state: 'xyz',
      key: TEST_KEY,
    },
    env,
  )
  assert.equal(approved.status, 302)
  const location = new URL(approved.headers.get('location'))
  assert.equal(location.searchParams.get('state'), 'xyz')
  const code = location.searchParams.get('code')
  assert.ok(code)

  const tokens = await form(
    '/oauth/token',
    {
      grant_type: 'authorization_code',
      code,
      client_id: clientId,
      redirect_uri: redirectUri,
      code_verifier: verifier,
    },
    env,
  )
  assert.equal(tokens.status, 200)
  const tokenBody = await tokens.json()
  assert.match(tokenBody.access_token, /^oat_/)
  assert.match(tokenBody.refresh_token, /^oatr_/)
  assert.equal(tokenBody.token_type, 'Bearer')

  const mcp = await post(
    '/mcp',
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/list',
      params: {},
    },
    { env, key: tokenBody.access_token },
  )
  assert.equal(mcp.status, 200)
  assert.ok((await mcp.json()).result.tools.length >= 1)

  const reuse = await form(
    '/oauth/token',
    {
      grant_type: 'authorization_code',
      code,
      client_id: clientId,
      redirect_uri: redirectUri,
      code_verifier: verifier,
    },
    env,
  )
  assert.equal(reuse.status, 400)
  assert.equal((await reuse.json()).error, 'invalid_grant')
})

test('OAuth: bad PKCE verifier is refused', async () => {
  const instance = await seededStore()
  const env = { STORE: instance }
  const redirectUri = 'https://client.example/callback'
  const reg = await post(
    '/oauth/register',
    { client_name: 'C', redirect_uris: [redirectUri] },
    { env, key: null },
  )
  const clientId = (await reg.json()).client_id
  const { challenge } = await pkcePair()
  const approved = await form(
    '/oauth/authorize',
    {
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      code_challenge: challenge,
      code_challenge_method: 'S256',
      key: TEST_KEY,
    },
    env,
  )
  const code = new URL(approved.headers.get('location')).searchParams.get('code')
  const tokens = await form(
    '/oauth/token',
    {
      grant_type: 'authorization_code',
      code,
      client_id: clientId,
      redirect_uri: redirectUri,
      code_verifier: 'wrong'.repeat(10),
    },
    env,
  )
  assert.equal(tokens.status, 400)
})

test('OAuth: unregistered redirect is refused', async () => {
  const instance = await seededStore()
  const env = { STORE: instance }
  const reg = await post(
    '/oauth/register',
    { client_name: 'C', redirect_uris: ['https://client.example/callback'] },
    { env, key: null },
  )
  const clientId = (await reg.json()).client_id
  const { challenge } = await pkcePair()
  const page = await get(
    `/oauth/authorize?client_id=${clientId}&redirect_uri=${encodeURIComponent('https://evil.example/cb')}&response_type=code&code_challenge=${challenge}&code_challenge_method=S256`,
    env,
  )
  assert.equal(page.status, 400)
})

test('OAuth: authorize needs a valid API key', async () => {
  const instance = await seededStore()
  const env = { STORE: instance }
  const redirectUri = 'https://client.example/callback'
  const reg = await post(
    '/oauth/register',
    { client_name: 'C', redirect_uris: [redirectUri] },
    { env, key: null },
  )
  const clientId = (await reg.json()).client_id
  const { challenge } = await pkcePair()
  const approved = await form(
    '/oauth/authorize',
    {
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      code_challenge: challenge,
      code_challenge_method: 'S256',
      key: 'tg_live_wrong',
    },
    env,
  )
  assert.equal(approved.status, 401)
})

async function loginEnv() {
  const instance = await seededStore()
  const sent = []
  resetAttempts()
  const env = {
    STORE: instance,
    RESEND_API_KEY: 're_test',
    SITE_ORIGIN: 'https://api.test',
    RESEND_FETCH: async (url, init) => {
      sent.push(JSON.parse(init.body))
      return new Response(JSON.stringify({ id: 'mail' }), { status: 200 })
    },
  }
  return { instance, sent, env }
}

function cookieFrom(res) {
  return String(res.headers.get('set-cookie') ?? '').split(';')[0]
}

async function login(env, sent, email = 'writer@example.com') {
  const res = await post('/login', { email }, { env, key: null })
  assert.equal(res.status, 200)
  const match = /https:\/\/api\.test\/auth\/verify\?t=([A-Za-z0-9_-]+)/.exec(
    sent[sent.length - 1].text,
  )
  assert.ok(match, 'login email has a verify link')
  const verify = await get(`/auth/verify?t=${match[1]}`, env)
  return { verify, cookie: cookieFrom(verify) }
}

test('a magic link creates an account and a session', async () => {
  const { instance, sent, env } = await loginEnv()
  const { verify, cookie } = await login(env, sent, 'Writer@Example.com')
  assert.equal(verify.status, 303)
  assert.equal(verify.headers.get('location'), '/account')
  assert.match(cookie, /^__Host-pf_session=/)
  assert.equal(instance.users.size, 1)

  const account = await worker.fetch(new Request(`${BASE}/account`, { headers: { cookie } }), env)
  assert.equal(account.status, 200)
  assert.match(await account.text(), /writer@example\.com/)
  assert.equal(account.headers.get('cache-control'), 'no-store')
})

test('a magic link works once', async () => {
  const { sent, env } = await loginEnv()
  const res = await post('/login', { email: 'once@example.com' }, { env, key: null })
  assert.equal(res.status, 200)
  const match = /https:\/\/api\.test\/auth\/verify\?t=([A-Za-z0-9_-]+)/.exec(sent[0].text)
  const first = await get(`/auth/verify?t=${match[1]}`, env)
  assert.equal(first.status, 303)
  const second = await get(`/auth/verify?t=${match[1]}`, env)
  assert.equal(second.status, 200)
  assert.match(await second.text(), /already used/)
})

test('an invalid magic link is refused', async () => {
  const { env } = await loginEnv()
  const res = await get('/auth/verify?t=nope', env)
  assert.equal(res.status, 200)
  assert.match(await res.text(), /not found/)
})

test('an expired magic link is refused', async () => {
  const { instance, env } = await loginEnv()
  const raw = 'expired-raw-token'
  await instance.createLoginToken({
    tokenHash: await hashToken(raw),
    email: 'late@example.com',
    createdAt: new Date(Date.now() - 3600_000).toISOString(),
    expiresAt: new Date(Date.now() - 1000).toISOString(),
  })
  const res = await get(`/auth/verify?t=${raw}`, env)
  assert.equal(res.status, 200)
  assert.match(await res.text(), /expired/)
  assert.equal(instance.sessions.size, 0)
})

test('login is refused from another origin', async () => {
  const { env } = await loginEnv()
  const res = await worker.fetch(
    new Request(`${BASE}/login`, {
      method: 'POST',
      headers: { origin: 'https://evil.test', 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'victim@example.com' }),
    }),
    env,
  )
  assert.equal(res.status, 403)
  assert.equal((await res.json()).error.code, 'bad_origin')
})

test('POST /account/keys shows a key once and stores only the hash', async () => {
  const { instance, sent, env } = await loginEnv()
  const { cookie } = await login(env, sent)
  const res = await worker.fetch(
    new Request(`${BASE}/account/keys`, {
      method: 'POST',
      headers: {
        cookie,
        origin: 'https://api.test',
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: '',
    }),
    env,
  )
  assert.equal(res.status, 200)
  const html = await res.text()
  const shown = /id="key">(tg_live_[A-Za-z0-9_-]+)</.exec(html)
  assert.ok(shown, 'key is shown on the page')
  const user = [...instance.users.values()][0]
  const stored = [...instance.keys.values()].find((row) => row.user_id === user.id)
  assert.ok(stored, 'key row is stored for the user')
  assert.equal(stored.keyHash ?? stored.key_hash, await hashKey(shown[1]))
  assert.equal(stored.email, 'writer@example.com')
})

test('a second magic link reuses the existing account', async () => {
  const { instance, sent, env } = await loginEnv()
  await login(env, sent, 'same@example.com')
  await login(env, sent, 'same@example.com')
  assert.equal(instance.users.size, 1)
})

test('POST /logout clears the session', async () => {
  const { instance, sent, env } = await loginEnv()
  const { cookie } = await login(env, sent)
  assert.equal(instance.sessions.size, 1)
  const res = await worker.fetch(
    new Request(`${BASE}/logout`, {
      method: 'POST',
      headers: {
        cookie,
        origin: 'https://api.test',
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: '',
    }),
    env,
  )
  assert.equal(res.status, 303)
  assert.equal(res.headers.get('location'), '/login')
  assert.match(res.headers.get('set-cookie'), /Max-Age=0/)
  assert.equal(instance.sessions.size, 0)
})
