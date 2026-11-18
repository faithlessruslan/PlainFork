#!/usr/bin/env node
/**
 * Mint one API key and print it once.
 *
 *   node scripts/new-key.mjs you@example.com
 *   node scripts/new-key.mjs you@example.com starter
 *   node scripts/new-key.mjs you@example.com free 5000
 *
 * The key is shown once. Only its SHA-256 hash is written to D1.
 */

import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'

import { PLANS, generateKey, hashKey } from '../lib/keys.js'

const [, , emailArg, planArg = 'free', limitArg] = process.argv
const email = String(emailArg ?? '').trim()

if (!email.includes('@')) {
  console.error('usage: node scripts/new-key.mjs <email> [free|starter|team] [monthly limit]')
  process.exit(2)
}
const plan = String(planArg)
if (!Object.hasOwn(PLANS, plan)) {
  console.error(`unknown plan: ${plan}. use free, starter, or team.`)
  process.exit(2)
}
const limit = limitArg === undefined ? PLANS[plan].limit : Number(limitArg)
if (!Number.isInteger(limit) || limit < 1) {
  console.error('monthly limit must be a positive integer')
  process.exit(2)
}

const key = generateKey()
const hash = await hashKey(key)
const id = randomUUID()
const created = new Date().toISOString()
const safeEmail = email.replace(/'/g, "''")
const sql = `INSERT INTO api_keys (id, key_hash, email, plan, monthly_limit, created_at) VALUES ('${id}', '${hash}', '${safeEmail}', '${plan}', ${limit}, '${created}')`

const result = spawnSync(
  'npx',
  ['--yes', 'wrangler@3.114.0', 'd1', 'execute', 'essay-guard', '--remote', '--command', sql],
  { encoding: 'utf8' },
)
if (result.status !== 0) {
  console.error('failed to write the key to D1')
  console.error(result.stdout ?? '')
  console.error(result.stderr ?? '')
  process.exit(1)
}

console.log(`created key for ${email}`)
console.log(`plan: ${plan}`)
console.log(`monthly limit: ${limit}`)
console.log('')
console.log(`key: ${key}`)
console.log('')
console.log('This key is shown once. Store it in a password manager.')
console.log('Use it as: Authorization: Bearer <key>')
