/**
 * Mint one API key for a paid checkout. The plaintext key is returned to the
 * caller and never stored; only its hash reaches D1.
 */

import { PLANS, generateKey, hashKey } from './keys.js'

export async function mintKeyForSession(
  store,
  {
    email,
    plan,
    monthlyLimit,
    userId = null,
    name = null,
    stripeCustomerId = null,
    stripeSubscriptionId = null,
    checkoutSessionId = null,
    now = new Date(),
  },
) {
  const key = generateKey()
  const keyHash = await hashKey(key)
  const limit = Number.isFinite(monthlyLimit)
    ? monthlyLimit
    : (PLANS[plan]?.limit ?? PLANS.free.limit)
  await store.createKey({
    id: crypto.randomUUID(),
    keyHash,
    email: String(email ?? ''),
    plan: String(plan ?? 'free'),
    monthlyLimit: limit,
    createdAt: now.toISOString(),
    userId,
    name,
    keyHint: key.slice(-4),
    stripeCustomerId,
    stripeSubscriptionId,
    checkoutSessionId,
  })
  return key
}
