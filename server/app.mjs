/**
 * HTTP app for the essay-guard service.
 *
 * Small on purpose: no framework. One health route for now. The check,
 * catalog, and MCP routes arrive in the next milestone.
 */

import { createServer } from 'node:http'

export const SERVICE = 'essay-guard'
export const VERSION = '0.1.0'

function send(res, status, body, type = 'text/plain') {
  res.writeHead(status, { 'Content-Type': type })
  res.end(body)
}

/**
 * Handle one request. Kept separate from createApp so tests can call it.
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 */
export function requestHandler(req, res) {
  const url = new URL(req.url ?? '/', 'http://localhost')
  if (req.method === 'GET' && url.pathname === '/health') {
    send(res, 200, 'ok')
    return
  }
  if (req.method === 'GET' && url.pathname === '/') {
    send(res, 200, JSON.stringify({ service: SERVICE, version: VERSION, status: 'up' }), 'application/json')
    return
  }
  send(res, 404, 'not found')
}

/** Build the HTTP server. */
export function createApp() {
  return createServer(requestHandler)
}
