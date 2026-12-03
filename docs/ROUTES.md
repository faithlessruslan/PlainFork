# Routes and limits

Reference detail for the Worker. The README keeps the parts most people need.

## Routes

| Route | Method | Auth | Job |
|---|---|---|---|
| `/health` | GET | none | Returns `ok` |
| `/` | GET | none | Service info and route list |
| `/v1/tics` | GET | none | The catalog as JSON |
| `/v1/check` | POST | Bearer key | Text in, verdict out |
| `/mcp` | POST | Bearer key | MCP JSON-RPC for agents |
| `/pricing` | GET | none | The plans and checkout links |
| `/welcome` | GET | none | Mints a key from a checkout (session_id) |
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
| `/signup` | GET | none | Account form (same page as `/login`) |
| `/signup` | POST | none | Sends a magic link to a first-time user |
| `/login` | GET | none | Email form, or redirect to `/account` |
| `/login` | POST | none | Sends a magic link |
| `/auth/verify` | GET | token | Consumes the link, sets the session cookie |
| `/account` | GET | session | Email, plan, usage, and key list |
| `/account/keys` | POST | session | Creates a key and shows it once |
| `/account/keys/rotate` | POST | session | Revokes active keys and mints one |
| `/account/keys/revoke` | POST | session | Revokes one key |
| `/logout` | POST | session | Ends this session |
| `/logout-all` | POST | session | Ends every session for the user |
| `/.well-known/oauth-protected-resource` | GET | none | OAuth resource metadata |
| `/.well-known/oauth-authorization-server` | GET | none | OAuth server metadata |
| `/oauth/register` | POST | none | Dynamic client registration |
| `/oauth/authorize` | GET, POST | key in form | Consent page and code issue |
| `/oauth/token` | POST | none | PKCE code exchange and refresh |

## Check response

`/v1/check` returns `flag`, `tics`, `names`, `evidence`, `fix`, `message`,
`reading`, `source`, `guide`, and `ms`.

- `flag`: true when at least one tic matched.
- `names`: the tic names that matched.
- `evidence`: the sentences that triggered them.
- `fix`: the rewrite rule for the top tic.
- `message`: a ready-to-send rewrite instruction for a model.
- `reading`: Flesch-Kincaid grade, target, tolerance, word and sentence counts.

## Auth and quota errors

Every check and MCP call needs `Authorization: Bearer tg_live_...`. Keys are
minted from the command line or from the account page and printed once. Only the
SHA-256 hash is stored in D1.

```bash
node scripts/new-key.mjs you@example.com            # free tier
node scripts/new-key.mjs you@example.com starter    # 50,000 calls a month
node scripts/new-key.mjs you@example.com team       # 500,000 calls a month
```

Responses carry `x-quota-limit` and `x-quota-remaining`. When the month is used
up: 429 `quota_exceeded` with `Retry-After`. A missing key is 401 `missing_key`;
a wrong or revoked key is 401 `invalid_key`.

## Limits

- Text up to 20,000 characters. Longer returns 413 `text_too_large`.
- Body up to 1 MB.
- Wrong content type returns 415. Broken JSON returns 400.
- Unknown route returns 404. Wrong method returns 405 with `Allow`.
- Every response carries an `x-request-id` header.

## Status and safety

- `/status` and `/status.json` report API, database, email, and payments.
  Status is `operational` or `degraded`; degraded JSON returns 503.
- Point an uptime monitor (Better Stack, free tier) at
  `https://api.plainfork.com/status.json` and alert when it is not 200.
- HTML responses send `x-content-type-options: nosniff`,
  `referrer-policy: no-referrer`, `x-frame-options: DENY`, and HSTS.
- Request bodies and checked text are never logged. Only errors, status codes,
  ids, sizes, and timings.

## Backup and restore

Tested:

```bash
npx wrangler@3.114.0 d1 export essay-guard --remote --output backup.sql
sqlite3 restore.db < backup.sql
```

Store backups outside the repo. The last restore test matched row counts for
`api_keys`, `usage`, and `stripe_events`.

## Schema notes

The database was created with `schema.sql`, so it has no `d1_migrations` table.
Run migration files by path, not with `d1 migrations apply`, or the earlier
`ALTER TABLE` files run twice:

```bash
npx wrangler@4.170.0 d1 execute essay-guard --remote --file=db/migrations/004_accounts.sql
```
