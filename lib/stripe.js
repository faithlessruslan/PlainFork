/**
 * Stripe helpers that run on Workers: webhook signature checking and a tiny
 * REST client. No SDK, no Node built-ins.
 */

/** HMAC-SHA256 as hex. */
export async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message))
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

function equalHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/** Parse `t=...,v1=...` from the Stripe-Signature header. */
export function parseSignatureHeader(header) {
  const parsed = { t: null, v1: [] }
  for (const part of String(header ?? '').split(',')) {
    const [key, value] = part.split('=').map((piece) => String(piece ?? '').trim())
    if (key === 't') parsed.t = Number(value)
    if (key === 'v1' && value !== '') parsed.v1.push(value)
  }
  return parsed
}

/**
 * Verify a Stripe webhook the way the SDK does: HMAC of `timestamp.rawBody`,
 * with a tolerance window.
 */
export async function verifyWebhook({
  payload,
  header,
  secret,
  toleranceSeconds = 300,
  now = Date.now(),
}) {
  if (typeof secret !== 'string' || secret === '') return { ok: false, reason: 'missing secret' }
  const parsed = parseSignatureHeader(header)
  if (!Number.isFinite(parsed.t) || parsed.v1.length === 0)
    return { ok: false, reason: 'missing signature' }
  if (Math.abs(now / 1000 - parsed.t) > toleranceSeconds)
    return { ok: false, reason: 'timestamp outside tolerance' }
  const expected = await hmacHex(secret, `${parsed.t}.${payload}`)
  return parsed.v1.some((candidate) => equalHex(candidate, expected))
    ? { ok: true }
    : { ok: false, reason: 'bad signature' }
}

/** Call the Stripe REST API with a secret key. */
export async function stripeRequest({ secret, path, method = 'GET', body, fetchImpl = fetch }) {
  const init = {
    method,
    headers: {
      authorization: `Bearer ${secret}`,
      ...(body === undefined ? {} : { 'content-type': 'application/x-www-form-urlencoded' }),
    },
    ...(body === undefined ? {} : { body: new URLSearchParams(body).toString() }),
  }
  const response = await fetchImpl(`https://api.stripe.com/v1${path}`, init)
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data?.error?.message ?? `stripe request failed: ${response.status}`)
  }
  return data
}

/** Map a price id to a plan. Unknown prices mean no plan. */
export function planForPrice(env, priceId) {
  if (typeof priceId !== 'string' || priceId === '') return null
  if (priceId === env.STRIPE_PRICE_TEAM) return { plan: 'team', limit: 500000 }
  if (priceId === env.STRIPE_PRICE_STARTER) return { plan: 'starter', limit: 50000 }
  return null
}
