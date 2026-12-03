/**
 * Magic-link login and session helpers.
 *
 * The raw login token goes out by email. The raw session token goes into the
 * cookie. D1 stores only SHA-256 hashes of both.
 */

import { hashKey } from './keys.js'

export const SESSION_COOKIE = '__Host-pf_session'
export const LOGIN_TTL_MS = 15 * 60 * 1000
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000
export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

function toBase64Url(bytes) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** 32 random bytes, url-safe. */
export function randomToken(byteLength = 32) {
  const bytes = new Uint8Array(byteLength)
  crypto.getRandomValues(bytes)
  return toBase64Url(bytes)
}

/** The stored form of a token. Same function the API key uses. */
export function hashToken(token) {
  return hashKey(token)
}

/** Lowercase, trimmed email. Null when the shape is wrong. */
export function normalizeEmail(value) {
  const email = String(value ?? '')
    .trim()
    .toLowerCase()
  if (email === '' || email.length > 200 || !EMAIL_RE.test(email)) return null
  return email
}

export function parseCookies(header) {
  const jar = new Map()
  for (const part of String(header ?? '').split(';')) {
    const cut = part.indexOf('=')
    if (cut < 0) continue
    const name = part.slice(0, cut).trim()
    const value = part.slice(cut + 1).trim()
    if (name !== '') jar.set(name, decodeURIComponent(value))
  }
  return jar
}

export function sessionCookie(token) {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000)
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`
}

export function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`
}

/**
 * Cross-site POST guard. Browsers send Origin on POST. A request without the
 * header cannot carry a browser cookie, so it is left to the rate limiter.
 */
export function sameOrigin(request, url) {
  const origin = request.headers.get('origin')
  if (origin === null || origin === '') return true
  return origin === url.origin
}

/**
 * Read the session row for this request, or null.
 * Returns { token_hash, user_id, expires_at, email, name }.
 */
export async function currentSession(request, store, now = new Date()) {
  const token = parseCookies(request.headers.get('cookie')).get(SESSION_COOKIE)
  if (typeof token !== 'string' || token === '') return null
  const row = await store.findSession(await hashToken(token))
  if (row === null || row === undefined) return null
  if (new Date(row.expires_at).getTime() <= now.getTime()) {
    await store.deleteSession(row.token_hash)
    return null
  }
  return row
}

/** Simple in-memory throttle. Cloudflare rate-limiting rules cover the rest. */
const attempts = new Map()

export function allowAttempt(ip, { limit = 10, windowMs = 10 * 60 * 1000, now = Date.now() } = {}) {
  const key = String(ip ?? 'unknown')
  const row = attempts.get(key)
  if (row === undefined || now - row.start >= windowMs) {
    attempts.set(key, { start: now, count: 1 })
    return true
  }
  if (row.count >= limit) return false
  row.count += 1
  return true
}

/** Test hook. */
export function resetAttempts() {
  attempts.clear()
}
