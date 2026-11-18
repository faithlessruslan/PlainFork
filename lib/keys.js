/**
 * API key generation and parsing. Pure Web Crypto, so it runs on Workers and
 * in Node tests without a polyfill.
 */

export const KEY_PREFIX = 'tg_live_'
export const PLANS = Object.freeze({
  free: { limit: 1000 },
  starter: { limit: 50000 },
  team: { limit: 500000 },
})

function toBase64Url(bytes) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Make a new plaintext key. Show it once; store only the hash. */
export function generateKey() {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  return `${KEY_PREFIX}${toBase64Url(bytes)}`
}

/** SHA-256 hex of a key. Deterministic, so lookup is a single indexed read. */
export async function hashKey(key) {
  const data = new TextEncoder().encode(String(key ?? ''))
  const digest = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** Pull a bearer token out of an Authorization header. Null when absent. */
export function parseBearer(header) {
  const value = String(header ?? '').trim()
  const match = /^Bearer\s+(\S+)$/i.exec(value)
  return match === null ? null : match[1]
}

/** UTC month stamp, for example 2026-11. */
export function monthStamp(date = new Date()) {
  return date.toISOString().slice(0, 7)
}

/** First moment of next month, as milliseconds. Used for Retry-After. */
export function nextMonthStart(date = new Date()) {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)
}

/** Seconds until the quota resets. */
export function secondsUntilReset(date = new Date()) {
  return Math.max(1, Math.ceil((nextMonthStart(date) - date.getTime()) / 1000))
}
