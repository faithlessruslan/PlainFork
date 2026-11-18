# essay-guard

Hosted prose checker and MCP server. It checks writing against fifteen
dull-writing tics, returns evidence quotes, and gives the model a rewrite rule.

Runs on Cloudflare Workers. Hosted checks use deterministic rules only: no
model, no token cost, a few milliseconds per check.

## Routes

| Route | Method | Job |
|---|---|---|
| `/health` | GET | Returns `ok` |
| `/` | GET | Service info and route list |
| `/v1/tics` | GET | The catalog as JSON |
| `/v1/check` | POST | Text in, verdict out |
| `/mcp` | POST | MCP JSON-RPC for agents |

```bash
curl -X POST https://api.plainfork.com/v1/check \
  -H 'content-type: application/json' \
  -d '{"text":"The system usually caches a copy for the next request."}'
```

The reply has `flag`, `tics`, `names`, `evidence`, `fix`, `message`, `reading`,
`source`, `guide`, and `ms`.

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
lib/mcp-protocol.js    transport-free MCP handling
lib/tics.js            the fifteen-tic catalog
lib/detect.js          regex scanner
lib/verdict.js         deterministic verdict merge
lib/readability.js     Flesch-Kincaid grade
lib/essay.js           essay brief text
lib/policy.js          rewrite message builder
test/                  node:test suite, no account needed
wrangler.toml          Worker config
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
claude mcp add --transport http essay-guard https://api.plainfork.com/mcp
```

The MCP endpoint is one URL. No local process, no API key yet.

## Deploy

```bash
npm run deploy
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

## Status

Deployed on Cloudflare Workers. Custom domain `api.plainfork.com` is live.
Routes, guards, MCP protocol, 19 tests, green CI. Next: API keys and limits
(Cloudflare D1).

The API is currently open and unauthenticated. Keys land in the next milestone.
