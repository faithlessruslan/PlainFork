/**
 * D1-backed implementation of the access store.
 */

/** @param {D1Database} db */
export function createStore(db) {
  return {
    async findKey(hash) {
      return db.prepare('SELECT id, plan, monthly_limit, revoked_at FROM api_keys WHERE key_hash = ?')
        .bind(hash)
        .first()
    },
    async getUsage(keyId, month) {
      const row = await db.prepare('SELECT count FROM usage WHERE key_id = ? AND month = ?')
        .bind(keyId, month)
        .first()
      return row === null || row === undefined ? 0 : Number(row.count) || 0
    },
    async recordUse(keyId, month) {
      await db.prepare(
        'INSERT INTO usage (key_id, month, count) VALUES (?, ?, 1) ON CONFLICT(key_id, month) DO UPDATE SET count = count + 1',
      ).bind(keyId, month).run()
    },
    async createKey(row) {
      await db.prepare(
        'INSERT INTO api_keys (id, key_hash, email, plan, monthly_limit, created_at, stripe_customer_id, stripe_subscription_id, checkout_session_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).bind(
        row.id,
        row.keyHash,
        row.email,
        row.plan,
        row.monthlyLimit,
        row.createdAt,
        row.stripeCustomerId,
        row.stripeSubscriptionId,
        row.checkoutSessionId,
      ).run()
    },
    async findKeyByEmail(email) {
      return db.prepare('SELECT id, email, plan FROM api_keys WHERE lower(email) = ? ORDER BY created_at DESC LIMIT 1')
        .bind(String(email ?? '').toLowerCase())
        .first()
    },
    async findKeyBySession(sessionId) {
      return db.prepare('SELECT id, email, plan FROM api_keys WHERE checkout_session_id = ?')
        .bind(sessionId)
        .first()
    },
    async findKeyBySubscription(subscriptionId) {
      return db.prepare('SELECT id, email, plan FROM api_keys WHERE stripe_subscription_id = ?')
        .bind(subscriptionId)
        .first()
    },
    async updatePlan(keyId, plan, monthlyLimit) {
      await db.prepare('UPDATE api_keys SET plan = ?, monthly_limit = ? WHERE id = ?')
        .bind(plan, monthlyLimit, keyId)
        .run()
    },
    async findKeyById(keyId) {
      return db.prepare('SELECT id, plan, monthly_limit, revoked_at FROM api_keys WHERE id = ?')
        .bind(keyId)
        .first()
    },
    async createClient(row) {
      await db.prepare('INSERT INTO oauth_clients (client_id, client_name, redirect_uris, created_at) VALUES (?, ?, ?, ?)')
        .bind(row.clientId, row.clientName, JSON.stringify(row.redirectUris), row.createdAt)
        .run()
    },
    async findClient(clientId) {
      const row = await db.prepare('SELECT client_id, client_name, redirect_uris FROM oauth_clients WHERE client_id = ?')
        .bind(clientId)
        .first()
      if (row === null || row === undefined) return null
      let redirectUris = []
      try {
        redirectUris = JSON.parse(row.redirect_uris)
      } catch {
        redirectUris = []
      }
      return { clientId: row.client_id, clientName: row.client_name, redirectUris }
    },
    async createCode(row) {
      await db.prepare('INSERT INTO oauth_codes (code_hash, client_id, key_id, redirect_uri, code_challenge, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(row.codeHash, row.clientId, row.keyId, row.redirectUri, row.codeChallenge, row.expiresAt)
        .run()
    },
    async findCode(codeHash) {
      return db.prepare('SELECT code_hash, client_id, key_id, redirect_uri, code_challenge, expires_at, used_at FROM oauth_codes WHERE code_hash = ?')
        .bind(codeHash)
        .first()
    },
    async markCodeUsed(codeHash, usedAt) {
      await db.prepare('UPDATE oauth_codes SET used_at = ? WHERE code_hash = ?').bind(usedAt, codeHash).run()
    },
    async createToken(row) {
      await db.prepare('INSERT INTO oauth_tokens (token_hash, refresh_hash, key_id, client_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(row.tokenHash, row.refreshHash, row.keyId, row.clientId, row.createdAt, row.expiresAt)
        .run()
    },
    async findToken(tokenHash) {
      return db.prepare('SELECT token_hash, key_id, client_id, expires_at FROM oauth_tokens WHERE token_hash = ?')
        .bind(tokenHash)
        .first()
    },
    async findTokenByRefresh(refreshHash) {
      return db.prepare('SELECT token_hash, key_id, client_id, expires_at FROM oauth_tokens WHERE refresh_hash = ?')
        .bind(refreshHash)
        .first()
    },
    async deleteToken(tokenHash) {
      await db.prepare('DELETE FROM oauth_tokens WHERE token_hash = ?').bind(tokenHash).run()
    },
    async hasEvent(eventId) {
      const row = await db.prepare('SELECT id FROM stripe_events WHERE id = ?').bind(eventId).first()
      return row !== null && row !== undefined
    },
    async recordEvent(eventId, type, createdAt) {
      await db.prepare('INSERT OR IGNORE INTO stripe_events (id, type, created_at) VALUES (?, ?, ?)')
        .bind(eventId, type, createdAt)
        .run()
    },
  }
}
