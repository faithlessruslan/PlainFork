/**
 * Local Worker harness for testing MCP clients such as Codex.
 *
 * Runs the real Worker on node:http with an in-memory key store, so no D1,
 * no Resend, and no deploy are needed. The printed key is valid only while
 * this process runs.
 *
 *   node scripts/dev-server.mjs
 *   PORT=8787 node scripts/dev-server.mjs
 */

import { createServer } from 'node:http'

import worker from '../server/worker.mjs'
import { generateKey, hashKey, monthStamp } from '../lib/keys.js'

const PORT = Number(process.env.PORT ?? 8787)
const key = generateKey()
const keyHash = await hashKey(key)

const rows = {
  keys: new Map([
    [
      keyHash,
      { id: 'dev-key', plan: 'free', monthly_limit: 1000, revoked_at: null, last_used_at: null },
    ],
  ]),
  usage: new Map(),
}

const store = {
  async findKey(hash) {
    return rows.keys.get(hash) ?? null
  },
  async getUsage(keyId, month) {
    return rows.usage.get(`${keyId}:${month}`) ?? 0
  },
  async recordUse(keyId, month) {
    const name = `${keyId}:${month}`
    rows.usage.set(name, (rows.usage.get(name) ?? 0) + 1)
  },
  async touchKey(keyId) {
    for (const row of rows.keys.values()) {
      if (row.id === keyId) row.last_used_at = new Date().toISOString()
    }
  },
}

const server = createServer(async (request, response) => {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  const body = chunks.length === 0 ? undefined : Buffer.concat(chunks)
  const headers = new Headers()
  for (const [name, value] of Object.entries(request.headers)) {
    if (value === undefined) continue
    headers.set(name, Array.isArray(value) ? value.join(', ') : value)
  }
  const method = request.method ?? 'GET'
  const url = `http://${request.headers.host ?? `127.0.0.1:${PORT}`}${request.url ?? '/'}`
  const proxied = new Request(url, {
    method,
    headers,
    body: method === 'GET' || method === 'HEAD' ? undefined : body,
  })
  const result = await worker.fetch(proxied, { STORE: store })
  const out = {}
  for (const [name, value] of result.headers) out[name] = value
  response.writeHead(result.status, out)
  response.end(Buffer.from(await result.arrayBuffer()))
})

server.listen(PORT, '127.0.0.1', () => {
  const month = monthStamp()
  console.log(`PlainFork dev server: http://127.0.0.1:${PORT}`)
  console.log(`MCP URL:              http://127.0.0.1:${PORT}/mcp`)
  console.log(`Key:                  ${key}`)
  console.log(`Quota:                ${rows.usage.get(`dev-key:${month}`) ?? 0} / 1000 this month`)
})
