/**
 * Minimal Model Context Protocol (MCP) server for the tics guard.
 *
 * No dependencies: MCP over stdio is newline-delimited JSON-RPC 2.0, and the
 * streamable HTTP transport is plain JSON over POST. Clients such as Claude
 * Desktop, Claude Code, Cursor, and other MCP hosts can spawn the server and
 * call `check_prose` on a draft before they send it.
 *
 * Tools:
 * - check_prose: check text, return flags, evidence, a rewrite rule, and the
 *   reading grade. Pass guide=false to skip the local model.
 * - get_style_contract: the system-prompt rules to follow from the start.
 * - get_essay_brief: the pre-write brief used for essay requests.
 * - list_tics: the catalog as JSON.
 *
 * stdout carries protocol messages only. Logs go to stderr.
 */

import { randomUUID } from 'node:crypto'
import { createInterface } from 'node:readline'
import { createServer } from 'node:http'

import { catalog, checkerFromEnv, contractText, essayPreflightText } from './portable.js'

/** Versions this server understands, newest first. */
const PROTOCOL_VERSIONS = Object.freeze(['2025-06-18', '2025-03-26', '2024-11-05'])
const SERVER_VERSION = '0.1.0'
const MAX_BODY_BYTES = 4 * 1024 * 1024

/** Tool definitions returned by tools/list. */
export const TOOLS = Object.freeze([
  {
    name: 'check_prose',
    description: 'Check prose against the dull-writing tic contract. Returns flag, tic names, evidence quotes, a rewrite rule, a ready-to-send rewrite message, and the Flesch-Kincaid reading grade. Call it on any essay, article, report, or long answer before sending the text. Pass guide=false for a fast deterministic-only check that needs no local model.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'The full text to check.' },
        guide: {
          type: 'boolean',
          description: 'Run the local Qwen guide model to confirm weak candidates. Default true. Set false for a fast check that uses deterministic rules only.',
        },
        maxGroups: {
          type: 'number',
          description: 'Most tic kinds to send to the guide, 1 to 8. Default 5.',
        },
      },
      required: ['text'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_style_contract',
    description: 'Return the system-prompt style contract: the fifteen tics, with a definition and example for each. Paste it into the model instructions so the model avoids the shapes before it writes.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'get_essay_brief',
    description: 'Return the brief used for essay requests: draft, check with check_prose, fix, then send. Includes the lecture register, word economy, and reading-level rules.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'list_tics',
    description: 'Return the whole tic catalog as JSON: id, name, definition, example, fix, and whether the tic is enforced deterministically.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
])

/**
 * Default tool handlers. They talk to the local Ollama model unless a tool call
 * asks for lexical-only mode.
 * @param {Record<string, string|undefined>} [env]
 */
export function createDefaultDeps(env = process.env) {
  const { check } = checkerFromEnv(env)
  return {
    check,
    contract: () => contractText(),
    brief: () => essayPreflightText(),
    tics: () => catalog(),
  }
}

/** @param {object} message @param {{code: number, message: string}} error */
function errorResponse(message, error) {
  const id = message?.id ?? null
  return { jsonrpc: '2.0', id, error }
}

/** @param {object} message @param {unknown} result */
function resultResponse(message, result) {
  return { jsonrpc: '2.0', id: message?.id ?? null, result }
}

/**
 * Pick a protocol version to answer with. Echo the client's version when it is
 * one this server knows, else offer the newest one it knows.
 * @param {unknown} requested
 */
function chooseProtocolVersion(requested) {
  return PROTOCOL_VERSIONS.includes(requested) ? requested : PROTOCOL_VERSIONS[0]
}

/**
 * Run the tool named by a tools/call request.
 * @param {string} name
 * @param {object} args
 * @param {object} deps
 * @returns {Promise<{text: string, isError?: boolean}>}
 */
async function runTool(name, args, deps) {
  if (name === 'check_prose') {
    if (typeof args?.text !== 'string' || args.text.trim() === '') {
      return { text: 'check_prose needs a non-empty text string.', isError: true }
    }
    const result = await deps.check(args.text, {
      lexical: args.guide === false,
      maxGroups: Number.isFinite(args.maxGroups) ? args.maxGroups : undefined,
    })
    return { text: JSON.stringify(result, null, 2) }
  }
  if (name === 'get_style_contract') return { text: deps.contract() }
  if (name === 'get_essay_brief') return { text: deps.brief() }
  if (name === 'list_tics') return { text: JSON.stringify(deps.tics(), null, 2) }
  return { text: `Unknown tool: ${name}`, isError: true }
}

/**
 * Handle one JSON-RPC message.
 * Returns a response object, or null for a notification (no reply).
 *
 * @param {object} message
 * @param {object} [deps]
 * @returns {Promise<object|null>}
 */
export async function handleMessage(message, deps = createDefaultDeps()) {
  if (message === null || typeof message !== 'object' || Array.isArray(message)) {
    return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } }
  }
  const method = message.method
  const isNotification = message.id === undefined || message.id === null
  if (typeof method !== 'string') {
    return isNotification ? null : errorResponse(message, { code: -32600, message: 'Invalid Request' })
  }
  if (method.startsWith('notifications/')) return null
  if (method === 'initialize') {
    return resultResponse(message, {
      protocolVersion: chooseProtocolVersion(message.params?.protocolVersion),
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: 'essay-guard', version: SERVER_VERSION },
      instructions: 'Call check_prose on essays, articles, and long prose before sending them. If flag is true, rewrite with the returned message and call check_prose again. get_style_contract returns the rules to follow from the start.',
    })
  }
  if (method === 'ping') return resultResponse(message, {})
  if (method === 'tools/list') return resultResponse(message, { tools: TOOLS })
  if (method === 'tools/call') {
    const name = message.params?.name
    const args = message.params?.arguments ?? {}
    if (typeof name !== 'string') {
      return errorResponse(message, { code: -32602, message: 'tools/call needs a tool name' })
    }
    try {
      const result = await runTool(name, args, deps)
      return resultResponse(message, {
        content: [{ type: 'text', text: result.text }],
        isError: result.isError === true,
      })
    } catch (error) {
      return resultResponse(message, {
        content: [{ type: 'text', text: `Tool failed: ${String(error?.message ?? error)}` }],
        isError: true,
      })
    }
  }
  return errorResponse(message, { code: -32601, message: `Method not found: ${method}` })
}

