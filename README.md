<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/hero-dark.png">
  <img alt="PlainFork: make it plain. Sixteen rules, one pass, no model." src="docs/images/hero-light.png" width="880">
</picture>

&nbsp;

[![CI](https://img.shields.io/github/actions/workflow/status/faithlessruslan/PlainFork/ci.yml?branch=main&label=CI&style=for-the-badge&logo=github&color=2947FF)](https://github.com/faithlessruslan/PlainFork/actions/workflows/ci.yml)&nbsp;&nbsp;
[![License: MIT](https://img.shields.io/badge/license-MIT-0A0C10?style=for-the-badge)](LICENSE)&nbsp;&nbsp;
[![Node 22.19+](https://img.shields.io/badge/node-22.19%2B-D2F86B?style=for-the-badge&labelColor=0A0C10&logo=node.js&logoColor=white)](package.json)

</div>

---

&nbsp;

PlainFork reads a paragraph and names the dull pattern it found. It quotes the
line and returns a rule that fixes it. The answer comes from fixed rules, so the
same text always gets the same result, and a check costs a few milliseconds of
compute.

Writers and coding agents run it before sending a draft. The web app, the HTTP
API, and the MCP server all run on one Cloudflare Worker.

The checker on a flagged line and a clean one:

```
The system usually caches a copy for the next request.
-> flag: Redundant descriptor

The shared cache retains the most recent response for one hour. Each
subsequent request reads the stored copy instead of executing the database
query a second time.
-> clean, grade 8.0
```

Every reply carries a Flesch-Kincaid reading grade and a rewrite message that a
model can follow.

<p align="center">
  <img width="640" alt="A flagged draft and its plain rewrite in the PlainFork proof panel" src="docs/images/proof-card.png">
</p>

<p align="center"><sub>The proof panel: a flagged draft and the plain rewrite.</sub></p>

## The tools

| Tool        | Where                   | What it does                                          |
| ----------- | ----------------------- | ----------------------------------------------------- |
| Checker API | `POST /v1/check`        | Text in, tics and evidence quotes out, with a fix     |
| MCP server  | `POST /mcp`             | The checker as callable tools for an AI agent         |
| Tic catalog | `GET /v1/tics`          | The full list, with a definition and example for each |
| Demo        | `POST /demo/check`      | A check with no key, up to 2,000 characters           |
| Web app     | <https://plainfork.com> | Accounts, keys, and usage                             |

## Quick start

An account starts with an email at <https://plainfork.com/signup>. The link in
that email lives fifteen minutes and lands on an account page with a **Create
key** button. The key appears once. <https://plainfork.com/connect> turns it into
a copy-ready agent command. No card is involved.

A terminal check takes one curl:

```sh
export PLAINFORK_KEY=tg_live_your_key
curl -X POST https://api.plainfork.com/v1/check \
  -H "Authorization: Bearer $PLAINFORK_KEY" \
  -H 'content-type: application/json' \
  -d '{"text":"The system usually caches a copy for the next request."}'
```

The demo endpoint takes the same body, with no key:

```sh
curl -X POST https://api.plainfork.com/demo/check \
  -H 'content-type: application/json' \
  -d '{"text":"The system usually caches a copy for the next request."}'
```

A check reply carries these fields:

| Field           | Meaning                                                           |
| --------------- | ----------------------------------------------------------------- |
| `flag`          | true when at least one tic matched                                |
| `tics`, `names` | the machine ids and display names that matched                    |
| `evidence`      | the sentences that triggered each hit                             |
| `fix`           | the rewrite rule for the top tic                                  |
| `message`       | a ready-to-send rewrite instruction for a model                   |
| `reading`       | Flesch-Kincaid grade, target, tolerance, word and sentence counts |
| `ms`            | wall time spent in the checker                                    |

## Add it to an AI agent

The endpoint is one URL, `https://api.plainfork.com/mcp`, with one header,
`Authorization: Bearer tg_live_...`. Nothing runs on the local machine.

The server carries four tools:

| Tool                 | Job                                                                  |
| -------------------- | -------------------------------------------------------------------- |
| `check_prose`        | Checks a draft and returns the tics, quotes, fix, message, and grade |
| `get_style_contract` | The sixteen tics as prompt rules, to stop the shapes before writing  |
| `get_essay_brief`    | The draft, check, fix, send loop for essays                          |
| `list_tics`          | The whole catalog as JSON                                            |

### Claude Code

One command registers it:

```sh
export PLAINFORK_KEY=tg_live_your_key
claude mcp add --transport http plainfork https://api.plainfork.com/mcp \
  -H "Authorization: Bearer $PLAINFORK_KEY"
```

### Codex

Codex reads remote servers from `~/.codex/config.toml`. The
`bearer_token_env_var` field keeps the key out of that file. The variable goes
into the shell first:

```sh
export PLAINFORK_API_KEY=tg_live_your_key
codex mcp add plainfork --url https://api.plainfork.com/mcp \
  --bearer-token-env-var PLAINFORK_API_KEY
```

The same entry written by hand:

```toml
[mcp_servers.plainfork]
url = "https://api.plainfork.com/mcp"
bearer_token_env_var = "PLAINFORK_API_KEY"
```

`codex` then sees the server. A request such as "run check_prose on this
paragraph" exercises it.

### Cursor and VS Code

<https://plainfork.com/connect> takes a pasted key and offers **Add to Cursor**
and **Add to VS Code**. Any other client takes this JSON:

```json
{
  "mcpServers": {
    "plainfork": {
      "url": "https://api.plainfork.com/mcp",
      "headers": { "Authorization": "Bearer tg_live_your_key" }
    }
  }
}
```

### Claude web and ChatGPT

Both add `https://api.plainfork.com/mcp` as a custom connector under Settings,
then Connectors. Both need approval. After that, a prompt such as "check this
draft with plainfork before sending it" is enough.

### Plugin package

[`plugin/`](plugin/) holds a Codex-format plugin package for the shared ChatGPT
and Codex plugin directory. Build the upload ZIP with `npm run plugin`, then
follow [docs/marketplace.md](docs/marketplace.md).

The repo is also a Codex marketplace, so the plugin installs without a review:

```sh
codex plugin marketplace add faithlessruslan/PlainFork
codex plugin add plainfork@plainfork
```

## What it flags

The catalog holds sixteen tics:

1. Negation-first reveal
2. Significance designation
3. Abstraction agency
4. Deferred noun
5. Coy or thesis-shaped header
6. Aphoristic closer
7. Straw-man knockdown
8. Fragment cadence
9. Dressed metaphor
10. Label-first framing
11. Commentary echo
12. Guidance voice
13. Analogy scene
14. Redundant descriptor
15. Comma-chained sequence
16. Abrupt shift

The checker reads neighboring sentences as well as single ones. When a sentence
opens on a new subject with no transition and no word carried over from the
sentence before, it is flagged as an abrupt shift. The fix names the transition
that fits (however, therefore, for example, as a result) or asks for the key noun
to be repeated so the topic holds.

`GET /v1/tics` carries a definition, an example, and a fix for each entry, and
`get_style_contract` returns the same sixteen as prompt rules.

## How it works

Each check runs the same four steps inside the Worker:

1. Split the text into sentences, keeping decimals, dotted names, and
   abbreviations whole.
2. Match the sentences against the pattern list in the tic catalog. Each pattern
   is marked high or low strength.
3. Keep the high-strength hits, build the evidence list, and write the rewrite
   message from the rule for the top tic.
4. Count words, sentences, and syllables for the reading grade.

No model runs and no text leaves the Worker. Requests are not stored; only
errors, status codes, ids, sizes, and timings reach the log.

| File                  | Job                                                     |
| --------------------- | ------------------------------------------------------- |
| `lib/tics.js`         | The catalog: definitions, examples, fixes, and patterns |
| `lib/detect.js`       | Sentence splitting and the pattern scan                 |
| `lib/verdict.js`      | Turns candidates into a strict verdict                  |
| `lib/policy.js`       | Builds the rewrite message                              |
| `lib/check.js`        | The check pipeline used by the API and the MCP tools    |
| `lib/readability.js`  | Flesch-Kincaid grade                                    |
| `server/worker.mjs`   | Routes, auth, quotas, pages, and the asset binding      |
| `lib/mcp-protocol.js` | MCP tools and JSON-RPC handling                         |

## Local development

The code needs Node 22.19 or newer. The tests use the built-in runner, with no
services and no keys.

```sh
git clone https://github.com/faithlessruslan/PlainFork.git
cd PlainFork
npm ci

npm test             # 92 tests
npm run dev:local    # local Worker with in-memory keys; prints a key
npm run check        # format check, lint, and tests
```

`npm run dev` starts Wrangler with the configured D1 binding and assets. `npm run dev:local`
answers on `http://127.0.0.1:8787` with an in-memory key store, so MCP clients
can connect without a Cloudflare account.

Formatting runs through Prettier and linting through ESLint. Both configs live at
the repo root, and CI runs the same commands on Node 22 and Node 24.

## Deploy your own

A self-host takes five commands on a Cloudflare account:

```sh
npx wrangler@4.170.0 d1 create essay-guard
# copy the database id into wrangler.toml
npx wrangler@4.170.0 d1 execute essay-guard --remote --file=db/schema.sql
for f in db/migrations/*.sql; do
  npx wrangler@4.170.0 d1 execute essay-guard --remote --file="$f"
done
npx wrangler@4.170.0 secret put RESEND_API_KEY
npx wrangler@4.170.0 deploy
```

Set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` the same way before taking
payments. The price ids, payment links, and origin live in `wrangler.toml`.

Migration files run by path. A database built from `schema.sql` has no
`d1_migrations` table, so `d1 migrations apply` would replay the `ALTER TABLE`
files and fail.

## Documentation

- [docs/routes.md](docs/routes.md) covers every route, error code, limit, and the
  backup procedure.
- <https://plainfork.com/docs> is the API reference for users.
- <https://api.plainfork.com/status.json> reports API, database, email, and
  payment health for an uptime monitor.
- <https://plainfork.com/support> is the support and contact page.
- [docs/marketplace.md](docs/marketplace.md) tracks the plugin submission.

## Contributing

Bug reports and pull requests are welcome. Run `npm run check` before opening a
pull request; it covers formatting, lint, and tests. See
[CONTRIBUTING.md](CONTRIBUTING.md) for the details.

## License

Copyright &copy; 2026 PlainFork

MIT. See [LICENSE](LICENSE).
