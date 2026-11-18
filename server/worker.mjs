/**
 * Cloudflare Worker entry point.
 *
 * Public routes: health, service info, and the catalog.
 * Protected routes: check and MCP. Both need Authorization: Bearer <api key>.
 * Keys and monthly usage live in D1.
 */

import { MAX_TEXT_CHARS, catalog, checkText, contractText, essayPreflightText } from '../lib/check.js'
import { handleMessage } from '../lib/mcp-protocol.js'
import { authorize, quotaHeaders, recordCall } from '../lib/access.js'
import { createStore } from '../lib/d1-store.js'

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

function reply(body, status = 200, type = 'text/plain; charset=utf-8', extra = {}) {
  const payload = typeof body === 'string' ? body : JSON.stringify(body)
  return new Response(payload, {
    status,
    headers: { 'content-type': type, ...CORS, ...extra },
  })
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

/**
 * Require a valid key with quota left, run the handler, then count the call.
 * `env.STORE` is a test seam; production uses D1 from the binding.
 */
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
      routes: ['GET /health', 'GET /v1/tics', 'POST /v1/check', 'POST /mcp'],
    }, 200, 'application/json; charset=utf-8')
  }
  if (path === '/v1/tics') {
    return request.method === 'GET' ? reply(catalog(), 200, 'application/json; charset=utf-8') : methodNotAllowed('GET')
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
