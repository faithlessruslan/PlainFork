-- Stripe linkage. One key can be tied to a checkout session and a subscription.
ALTER TABLE api_keys ADD COLUMN stripe_customer_id TEXT;
ALTER TABLE api_keys ADD COLUMN stripe_subscription_id TEXT;
ALTER TABLE api_keys ADD COLUMN checkout_session_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_api_keys_session ON api_keys (checkout_session_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_api_keys_subscription ON api_keys (stripe_subscription_id);

-- Webhook idempotency.
CREATE TABLE IF NOT EXISTS stripe_events (
  id TEXT PRIMARY KEY,
  type TEXT,
  created_at TEXT NOT NULL
);
