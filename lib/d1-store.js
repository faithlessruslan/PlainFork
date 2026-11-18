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
  }
}
