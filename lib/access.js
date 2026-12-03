/**
 * Key check and quota check for the hosted API.
 *
 * The store is injected so this code stays testable without a real database.
 * A store has three methods:
 *   findKey(hash) -> { id, plan, monthly_limit, revoked_at } or null
 *   getUsage(keyId, month) -> number
 *   recordUse(keyId, month) -> void
 */

import { hashKey, monthStamp, parseBearer, secondsUntilReset } from './keys.js'

/** The RFC 9728 challenge, so a client can find the OAuth metadata. */
function authChallenge(request) {
  const origin = new URL(request.url).origin
  return `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource"`
}

/**
 * @param {Request} request
 * @param {object} store
 * @param {Date} [now]
 * @returns {Promise<{ok: true, key: object, month: string, used: number,
 *   limit: number} |
 *   {ok: false, status: number, body: object, headers: object}>}
 */
export async function authorize(request, store, now = new Date()) {
  const token = parseBearer(request.headers.get('authorization'))
  if (token === null) {
    return {
      ok: false,
      status: 401,
      body: { error: { code: 'missing_key', message: 'Send Authorization: Bearer <key>.' } },
      headers: { 'www-authenticate': authChallenge(request) },
    }
  }
  const hash = await hashKey(token)
  let key
  if (token.startsWith('oat_')) {
    const issued = await store.findToken(hash)
    if (issued === null || issued === undefined) {
      return {
        ok: false,
        status: 401,
        body: { error: { code: 'invalid_token', message: 'That access token is not valid.' } },
        headers: { 'www-authenticate': authChallenge(request) },
      }
    }
    if (Number(issued.expires_at) * 1000 < now.getTime()) {
      return {
        ok: false,
        status: 401,
        body: { error: { code: 'expired_token', message: 'That access token expired.' } },
        headers: { 'www-authenticate': authChallenge(request) },
      }
    }
    key = await store.findKeyById(issued.key_id)
  } else {
    key = await store.findKey(hash)
  }
  if (key === null || key === undefined || key.revoked_at != null) {
    return {
      ok: false,
      status: 401,
      body: { error: { code: 'invalid_key', message: 'That API key is not valid.' } },
      headers: { 'www-authenticate': authChallenge(request) },
    }
  }
  const month = monthStamp(now)
  const used = await store.getUsage(key.id, month)
  const limit = Number.isFinite(key.monthly_limit) ? key.monthly_limit : 1000
  if (used >= limit) {
    return {
      ok: false,
      status: 429,
      body: {
        error: {
          code: 'quota_exceeded',
          message: `This key used all ${limit} calls for ${month}.`,
        },
      },
      headers: {
        'retry-after': String(secondsUntilReset(now)),
        'x-quota-limit': String(limit),
        'x-quota-remaining': '0',
      },
    }
  }
  return { ok: true, key, month, used, limit }
}

/**
 * Count one successful call. Called only when the route handled the request.
 * @param {object} store
 * @param {string} keyId
 * @param {string} month
 */
export async function recordCall(store, keyId, month) {
  await store.recordUse(keyId, month)
}

/**
 * Headers that tell a client where it stands against the quota.
 * @param {{limit: number, used: number}} input
 */
export function quotaHeaders({ limit, used }) {
  return {
    'x-quota-limit': String(limit),
    'x-quota-remaining': String(Math.max(0, limit - used)),
  }
}
