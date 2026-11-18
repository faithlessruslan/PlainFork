/**
 * Cloudflare Worker entry point.
 *
 * Public routes: health, service info, catalog, pricing, welcome, webhook.
 * Protected routes: check and MCP. Both need Authorization: Bearer <api key>.
 * Keys, quotas, and Stripe links live in D1.
 */

import { MAX_TEXT_CHARS, catalog, checkText, contractText, essayPreflightText } from '../lib/check.js'
import { handleMessage } from '../lib/mcp-protocol.js'
import { authorize, quotaHeaders, recordCall } from '../lib/access.js'
import { createStore } from '../lib/d1-store.js'
import { PLANS } from '../lib/keys.js'
import { mintKeyForSession } from '../lib/mint.js'
import { planForPrice, stripeRequest, verifyWebhook } from '../lib/stripe.js'

export const SERVICE = 'essay-guard'
export const VERSION = '0.1.0'

const MAX_BODY_BYTES = 1024 * 1024

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'Content-Type, Accept, Authorization, Mcp-Session-Id, MCP-Protocol-Version',
  'access-control-expose-headers': 'x-request-id, Mcp-Session-Id, x-quota-limit, x-quota-remaining',
}

const MCP_DEPS = {
  check: (text) => checkText(text),
  contract: () => contractText(),
  brief: () => essayPreflightText(),
  tics: () => catalog(),
}

class HttpError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function reply(body, status = 200, type = 'text/plain; charset=utf-8', extra = {}) {
  const payload = typeof body === 'string' ? body : JSON.stringify(body)
  return new Response(payload, {
    status,
    headers: { 'content-type': type, ...CORS, ...extra },
  })
}

