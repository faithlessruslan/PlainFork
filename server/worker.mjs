/**
 * Cloudflare Worker entry point.
 *
 * Workers run a fetch function, not a socket server. The routes and guards are
 * the same as the old Node service: health, catalog, check, and MCP.
 */

import { MAX_TEXT_CHARS, catalog, checkText, contractText, essayPreflightText } from '../lib/check.js'
import { handleMessage } from '../lib/mcp-protocol.js'

export const SERVICE = 'essay-guard'
export const VERSION = '0.1.0'

const MAX_BODY_BYTES = 1024 * 1024

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'Content-Type, Accept, Authorization, Mcp-Session-Id, MCP-Protocol-Version',
  'access-control-expose-headers': 'x-request-id, Mcp-Session-Id',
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

async function route(request) {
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
      routes: ['GET /health', 'GET /v1/tics', 'POST /v1/check', 'POST /mcp'],
    }, 200, 'application/json; charset=utf-8')
  }
  if (path === '/v1/tics') {
    return request.method === 'GET' ? reply(catalog(), 200, 'application/json; charset=utf-8') : methodNotAllowed('GET')
  }
  if (path === '/v1/check') {
    return request.method === 'POST' ? handleCheck(request) : methodNotAllowed('POST')
  }
  if (path === '/mcp') {
    return request.method === 'POST' ? handleMcp(request) : methodNotAllowed('POST')
  }
  return reply({ error: { code: 'not_found', message: `No route for ${request.method} ${path}.` } }, 404, 'application/json; charset=utf-8')
}

export default {
  async fetch(request) {
    const requestId = crypto.randomUUID()
    try {
      const response = await route(request)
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
