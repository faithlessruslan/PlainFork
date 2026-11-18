/**
 * HTTP API for the essay-guard service.
 *
 * Three doors:
 * - POST /v1/check  text in, verdict out
 * - GET  /v1/tics   the catalog
 * - POST /mcp       MCP JSON-RPC for agents
 *
 * Hosted checks use deterministic rules only. No model runs on the server, so
 * a check costs no tokens and returns in milliseconds.
 */

import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'

import { catalog, checkText } from '../lib/portable.js'
import { essayPreflightText } from '../lib/essay.js'
import { contractText } from '../lib/tics.js'
import { handleMessage } from '../lib/mcp.js'

export const SERVICE = 'essay-guard'
export const VERSION = '0.1.0'

const MAX_BODY_BYTES = 1024 * 1024
const MAX_TEXT_CHARS = 20000

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'Content-Type, Accept, Authorization, Mcp-Session-Id, MCP-Protocol-Version',
  'access-control-expose-headers': 'x-request-id, Mcp-Session-Id',
}

/** Tool handlers for the MCP door. Same engine as /v1/check. */
const MCP_DEPS = {
  check: (text, options = {}) => checkText({ text, lexical: true, maxGroups: options.maxGroups }),
  contract: () => contractText(),
  brief: () => essayPreflightText(),
  tics: () => catalog(),
}

/** An error with an HTTP status and a machine code. */
class HttpError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

function reply(res, status, body, type = 'text/plain; charset=utf-8', extra = {}) {
  const payload = typeof body === 'string' ? body : JSON.stringify(body)
  res.writeHead(status, {
    'content-type': type,
    'content-length': Buffer.byteLength(payload),
    ...CORS,
    ...extra,
  })
  res.end(payload)
}

function methodNotAllowed(res, allow) {
  reply(res, 405, { error: { code: 'method_not_allowed', message: `Use ${allow}.` } }, 'application/json; charset=utf-8', { allow })
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new HttpError(413, 'body_too_large', `Body must be under ${MAX_BODY_BYTES} bytes.`))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', (error) => reject(error))
  })
}

async function readJson(req) {
  const type = String(req.headers['content-type'] ?? '')
  if (!type.includes('application/json') && !type.includes('+json')) {
    throw new HttpError(415, 'unsupported_media_type', 'Send Content-Type: application/json.')
  }
  const raw = await readBody(req)
  if (raw.trim() === '') throw new HttpError(400, 'invalid_json', 'Body is empty.')
  try {
    return JSON.parse(raw)
  } catch {
    throw new HttpError(400, 'invalid_json', 'Body must be valid JSON.')
  }
}

async function handleCheck(req, res) {
  const payload = await readJson(req)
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
  const result = await checkText({ text: payload.text, lexical: true })
  reply(res, 200, result, 'application/json; charset=utf-8')
}

async function handleMcp(req, res) {
  const payload = await readJson(req)
  if (Array.isArray(payload)) {
    throw new HttpError(400, 'invalid_request', 'Send one JSON-RPC message per request.')
  }
  const response = await handleMessage(payload, MCP_DEPS)
  if (response === null) {
    reply(res, 202, '')
    return
  }
  const session = String(req.headers['mcp-session-id'] ?? randomUUID())
  reply(res, 200, response, 'application/json; charset=utf-8', { 'mcp-session-id': session })
}

async function requestHandler(req, res) {
  res.setHeader('x-request-id', randomUUID())
  const url = new URL(req.url ?? '/', 'http://localhost')
  const path = url.pathname
  try {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, CORS)
      res.end()
      return
    }
    if (path === '/health') {
      if (req.method !== 'GET') return methodNotAllowed(res, 'GET')
      reply(res, 200, 'ok')
      return
    }
    if (path === '/') {
      if (req.method !== 'GET') return methodNotAllowed(res, 'GET')
      reply(res, 200, {
        service: SERVICE,
        version: VERSION,
        status: 'up',
        routes: ['GET /health', 'GET /v1/tics', 'POST /v1/check', 'POST /mcp'],
      }, 'application/json; charset=utf-8')
      return
    }
    if (path === '/v1/tics') {
      if (req.method !== 'GET') return methodNotAllowed(res, 'GET')
      reply(res, 200, catalog(), 'application/json; charset=utf-8')
      return
    }
    if (path === '/v1/check') {
      if (req.method !== 'POST') return methodNotAllowed(res, 'POST')
      await handleCheck(req, res)
      return
    }
    if (path === '/mcp') {
      if (req.method !== 'POST') return methodNotAllowed(res, 'POST')
      await handleMcp(req, res)
      return
    }
    reply(res, 404, { error: { code: 'not_found', message: `No route for ${req.method} ${path}.` } }, 'application/json; charset=utf-8')
  } catch (error) {
    if (error instanceof HttpError) {
      reply(res, error.status, { error: { code: error.code, message: error.message } }, 'application/json; charset=utf-8')
      return
    }
    console.error('essay-guard request failed:', error)
    reply(res, 500, { error: { code: 'internal_error', message: 'Something went wrong.' } }, 'application/json; charset=utf-8')
  }
}

/** Build the HTTP server. */
export function createApp() {
  return createServer((req, res) => {
    requestHandler(req, res).catch(() => {
      // requestHandler handles its own errors; this is the last safety net.
      if (!res.headersSent) res.writeHead(500)
      res.end()
    })
  })
}
