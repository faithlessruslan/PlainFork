# essay-guard

Hosted prose checker and MCP server. It checks writing against fifteen
dull-writing tics, returns evidence quotes, and gives the model a rewrite rule.

Runs on Cloudflare Workers. Hosted checks use deterministic rules only: no
model, no token cost, a few milliseconds per check.

## Routes

| Route | Method | Auth | Job |
|---|---|---|---|
| `/health` | GET | none | Returns `ok` |
| `/` | GET | none | Service info and route list |
| `/v1/tics` | GET | none | The catalog as JSON |
| `/v1/check` | POST | Bearer key | Text in, verdict out |
| `/mcp` | POST | Bearer key | MCP JSON-RPC for agents |
| `/pricing` | GET | none | The two plans and Stripe checkout links |
| `/welcome` | GET | none | Mints a key from a paid checkout (session_id) |
| `/stripe/webhook` | POST | signature | Subscription updates and cancellations |
| `/` | GET | none | Landing page |
| `/docs` | GET | none | API docs |
| `/privacy` | GET | none | Privacy policy |
| `/terms` | GET | none | Terms |
| `/api` | GET | none | Service info as JSON |
| `/status` | GET | none | Component status page |
| `/status.json` | GET | none | Status as JSON, for uptime monitors |
| `/demo` | GET | none | Public demo page |
| `/demo/check` | POST | none | Demo check, 2,000 character cap |
| `/signup` | GET | none | Free key form |
| `/signup` | POST | none | Mints a free key and emails it |
| `/.well-known/oauth-protected-resource` | GET | none | OAuth resource metadata |
| `/.well-known/oauth-authorization-server` | GET | none | OAuth server metadata |
| `/oauth/register` | POST | none | Dynamic client registration |
| `/oauth/authorize` | GET, POST | key in form | Consent page and code issue |
| `/oauth/token` | POST | none | PKCE code exchange and refresh |

```bash
curl -X POST https://api.plainfork.com/v1/check \
  -H 'content-type: application/json' \
  -H "Authorization: Bearer $ESSAY_GUARD_KEY" \
  -d '{"text":"The system usually caches a copy for the next request."}'
```

The reply has `flag`, `tics`, `names`, `evidence`, `fix`, `message`, `reading`,
`source`, `guide`, and `ms`.

## Auth and quotas

Every check and MCP call needs `Authorization: Bearer tg_live_...`.

Keys are minted from the command line and printed once. Only the SHA-256 hash
is stored in D1.

```bash
node scripts/new-key.mjs you@example.com            # free: 1,000 calls a month
node scripts/new-key.mjs you@example.com starter    # 50,000 calls a month
node scripts/new-key.mjs you@example.com team       # 500,000 calls a month
```

Responses carry `x-quota-limit` and `x-quota-remaining`. When the month is used
up: 429 `quota_exceeded` with `Retry-After`. A missing key is 401 `missing_key`;
a wrong or revoked key is 401 `invalid_key`.

## Payments

Stripe test mode is wired:

- Starter: $19 a month, 50,000 calls.
- Team: $99 a month, 500,000 calls.
- `/pricing` links to Stripe Payment Links.
- After payment, Stripe redirects to `/welcome?session_id=...`. That route
  fetches the session, mints one key, shows it once, and emails it.
- The webhook also mints and emails the key if the buyer closes the page
  before it loads. The checkout session id is unique, so only one key exists
  per purchase.
- The webhook (`/stripe/webhook`) downgrades a key to free when its
  subscription is cancelled or unpaid.
- Webhook signatures are checked with HMAC-SHA256.

Secrets live in the Worker, not the repo:

```bash
wrangler secret put STRIPE_SECRET_KEY
wrangler secret put STRIPE_WEBHOOK_SECRET
wrangler secret put RESEND_API_KEY
```

Email is sent through Resend from `hello@plainfork.com`. The sending domain is
verified. `EMAIL_FROM` is a plain var in `wrangler.toml`.

## Free signup

`https://plainfork.com/signup` mints a free key (1,000 calls a month) and
emails it. One key per email address. `SIGNUP_OPEN = "false"` closes the form.
No payment is involved, so this works while Stripe stays in test mode.

## Checkout gating

`CHECKOUT_LIVE` in `wrangler.toml` controls the Start buttons. It is `false`
until Stripe live mode is ready, so the pricing table shows `Coming soon` and
no visitor can reach the test checkout. Flip it to `true` when the live links
are in place.

## OAuth for MCP connectors

MCP clients that support OAuth add `https://api.plainfork.com/mcp` by URL.
The flow is dynamic registration, consent with an API key, PKCE S256 code
exchange, then opaque bearer tokens.

- Access tokens live 30 days; refresh tokens live 90 days. Both are stored as
  SHA-256 hashes.
- `/mcp` and `/v1/check` accept either a key (`tg_live_...`) or an access
  token (`oat_...`).
- Codes live 10 minutes and are single use.
- Registration is open, which is normal for MCP. The consent page requires a
  valid key and shows the client name and redirect host.

```bash
curl https://api.plainfork.com/.well-known/oauth-authorization-server
```

## Demo

`https://plainfork.com/demo` checks a short text with no key. It uses the same
engine and caps text at 2,000 characters. Good for showing the product before
anyone signs up.

## Billing

A Stripe billing portal configuration exists (`bpc_1UdGvAJogiFGbGCtOg2noldV`)
with cancellation, invoice history, email update, and payment method update.
Customers change plans by emailing `hello@plainfork.com`; the page at
`/billing` says so.

To create a portal session for a customer (support task):

