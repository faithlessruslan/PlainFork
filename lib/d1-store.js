/**
 * D1-backed implementation of the access store.
 */

/** @param {D1Database} db */
export function createStore(db) {
  return {
    async findKey(hash) {
      return db
        .prepare(
          'SELECT id, plan, monthly_limit, revoked_at, last_used_at FROM api_keys WHERE key_hash = ?',
        )
        .bind(hash)
        .first()
    },
    async getUsage(keyId, month) {
      const row = await db
        .prepare('SELECT count FROM usage WHERE key_id = ? AND month = ?')
        .bind(keyId, month)
        .first()
      return row === null || row === undefined ? 0 : Number(row.count) || 0
    },
    async recordUse(keyId, month) {
      await db
        .prepare(
          'INSERT INTO usage (key_id, month, count) VALUES (?, ?, 1) ON CONFLICT(key_id, month) DO UPDATE SET count = count + 1',
        )
        .bind(keyId, month)
        .run()
    },
    async createKey(row) {
      await db
        .prepare(
          'INSERT INTO api_keys (id, key_hash, email, plan, monthly_limit, created_at, stripe_customer_id, stripe_subscription_id, checkout_session_id, user_id, name, key_hint, last_used_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(
          row.id,
          row.keyHash,
          row.email,
          row.plan,
          row.monthlyLimit,
          row.createdAt,
          row.stripeCustomerId ?? null,
          row.stripeSubscriptionId ?? null,
          row.checkoutSessionId ?? null,
          row.userId ?? null,
          row.name ?? null,
          row.keyHint ?? null,
          row.lastUsedAt ?? null,
        )
        .run()
    },
    async findKeyByEmail(email) {
      return db
        .prepare(
          'SELECT id, email, plan FROM api_keys WHERE lower(email) = ? ORDER BY created_at DESC LIMIT 1',
        )
        .bind(String(email ?? '').toLowerCase())
        .first()
    },
    async findKeyBySession(sessionId) {
      return db
        .prepare('SELECT id, email, plan FROM api_keys WHERE checkout_session_id = ?')
        .bind(sessionId)
        .first()
    },
    async findKeyBySubscription(subscriptionId) {
      return db
        .prepare('SELECT id, email, plan FROM api_keys WHERE stripe_subscription_id = ?')
        .bind(subscriptionId)
        .first()
    },
    async updatePlan(keyId, plan, monthlyLimit) {
      await db
        .prepare('UPDATE api_keys SET plan = ?, monthly_limit = ? WHERE id = ?')
        .bind(plan, monthlyLimit, keyId)
        .run()
    },
    async findKeyById(keyId) {
      return db
        .prepare('SELECT id, plan, monthly_limit, revoked_at FROM api_keys WHERE id = ?')
        .bind(keyId)
        .first()
    },
    async createClient(row) {
      await db
        .prepare(
          'INSERT INTO oauth_clients (client_id, client_name, redirect_uris, created_at) VALUES (?, ?, ?, ?)',
        )
        .bind(row.clientId, row.clientName, JSON.stringify(row.redirectUris), row.createdAt)
        .run()
    },
    async findClient(clientId) {
      const row = await db
        .prepare(
          'SELECT client_id, client_name, redirect_uris FROM oauth_clients WHERE client_id = ?',
        )
        .bind(clientId)
        .first()
      if (row === null || row === undefined) return null
      let redirectUris
      try {
        redirectUris = JSON.parse(row.redirect_uris)
      } catch {
        redirectUris = []
      }
      return { clientId: row.client_id, clientName: row.client_name, redirectUris }
    },
    async createCode(row) {
      await db
        .prepare(
          'INSERT INTO oauth_codes (code_hash, client_id, key_id, redirect_uri, code_challenge, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(
          row.codeHash,
          row.clientId,
          row.keyId,
          row.redirectUri,
          row.codeChallenge,
          row.expiresAt,
        )
        .run()
    },
    async findCode(codeHash) {
      return db
        .prepare(
          'SELECT code_hash, client_id, key_id, redirect_uri, code_challenge, expires_at, used_at FROM oauth_codes WHERE code_hash = ?',
        )
        .bind(codeHash)
        .first()
    },
    async markCodeUsed(codeHash, usedAt) {
      await db
        .prepare('UPDATE oauth_codes SET used_at = ? WHERE code_hash = ?')
        .bind(usedAt, codeHash)
        .run()
    },
    async createToken(row) {
      await db
        .prepare(
          'INSERT INTO oauth_tokens (token_hash, refresh_hash, key_id, client_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(row.tokenHash, row.refreshHash, row.keyId, row.clientId, row.createdAt, row.expiresAt)
        .run()
    },
    async findToken(tokenHash) {
      return db
        .prepare(
          'SELECT token_hash, key_id, client_id, expires_at FROM oauth_tokens WHERE token_hash = ?',
        )
        .bind(tokenHash)
        .first()
    },
    async findTokenByRefresh(refreshHash) {
      return db
        .prepare(
          'SELECT token_hash, key_id, client_id, expires_at FROM oauth_tokens WHERE refresh_hash = ?',
        )
        .bind(refreshHash)
        .first()
    },
    async deleteToken(tokenHash) {
      await db.prepare('DELETE FROM oauth_tokens WHERE token_hash = ?').bind(tokenHash).run()
    },
    async hasEvent(eventId) {
      const row = await db
        .prepare('SELECT id FROM stripe_events WHERE id = ?')
        .bind(eventId)
        .first()
      return row !== null && row !== undefined
    },
    async recordEvent(eventId, type, createdAt) {
      await db
        .prepare('INSERT OR IGNORE INTO stripe_events (id, type, created_at) VALUES (?, ?, ?)')
        .bind(eventId, type, createdAt)
        .run()
    },

    // Accounts and sessions.

    async findUserByEmail(email) {
      return db
        .prepare('SELECT id, email, name, created_at FROM users WHERE email = ?')
        .bind(String(email ?? '').toLowerCase())
        .first()
    },
    async findUserById(id) {
      return db
        .prepare('SELECT id, email, name, created_at FROM users WHERE id = ?')
        .bind(id)
        .first()
    },
    async createUser(row) {
      await db
        .prepare(
          'INSERT INTO users (id, email, email_verified_at, name, created_at) VALUES (?, ?, ?, ?, ?)',
        )
        .bind(row.id, row.email, row.emailVerifiedAt ?? null, row.name ?? null, row.createdAt)
        .run()
    },
    async createLoginToken(row) {
      await db
        .prepare(
          'INSERT INTO login_tokens (token_hash, email, created_at, expires_at, used_at) VALUES (?, ?, ?, ?, NULL)',
        )
        .bind(row.tokenHash, row.email, row.createdAt, row.expiresAt)
        .run()
    },
    async findLoginToken(tokenHash) {
      return db
        .prepare(
          'SELECT token_hash, email, created_at, expires_at, used_at FROM login_tokens WHERE token_hash = ?',
        )
        .bind(tokenHash)
        .first()
    },
    async markLoginTokenUsed(tokenHash, usedAt) {
      const result = await db
        .prepare('UPDATE login_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL')
        .bind(usedAt, tokenHash)
        .run()
      return Number(result?.meta?.changes ?? 0)
    },
    async createSession(row) {
      await db
        .prepare(
          'INSERT INTO sessions (token_hash, user_id, created_at, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(
          row.tokenHash,
          row.userId,
          row.createdAt,
          row.expiresAt,
          row.ip ?? null,
          row.userAgent ?? null,
        )
        .run()
    },
    async findSession(tokenHash) {
      return db
        .prepare(
          'SELECT s.token_hash, s.user_id, s.expires_at, u.email, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?',
        )
        .bind(tokenHash)
        .first()
    },
    async deleteSession(tokenHash) {
      await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run()
    },
    async deleteUserSessions(userId) {
      await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId).run()
    },
    async listKeysByUser(userId) {
      const result = await db
        .prepare(
          'SELECT id, name, email, plan, monthly_limit, created_at, last_used_at, revoked_at FROM api_keys WHERE user_id = ? ORDER BY created_at DESC',
        )
        .bind(userId)
        .all()
      return result?.results ?? []
    },
    async revokeKey(keyId, userId) {
      await db
        .prepare('UPDATE api_keys SET revoked_at = ? WHERE id = ? AND user_id = ?')
        .bind(new Date().toISOString(), keyId, userId)
        .run()
    },
    async touchKey(keyId) {
      await db
        .prepare('UPDATE api_keys SET last_used_at = ? WHERE id = ?')
        .bind(new Date().toISOString(), keyId)
        .run()
    },
    async recordAudit(row) {
      await db
        .prepare('INSERT INTO audit_events (id, user_id, action, at) VALUES (?, ?, ?, ?)')
        .bind(row.id, row.userId ?? null, row.action, row.at)
        .run()
    },
  }
}
