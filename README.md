# essay-guard

Hosted prose checker and MCP server. It checks writing against fifteen
dull-writing tics, returns evidence quotes, and gives the model a rewrite rule.

The checker engine is copied from `dsh-tics-guard`. Hosted checks use
deterministic rules only: no model runs on the server, so a check costs no
tokens and returns in milliseconds.

## Routes

| Route | Method | Job |
|---|---|---|
| `/health` | GET | Returns `ok` |
| `/` | GET | Service info and route list |
| `/v1/tics` | GET | The catalog as JSON |
| `/v1/check` | POST | Text in, verdict out |
| `/mcp` | POST | MCP JSON-RPC for agents |

```bash
curl -X POST localhost:8080/v1/check \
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
server/app.mjs       routes and request guards
server/index.mjs     starts the listener
lib/                 checker engine
test/                node:test suite
Dockerfile           image used by Fly
.github/workflows/   CI runs node --test
```

## Run locally

```bash
npm start
curl localhost:8080/health
```

`PORT` sets the port. Default is 8080.

## Test

```bash
node --test
```

## Secrets

Never commit real keys. `.env` and every `.env.*` file are ignored, except
`.env.example`. Local values go in `.env`; deployed values go in
`fly secrets set`.

## Status

Milestone 3 done: check, catalog, and MCP routes, request guards, 19 tests,
green CI.
