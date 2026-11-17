# essay-guard

Hosted prose checker and MCP server. It checks writing against fifteen
dull-writing tics, returns evidence quotes, and gives the model a rewrite rule.

The checker engine is copied from `dsh-tics-guard`. This repo is the hosted
service: HTTP API, MCP endpoint, keys, and limits.

## Layout

```
server/app.mjs       HTTP app (health now; check, catalog, MCP next)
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

See `.env.example` for the names.

## Status

Milestone 2 done: repo, checker engine, `/health`, tests, Dockerfile, and a CI
config in `ci/test.yml`. CI activation waits on a GitHub token with the
`workflow` scope.
