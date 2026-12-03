/**
 * OAuth 2.1 endpoints for MCP clients.
 *
 * Flow: dynamic registration, authorize with an existing API key, PKCE code
 * exchange, then bearer access tokens that the MCP route accepts.
 */

import { createStore } from '../lib/d1-store.js'
import { hashKey } from '../lib/keys.js'
import {
  ACCESS_TTL_SECONDS,
  CODE_TTL_SECONDS,
  REFRESH_TTL_SECONDS,
  SCOPE,
  authorizationServerMetadata,
  protectedResourceMetadata,
  randomToken,
  redirectAllowed,
  sha256Hex,
  verifyPkce,
} from '../lib/oauth.js'
import { htmlPage, oauthConsentPage } from '../lib/site.js'

const JSON_TYPE = 'application/json; charset=utf-8'
const NO_STORE = { 'cache-control': 'no-store', 'access-control-allow-origin': '*' }

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': JSON_TYPE, ...NO_STORE, ...extra },
  })
}

function oauthError(status, error, description) {
  return json({ error, error_description: description }, status)
}

function storeFor(env) {
  return env.STORE ?? createStore(env.DB)
}

async function readParams(request) {
  const type = request.headers.get('content-type') ?? ''
  if (type.includes('application/x-www-form-urlencoded')) {
    const body = await request.text()
    return Object.fromEntries(new URLSearchParams(body))
  }
  if (type.includes('application/json')) {
    const body = await request.json().catch(() => ({}))
    return body !== null && typeof body === 'object' ? body : {}
  }
  return Object.fromEntries(new URL(request.url).searchParams)
}

function errorPage(status, code) {
  return htmlPage(
    `
<h1>Authorize</h1>
<table>
<tr><th>Status</th><td>${code}</td></tr>
</table>`,
    status,
  )
}

/** Validate the authorize request. Returns the client or an error string. */
async function validateAuthorize(params, store) {
  if (typeof params.client_id !== 'string' || params.client_id === '') return 'invalid_client'
  const client = await store.findClient(params.client_id)
  if (client === null || client === undefined) return 'invalid_client'
  if (typeof params.redirect_uri !== 'string' || !redirectAllowed(client, params.redirect_uri))
    return 'invalid_redirect_uri'
  if (params.response_type !== 'code') return 'unsupported_response_type'
  if (params.code_challenge_method !== 'S256') return 'invalid_request'
  if (
    typeof params.code_challenge !== 'string' ||
    params.code_challenge.length < 43 ||
    params.code_challenge.length > 128
  )
    return 'invalid_request'
  return client
}

export async function handleRegister(request, env) {
  const body = await request.json().catch(() => null)
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return oauthError(400, 'invalid_client_metadata', 'Send JSON.')
  }
  const redirectUris = Array.isArray(body.redirect_uris) ? body.redirect_uris : []
  if (redirectUris.length === 0 || redirectUris.length > 5) {
    return oauthError(400, 'invalid_redirect_uri', 'Send one to five redirect URIs.')
  }
  for (const uri of redirectUris) {
    let parsed
    try {
      parsed = new URL(String(uri))
    } catch {
      return oauthError(400, 'invalid_redirect_uri', 'A redirect URI is not a URL.')
    }
    const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && local)) {
      return oauthError(400, 'invalid_redirect_uri', 'Redirect URIs must use https.')
    }
    if (parsed.hash !== '')
      return oauthError(400, 'invalid_redirect_uri', 'Redirect URIs cannot carry a fragment.')
  }
  const clientName =
    typeof body.client_name === 'string' && body.client_name.trim() !== ''
      ? body.client_name.trim().slice(0, 100)
      : 'MCP client'
  const clientId = randomToken('client_', 16)
  const store = storeFor(env)
  await store.createClient({
    clientId,
    clientName,
    redirectUris: redirectUris.map((uri) => String(uri)),
    createdAt: new Date().toISOString(),
  })
  return json(
    {
      client_id: clientId,
      client_name: clientName,
      redirect_uris: redirectUris,
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    },
    201,
  )
}

export async function handleAuthorizeGet(request, env) {
  const params = Object.fromEntries(new URL(request.url).searchParams)
  const store = storeFor(env)
  const client = await validateAuthorize(params, store)
  if (typeof client === 'string') return errorPage(400, client)
  return oauthConsentPage({
    clientName: client.clientName,
    redirectUri: params.redirect_uri,
    params: {
      client_id: params.client_id,
      redirect_uri: params.redirect_uri,
      response_type: params.response_type,
      code_challenge: params.code_challenge,
      code_challenge_method: params.code_challenge_method,
      state: params.state ?? '',
      scope: params.scope ?? SCOPE,
    },
  })
}

