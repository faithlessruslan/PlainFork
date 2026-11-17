# essay-guard

Hosted prose checker and MCP server. It checks writing against fifteen
dull-writing tics, returns evidence, and gives the model a rewrite rule.

The checker engine starts as a copy of `dsh-tics-guard`. This repo is the
hosted service: HTTP API, MCP endpoint, keys, and usage limits.

## Layout

```
server/     HTTP service (to be added)
lib/        checker engine (copied from dsh-tics-guard)
.github/    CI
```

## Secrets

Never commit real keys. `.env` is ignored. Local values go in `.env`; deployed
values go in `fly secrets set`.

See `.env.example` for the names.

## Status

Milestone 2: repository created. Service code not added yet.
