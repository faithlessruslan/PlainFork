/**
 * MCP protocol handling, transport-free.
 *
 * Cloudflare Workers cannot import node:http or node:readline, so the protocol
 * lives here and the transports live elsewhere (or nowhere). The tool handlers
 * are injected, which keeps the tests simple.
 */

import { catalog, checkText, contractText, essayPreflightText } from './check.js'

/** Versions this server understands, newest first. */
const PROTOCOL_VERSIONS = Object.freeze(['2025-06-18', '2025-03-26', '2024-11-05'])
const SERVER_VERSION = '0.1.0'

export const TOOLS = Object.freeze([
  {
    name: 'check_prose',
    description:
      'Check prose against the dull-writing tic contract. Returns flag, tic names, evidence quotes, a rewrite rule, a ready-to-send rewrite message, and the Flesch-Kincaid reading grade. Call it on any essay, article, report, or long answer before sending the text.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'The full text to check.' },
      },
      required: ['text'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: 'get_style_contract',
    description:
      'Return the system-prompt style contract: the sixteen tics, with a definition and example for each. Paste it into the model instructions so the model avoids the shapes before it writes.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: 'get_essay_brief',
    description:
      'Return the brief used for essay requests: draft, check with check_prose, fix, then send. Includes the lecture register, word economy, and the grade 7 to 8 reading band.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: 'list_tics',
    description:
      'Return the whole tic catalog as JSON: id, name, definition, example, fix, and whether the tic is enforced deterministically.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
])

/** Default tool handlers. Pure: the hosted service has no model to call. */
export function createDefaultDeps() {
  return {
    check: (text) => checkText(text),
    contract: () => contractText(),
    brief: () => essayPreflightText(),
    tics: () => catalog(),
  }
}

function errorResponse(message, error) {
  const id = message?.id ?? null
  return { jsonrpc: '2.0', id, error }
}

function resultResponse(message, result) {
  return { jsonrpc: '2.0', id: message?.id ?? null, result }
}

function chooseProtocolVersion(requested) {
  return PROTOCOL_VERSIONS.includes(requested) ? requested : PROTOCOL_VERSIONS[0]
}

async function runTool(name, args, deps) {
  if (name === 'check_prose') {
    if (typeof args?.text !== 'string' || args.text.trim() === '') {
      return { text: 'check_prose needs a non-empty text string.', isError: true }
    }
    const result = await deps.check(args.text)
    return { text: JSON.stringify(result, null, 2) }
  }
  if (name === 'get_style_contract') return { text: deps.contract() }
  if (name === 'get_essay_brief') return { text: deps.brief() }
  if (name === 'list_tics') return { text: JSON.stringify(deps.tics(), null, 2) }
  return { text: `Unknown tool: ${name}`, isError: true }
}

/**
 * Handle one JSON-RPC message. Returns a response object, or null for a
 * notification (no reply).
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
    return isNotification
      ? null
      : errorResponse(message, { code: -32600, message: 'Invalid Request' })
  }
  if (method.startsWith('notifications/')) return null
  if (method === 'initialize') {
    return resultResponse(message, {
      protocolVersion: chooseProtocolVersion(message.params?.protocolVersion),
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: 'plainfork', version: SERVER_VERSION },
      instructions:
        'Call check_prose on essays, articles, and long prose before sending them. If flag is true, rewrite with the returned message and call check_prose again. Send the user one answer, the polished one, never the draft. get_style_contract returns the rules to follow from the start.',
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