export async function handleAuthorizePost(request, env) {
  const params = await readParams(request)
  const store = storeFor(env)
  const client = await validateAuthorize(params, store)
  if (typeof client === 'string') return errorPage(400, client)
  const key = typeof params.key === 'string' ? params.key.trim() : ''
  if (key === '') return errorPage(400, 'missing_key')
  const keyRow = await store.findKey(await hashKey(key))
  if (keyRow === null || keyRow === undefined || keyRow.revoked_at != null)
    return errorPage(401, 'invalid_key')

  const code = randomToken('oac_')
  await store.createCode({
    codeHash: await sha256Hex(code),
    clientId: params.client_id,
    keyId: keyRow.id,
    redirectUri: params.redirect_uri,
    codeChallenge: params.code_challenge,
    expiresAt: Math.floor(Date.now() / 1000) + CODE_TTL_SECONDS,
  })
  const target = new URL(params.redirect_uri)
  target.searchParams.set('code', code)
  if (typeof params.state === 'string' && params.state !== '')
    target.searchParams.set('state', params.state)
  return new Response(null, { status: 302, headers: { location: target.toString(), ...NO_STORE } })
}

async function issueTokens(store, { keyId, clientId }) {
  const access = randomToken('oat_')
  const refresh = randomToken('oatr_')
  const now = Date.now()
  await store.createToken({
    tokenHash: await sha256Hex(access),
    refreshHash: await sha256Hex(refresh),
    keyId,
    clientId,
    createdAt: new Date(now).toISOString(),
    expiresAt: Math.floor(now / 1000) + ACCESS_TTL_SECONDS,
  })
  return {
    access_token: access,
    token_type: 'Bearer',
    expires_in: ACCESS_TTL_SECONDS,
    refresh_token: refresh,
    scope: SCOPE,
  }
}

export async function handleToken(request, env) {
  if (request.method !== 'POST') return oauthError(405, 'invalid_request', 'Use POST.')
  const params = await readParams(request)
  const store = storeFor(env)
  const grant = params.grant_type

  if (grant === 'authorization_code') {
    if (typeof params.code !== 'string' || params.code === '')
      return oauthError(400, 'invalid_request', 'Missing code.')
    const row = await store.findCode(await sha256Hex(params.code))
    if (row === null || row === undefined) return oauthError(400, 'invalid_grant', 'Unknown code.')
    if (row.used_at != null) return oauthError(400, 'invalid_grant', 'Code already used.')
    if (Number(row.expires_at) * 1000 < Date.now())
      return oauthError(400, 'invalid_grant', 'Code expired.')
    if (row.client_id !== params.client_id)
      return oauthError(400, 'invalid_grant', 'Client mismatch.')
    if (row.redirect_uri !== params.redirect_uri)
      return oauthError(400, 'invalid_grant', 'Redirect mismatch.')
    if (!(await verifyPkce(String(params.code_verifier ?? ''), row.code_challenge))) {
      return oauthError(400, 'invalid_grant', 'PKCE verification failed.')
    }
    const key = await store.findKeyById(row.key_id)
    if (key === null || key === undefined || key.revoked_at != null)
      return oauthError(400, 'invalid_grant', 'Key is not valid.')
    await store.markCodeUsed(row.code_hash, new Date().toISOString())
    const tokens = await issueTokens(store, { keyId: row.key_id, clientId: row.client_id })
    return json(tokens)
  }

  if (grant === 'refresh_token') {
    if (typeof params.refresh_token !== 'string' || params.refresh_token === '') {
      return oauthError(400, 'invalid_request', 'Missing refresh token.')
    }
    const row = await store.findTokenByRefresh(await sha256Hex(params.refresh_token))
    if (row === null || row === undefined)
      return oauthError(400, 'invalid_grant', 'Unknown refresh token.')
    const created = Date.parse(row.created_at ?? '')
    if (Number.isFinite(created) && Date.now() - created > REFRESH_TTL_SECONDS * 1000) {
      return oauthError(400, 'invalid_grant', 'Refresh token expired.')
    }
    if (row.client_id !== params.client_id)
      return oauthError(400, 'invalid_grant', 'Client mismatch.')
    const key = await store.findKeyById(row.key_id)
    if (key === null || key === undefined || key.revoked_at != null)
      return oauthError(400, 'invalid_grant', 'Key is not valid.')
    await store.deleteToken(row.token_hash)
    const tokens = await issueTokens(store, { keyId: row.key_id, clientId: row.client_id })
    return json(tokens)
  }

  return oauthError(400, 'unsupported_grant_type', 'Use authorization_code or refresh_token.')
}

export function metadataHandlers() {
  return {
    resource: () => json(protectedResourceMetadata()),
    server: () => json(authorizationServerMetadata()),
  }
}
