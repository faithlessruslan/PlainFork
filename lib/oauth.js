/**
 * Minimal OAuth 2.1 authorization server for the MCP endpoint.
 *
 * Clients register dynamically, users approve with an API key, and the server
 * issues opaque bearer tokens. PKCE S256 is required for the code exchange.
 */

import { hashKey } from './keys.js'

export const ISSUER = 'https://api.plainfork.com'
export const SCOPE = 'prose.check'
export const ACCESS_TTL_SECONDS = 60 * 60 * 24 * 30
export const REFRESH_TTL_SECONDS = 60 * 60 * 24 * 90
export const CODE_TTL_SECONDS = 600

function base64url(bytes) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Random opaque value with a readable prefix. */
export function randomToken(prefix, byteLength = 32) {
  const bytes = new Uint8Array(byteLength)
  crypto.getRandomValues(bytes)
  return `${prefix}${base64url(bytes)}`
}

/** SHA-256 hex of any string. */
export function sha256Hex(value) {
  return hashKey(value)
}

/** PKCE S256 verification. */
export async function verifyPkce(verifier, challenge) {
  if (typeof verifier !== 'string' || verifier.length < 43 || verifier.length > 128) return false
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return base64url(new Uint8Array(digest)) === challenge
}

/** Is this a valid registered redirect URI for the client? */
export function redirectAllowed(client, redirectUri) {
  return Array.isArray(client?.redirectUris) && client.redirectUris.includes(redirectUri)
}

/** Protected resource metadata for the MCP server. */
export function protectedResourceMetadata() {
  return {
    resource: `${ISSUER}/mcp`,
    authorization_servers: [ISSUER],
    scopes_supported: [SCOPE],
    bearer_methods_supported: ['header'],
  }
}

/** Authorization server metadata. */
export function authorizationServerMetadata() {
  return {
    issuer: ISSUER,
    authorization_endpoint: `${ISSUER}/oauth/authorize`,
    token_endpoint: `${ISSUER}/oauth/token`,
    registration_endpoint: `${ISSUER}/oauth/register`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    scopes_supported: [SCOPE],
  }
}