function htmlPage(body, status = 200) {
  const doc = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Essay Guard</title>
<style>
body{font:16px/1.5 system-ui,sans-serif;max-width:640px;margin:48px auto;padding:0 16px;color:#111}
table{border-collapse:collapse;width:100%;margin:16px 0}
th,td{text-align:left;padding:8px 4px;border-bottom:1px solid #ddd}
th{font-weight:600}
a.button{display:inline-block;padding:8px 14px;background:#111;color:#fff;text-decoration:none;border-radius:6px}
code{font:15px ui-monospace,Menlo,monospace;word-break:break-all}
</style>
</head>
<body>
${body}
</body>
</html>`
  return new Response(doc, { status, headers: { 'content-type': 'text/html; charset=utf-8' } })
}

function methodNotAllowed(allow) {
  return reply({ error: { code: 'method_not_allowed', message: `Use ${allow}.` } }, 405, 'application/json; charset=utf-8', { allow })
}

async function readJson(request) {
  const type = request.headers.get('content-type') ?? ''
  if (!type.includes('application/json') && !type.includes('+json')) {
    throw new HttpError(415, 'unsupported_media_type', 'Send Content-Type: application/json.')
  }
  const raw = await request.text()
  if (raw.length > MAX_BODY_BYTES) {
    throw new HttpError(413, 'body_too_large', `Body must be under ${MAX_BODY_BYTES} bytes.`)
  }
  if (raw.trim() === '') throw new HttpError(400, 'invalid_json', 'Body is empty.')
  try {
    return JSON.parse(raw)
  } catch {
    throw new HttpError(400, 'invalid_json', 'Body must be valid JSON.')
  }
}

async function handleCheck(request) {
  const payload = await readJson(request)
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new HttpError(400, 'invalid_text', 'Body must be a JSON object with a text field.')
  }
  if (typeof payload.text !== 'string') {
    throw new HttpError(400, 'invalid_text', 'text must be a string.')
  }
  if (payload.text.trim() === '') {
    throw new HttpError(400, 'invalid_text', 'text is empty.')
  }
  if (payload.text.length > MAX_TEXT_CHARS) {
    throw new HttpError(413, 'text_too_large', `text must be at most ${MAX_TEXT_CHARS} characters.`)
  }
  return reply(checkText(payload.text), 200, 'application/json; charset=utf-8')
}

async function handleMcp(request) {
  const payload = await readJson(request)
  if (Array.isArray(payload)) {
    throw new HttpError(400, 'invalid_request', 'Send one JSON-RPC message per request.')
  }
  const response = await handleMessage(payload, MCP_DEPS)
  if (response === null) return reply('', 202)
  const session = request.headers.get('mcp-session-id') ?? crypto.randomUUID()
  return reply(response, 200, 'application/json; charset=utf-8', { 'mcp-session-id': session })
}

async function handleProtected(request, env, handler) {
  const store = env.STORE ?? createStore(env.DB)
  const auth = await authorize(request, store)
  if (!auth.ok) {
    return reply(auth.body, auth.status, 'application/json; charset=utf-8', auth.headers)
  }
  const response = await handler(request)
  if (response.status < 400) {
    await recordCall(store, auth.key.id, auth.month)
    for (const [name, value] of Object.entries(quotaHeaders({ limit: auth.limit, used: auth.used + 1 }))) {
      response.headers.set(name, value)
    }
  }
  return response
}

function pricingPage(env) {
  const starter = env.STRIPE_LINK_STARTER ?? '#'
  const team = env.STRIPE_LINK_TEAM ?? '#'
  return htmlPage(`
<h1>Essay Guard</h1>
<table>
<tr><th>Plan</th><th>Price</th><th>Calls a month</th><th></th></tr>
<tr><td>Starter</td><td>$19</td><td>50,000</td><td><a class="button" href="${escapeHtml(starter)}">Start</a></td></tr>
<tr><td>Team</td><td>$99</td><td>500,000</td><td><a class="button" href="${escapeHtml(team)}">Start</a></td></tr>
</table>
<p>API key is shown once after checkout.</p>`)
}

async function handleWelcome(request, env) {
  const sessionId = new URL(request.url).searchParams.get('session_id')
  if (typeof sessionId !== 'string' || sessionId === '') {
    return htmlPage('<h1>API key</h1><table><tr><th>Status</th><td>missing session</td></tr></table>', 400)
  }
  if (typeof env.STRIPE_SECRET_KEY !== 'string' || env.STRIPE_SECRET_KEY === '') {
    return htmlPage('<h1>API key</h1><table><tr><th>Status</th><td>stripe not configured</td></tr></table>', 500)
  }
  const store = env.STORE ?? createStore(env.DB)
  const session = await stripeRequest({
    secret: env.STRIPE_SECRET_KEY,
    path: `/checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=line_items.data.price`,
    fetchImpl: env.STRIPE_FETCH ?? fetch,
  })
  if (session?.status !== 'complete') {
    return htmlPage('<h1>API key</h1><table><tr><th>Status</th><td>checkout not complete</td></tr></table>', 409)
  }
  const existing = await store.findKeyBySession(sessionId)
  if (existing !== null && existing !== undefined) {
    return htmlPage('<h1>API key</h1><table><tr><th>Status</th><td>already claimed</td></tr></table>', 409)
  }
  const priceId = session?.line_items?.data?.[0]?.price?.id
  const mapped = planForPrice(env, priceId)
  if (mapped === null) {
    return htmlPage('<h1>API key</h1><table><tr><th>Status</th><td>unknown plan</td></tr></table>', 400)
  }
  const email = session?.customer_details?.email ?? session?.customer_email ?? ''
  const key = await mintKeyForSession(store, {
    email,
    plan: mapped.plan,
    monthlyLimit: mapped.limit,
    stripeCustomerId: session?.customer ?? null,
    stripeSubscriptionId: session?.subscription ?? null,
    checkoutSessionId: sessionId,
  })
  return htmlPage(`
<h1>API key</h1>
<table>
<tr><th>Key</th><td><code>${escapeHtml(key)}</code></td></tr>
<tr><th>Plan</th><td>${escapeHtml(mapped.plan)}</td></tr>
<tr><th>Calls a month</th><td>${mapped.limit}</td></tr>
<tr><th>Status</th><td>shown once</td></tr>
</table>`)
}

async function handleWebhook(request, env) {
  if (typeof env.STRIPE_WEBHOOK_SECRET !== 'string' || env.STRIPE_WEBHOOK_SECRET === '') {
    return reply({ error: { code: 'config_error', message: 'Webhook secret is not set.' } }, 500, 'application/json; charset=utf-8')
  }
  const payload = await request.text()
  const verified = await verifyWebhook({
    payload,
    header: request.headers.get('stripe-signature'),
    secret: env.STRIPE_WEBHOOK_SECRET,
  })
  if (!verified.ok) {
    return reply({ error: { code: 'invalid_signature', message: verified.reason } }, 400, 'application/json; charset=utf-8')
  }
  let event
  try {
    event = JSON.parse(payload)
  } catch {
    return reply({ error: { code: 'invalid_json', message: 'Event is not JSON.' } }, 400, 'application/json; charset=utf-8')
  }
  const store = env.STORE ?? createStore(env.DB)
  if (await store.hasEvent(event.id)) {
    return reply({ received: true, duplicate: true }, 200, 'application/json; charset=utf-8')
  }
  await store.recordEvent(event.id, String(event.type ?? ''), new Date().toISOString())

  const type = String(event.type ?? '')
  if (type === 'customer.subscription.updated' || type === 'customer.subscription.deleted') {
    const subscription = event.data?.object ?? {}
    const key = await store.findKeyBySubscription(subscription.id)
    if (key !== null && key !== undefined) {
      const active = subscription.status === 'active' || subscription.status === 'trialing'
      const priceId = subscription?.items?.data?.[0]?.price?.id
      const mapped = active ? planForPrice(env, priceId) : null
      if (mapped !== null) {
        await store.updatePlan(key.id, mapped.plan, mapped.limit)
      } else {
        await store.updatePlan(key.id, 'free', PLANS.free.limit)
      }
    }
  }
  return reply({ received: true }, 200, 'application/json; charset=utf-8')
}

async function route(request, env) {
  const url = new URL(request.url)
  const path = url.pathname

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS })
  }
  if (path === '/health') {
    return request.method === 'GET' ? reply('ok') : methodNotAllowed('GET')
  }
  if (path === '/') {
    if (request.method !== 'GET') return methodNotAllowed('GET')
    return reply({
      service: SERVICE,
      version: VERSION,
      status: 'up',
      auth: 'Bearer key on POST /v1/check and POST /mcp',
      routes: ['GET /health', 'GET /v1/tics', 'GET /pricing', 'GET /welcome', 'POST /v1/check', 'POST /mcp', 'POST /stripe/webhook'],
    }, 200, 'application/json; charset=utf-8')
  }
  if (path === '/v1/tics') {
    return request.method === 'GET' ? reply(catalog(), 200, 'application/json; charset=utf-8') : methodNotAllowed('GET')
  }
  if (path === '/pricing') {
    return request.method === 'GET' ? pricingPage(env) : methodNotAllowed('GET')
  }
  if (path === '/welcome') {
    return request.method === 'GET' ? handleWelcome(request, env) : methodNotAllowed('GET')
  }
  if (path === '/stripe/webhook') {
    return request.method === 'POST' ? handleWebhook(request, env) : methodNotAllowed('POST')
  }
  if (path === '/v1/check') {
    if (request.method !== 'POST') return methodNotAllowed('POST')
    return handleProtected(request, env, handleCheck)
  }
  if (path === '/mcp') {
    if (request.method !== 'POST') return methodNotAllowed('POST')
    return handleProtected(request, env, handleMcp)
  }
  return reply({ error: { code: 'not_found', message: `No route for ${request.method} ${path}.` } }, 404, 'application/json; charset=utf-8')
}

export default {
  async fetch(request, env = {}) {
    const requestId = crypto.randomUUID()
    try {
      const response = await route(request, env)
      response.headers.set('x-request-id', requestId)
      return response
    } catch (error) {
      if (error instanceof HttpError) {
        const response = reply({ error: { code: error.code, message: error.message } }, error.status, 'application/json; charset=utf-8')
        response.headers.set('x-request-id', requestId)
        return response
      }
      console.error('essay-guard request failed:', error)
      const response = reply({ error: { code: 'internal_error', message: 'Something went wrong.' } }, 500, 'application/json; charset=utf-8')
      response.headers.set('x-request-id', requestId)
      return response
    }
  },
}