```bash
curl https://api.stripe.com/v1/billing_portal/sessions   -u "$STRIPE_SECRET:"   -d "customer=cus_..."   -d "configuration=bpc_1UdGvAJogiFGbGCtOg2noldV"
```

## Live mode

Stripe reports `charges_enabled: false` and `details_submitted: false`, so the
account is still test-only. Activation needs business details, a bank account,
and tax settings in the Stripe dashboard. Then follow
[docs/LAUNCH.md](docs/LAUNCH.md).

## Launch kit

Marketing and distribution work is broken into numbered steps with a starter
prompt for each new chat. See [docs/LAUNCH-KIT.md](docs/LAUNCH-KIT.md).

## Status and safety

- `/status` and `/status.json` report API, database, email, and payments.
  Status is `operational` or `degraded`; degraded JSON returns 503.
- Point an uptime monitor (Better Stack, free tier) at
  `https://api.plainfork.com/status.json` and alert when it is not 200.
- HTML responses send `x-content-type-options: nosniff`,
  `referrer-policy: no-referrer`, `x-frame-options: DENY`, and HSTS.
- Request bodies and checked text are never logged. Only errors, status
  codes, ids, sizes, and timings.
- Backup and restore, tested:

```bash
npx wrangler@3.114.0 d1 export essay-guard --remote --output backup.sql
sqlite3 restore.db < backup.sql
```

Store backups outside the repo. The last restore test matched row counts for
`api_keys`, `usage`, and `stripe_events`.
- Load test on 2026-11-18: 40 health calls, 40/40 200, p50 29 ms, p95 155 ms;
  10 checks, 10/10 200, p50 140 ms, p95 250 ms.

## Limits

- Text up to 20,000 characters. Longer returns 413 `text_too_large`.
- Body up to 1 MB.
- Wrong content type returns 415. Broken JSON returns 400.
- Unknown route returns 404. Wrong method returns 405 with `Allow`.
- Every response carries an `x-request-id` header.

## Layout

```
server/worker.mjs      Worker entry: routes and request guards
lib/check.js           rules-only checker
lib/keys.js            key generation, hashing, month helpers
lib/access.js          key and quota checks
lib/d1-store.js        D1 implementation of the access store
db/schema.sql          keys and usage tables
db/migrations/         Stripe columns, event table, OAuth tables
lib/stripe.js          webhook signature check and REST client
lib/email.js           key email through Resend
lib/oauth.js           OAuth metadata, PKCE, token helpers
server/oauth.mjs       register, authorize, token endpoints
lib/mint.js            mints a key for a paid checkout
lib/site.js            landing, docs, privacy, terms, welcome HTML
lib/mcp-protocol.js    transport-free MCP handling
lib/tics.js            the fifteen-tic catalog
lib/detect.js          regex scanner
lib/verdict.js         deterministic verdict merge
lib/readability.js     Flesch-Kincaid grade
lib/essay.js           essay brief text
lib/policy.js          rewrite message builder
test/                  node:test suite, no account needed
wrangler.toml          Worker config, D1 binding
scripts/new-key.mjs    mints one key and prints it once
```

## Run locally

```bash
node --test          # tests, no account needed
npx wrangler dev     # local Worker on the workerd runtime
```

## Live

- https://api.plainfork.com
- https://essay-guard.faithlessruslan.workers.dev

```bash
curl https://api.plainfork.com/health
curl -X POST https://api.plainfork.com/v1/check \
  -H 'content-type: application/json' \
  -d '{"text":"The system usually caches a copy for the next request."}'
```

## Connect an agent

```bash
claude mcp add --transport http essay-guard https://api.plainfork.com/mcp \
  -H "Authorization: Bearer $ESSAY_GUARD_KEY"
```

The MCP endpoint is one URL with one header. No local process.

## Deploy

```bash
npm run deploy
```

First-time database setup:

```bash
npx wrangler@3.114.0 d1 create essay-guard
npx wrangler@3.114.0 d1 execute essay-guard --remote --file=db/schema.sql
```

Wrangler is pinned to `3.114.0` in `package.json`. The current 4.x release
fails during deploy with a bad API path (`/workers/workers/...`). Upgrade the
pin after that is fixed upstream.

Custom domain: `wrangler.toml` has the `routes` line for `api.plainfork.com`
with `custom_domain = true`. Workers creates the DNS record and certificate
because the zone is already on this account.

## Plans and limits

- Free plan: 100,000 requests a day, 10 ms CPU per request.
- Paid plan: $5 a month, 30 s CPU, 10 million requests.
- A 20k-character check may exceed the 10 ms CPU limit. Start free and watch
  the Worker CPU time in the dashboard. Move to paid if requests fail.

## Secrets

Never commit real keys. `.env` and every `.env.*` file are ignored, except
`.env.example`. On Workers, secrets go in `wrangler secret put NAME`.

## Launch kit

Marketing and distribution work is broken into numbered steps with a starter
prompt for each new chat. See [docs/LAUNCH-KIT.md](docs/LAUNCH-KIT.md).

## Status

Deployed on Cloudflare Workers. `plainfork.com` serves the site and
`api.plainfork.com` serves the API.
Keys and quotas run on D1. Stripe test-mode checkout, key minting, subscription
webhooks, and email delivery are wired and verified end to end: a test purchase
minted a Starter key, cancelling the subscription downgraded it to free, and a
signed webhook minted a key and sent the email once (duplicates are ignored).
45 tests, green CI.

Next: launch. Status page, security headers, backups, load test, billing page, public demo,
free signup, and OAuth for MCP connectors are done. 68 tests, green CI.
Remaining: Stripe live-mode activation and launch. See
[docs/LAUNCH.md](docs/LAUNCH.md).