/**
 * Serve MCP on stdin/stdout, one JSON message per line.
 * @param {{input?: NodeJS.ReadableStream, output?: NodeJS.WritableStream,
 *   deps?: object}} [options]
 * @returns {Promise<void>} resolves when stdin closes
 */
export async function runStdio(options = {}) {
  const input = options.input ?? process.stdin
  const output = options.output ?? process.stdout
  const deps = options.deps ?? createDefaultDeps()
  const rl = createInterface({ input, crlfDelay: Infinity })
  const write = (value) => output.write(`${JSON.stringify(value)}\n`)
  for await (const line of rl) {
    const trimmed = String(line).trim()
    if (trimmed === '') continue
    let message
    try {
      message = JSON.parse(trimmed)
    } catch {
      write({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })
      continue
    }
    let response
    try {
      response = await handleMessage(message, deps)
    } catch (error) {
      response = errorResponse(message, { code: -32603, message: `Internal error: ${String(error?.message ?? error)}` })
    }
    if (response !== null) write(response)
  }
}

/**
 * Serve MCP over HTTP: POST JSON-RPC to /mcp (or /). A GET to /health answers
 * "ok". Binds 127.0.0.1 by default. Returns after the server is listening, so
 * callers can print the address.
 *
 * @param {{port?: number, host?: string, deps?: object}} [options]
 * @returns {Promise<{server: import('node:http').Server, url: string}>}
 */
export async function startHttp(options = {}) {
  const host = options.host ?? '127.0.0.1'
  const port = options.port ?? 8765
  const deps = options.deps ?? createDefaultDeps()
  const server = createServer((req, res) => {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version',
      'Access-Control-Expose-Headers': 'Mcp-Session-Id',
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors)
      res.end()
      return
    }
    const path = String(req.url ?? '/').split('?')[0]
    if (req.method === 'GET' && path === '/health') {
      res.writeHead(200, { 'Content-Type': 'text/plain', ...cors })
      res.end('ok')
      return
    }
    if (req.method !== 'POST' || (path !== '/' && path !== '/mcp')) {
      res.writeHead(404, { 'Content-Type': 'text/plain', ...cors })
      res.end('not found')
      return
    }
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size <= MAX_BODY_BYTES) chunks.push(chunk)
    })
    req.on('end', async () => {
      if (size > MAX_BODY_BYTES) {
        res.writeHead(413, { 'Content-Type': 'text/plain', ...cors })
        res.end('body too large')
        return
      }
      let message
      try {
        message = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json', ...cors })
        res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }))
        return
      }
      let response
      try {
        response = await handleMessage(message, deps)
      } catch (error) {
        response = errorResponse(message, { code: -32603, message: `Internal error: ${String(error?.message ?? error)}` })
      }
      const headers = { 'Content-Type': 'application/json', ...cors }
      if (typeof req.headers['mcp-session-id'] === 'string') headers['Mcp-Session-Id'] = req.headers['mcp-session-id']
      else if (response !== null) headers['Mcp-Session-Id'] = randomUUID()
      if (response === null) {
        res.writeHead(202, headers)
        res.end('')
        return
      }
      res.writeHead(200, headers)
      res.end(JSON.stringify(response))
    })
  })
  await new Promise((resolvePromise, rejectPromise) => {
    server.once('error', rejectPromise)
    server.listen(port, host, () => resolvePromise())
  })
  const address = server.address()
  const boundPort = typeof address === 'object' && address !== null ? address.port : port
  return { server, url: `http://${host}:${boundPort}` }
}
