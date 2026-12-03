# PlainFork

Catch the writing habits that make text sound like a machine wrote it.

PlainFork reads a paragraph and names the dull pattern it found. It quotes the
line and hands back a rule for fixing it. Plain rules do the work. No model
runs, no tokens burn, and a check costs a few milliseconds of compute.

The checker on a flagged line and a clean one:

```
The system usually caches a copy for the next request.
-> flag: Redundant descriptor

The shared cache retains the most recent response for one hour. Each
subsequent request reads the stored copy instead of executing the database
query a second time.
-> clean, grade 8.0
```

Every reply carries a Flesch-Kincaid reading grade. It also carries a rewrite
message that a model can follow.

## The tools

| Tool | Where | What it does |
|---|---|---|
| Checker API | `POST /v1/check` | Text in, tics and evidence quotes out, with a fix |
| MCP server | `POST /mcp` | The checker as callable tools for an AI agent |
| Tic catalog | `GET /v1/tics` | The full list, with a definition and example for each |
| Demo | `POST /demo/check` | A check with no key, up to 2,000 characters |
| Web app | `https://plainfork.com` | Accounts, keys, and usage |

The MCP server carries four tools:

| Tool | Job |
|---|---|
| `check_prose` | Checks a draft and returns the tics, quotes, fix, message, and grade |
| `get_style_contract` | The fifteen tics as prompt rules, to stop the shapes before writing |
| `get_essay_brief` | The draft, check, fix, send loop for essays |
| `list_tics` | The whole catalog as JSON |

## Use it for free

An account starts with an email at <https://plainfork.com/signup>. The link in
that email lives fifteen minutes and lands on an account page with a **Create
key** button. The key appears once. <https://plainfork.com/connect> turns it
into a copy-ready agent command. No card is involved, and the account page
tracks the monthly allowance.

A terminal check takes one curl:

```bash
export PLAINFORK_KEY=tg_live_your_key
curl -X POST https://api.plainfork.com/v1/check \
  -H "Authorization: Bearer $PLAINFORK_KEY" \
  -H 'content-type: application/json' \
  -d '{"text":"The system usually caches a copy for the next request."}'
```

The demo endpoint takes the same body, with no key:

```bash
curl -X POST https://api.plainfork.com/demo/check \
  -H 'content-type: application/json' \
  -d '{"text":"The system usually caches a copy for the next request."}'
```

## Add it to an AI agent

The endpoint is one URL, `https://api.plainfork.com/mcp`, with one header,
`Authorization: Bearer tg_live_...`. Nothing runs on the local machine.

### Claude Code

One command registers it:

```bash
export PLAINFORK_KEY=tg_live_your_key
claude mcp add --transport http plainfork https://api.plainfork.com/mcp \
  -H "Authorization: Bearer $PLAINFORK_KEY"
```

### Codex

Codex reads remote servers from `~/.codex/config.toml`. The
`bearer_token_env_var` field keeps the key out of that file. The variable goes
into the shell first:

```bash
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

### Cursor, VS Code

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

## What it flags

Fifteen tics: negation-first reveal, significance designation, abstraction
agency, deferred noun, coy header, aphoristic closer, straw-man knockdown,
fragment cadence, dressed metaphor, label-first framing, commentary echo,
guidance voice, analogy scene, redundant descriptor, comma-chained sequence.

`GET /v1/tics` carries a definition, an example, and a fix for each one, and
`get_style_contract` returns the same fifteen as prompt rules.

## Local development

The code needs Node 22.

```bash
npm test             # 83 tests, no account needed
npm run dev:local    # local Worker, in-memory keys, prints a key
```

A self-host takes five commands on a Cloudflare account:

```bash
npx wrangler@4.170.0 d1 create plainfork
# copy the database id into wrangler.toml
npx wrangler@4.170.0 d1 execute plainfork --remote --file=db/schema.sql
for f in db/migrations/*.sql; do
  npx wrangler@4.170.0 d1 execute plainfork --remote --file="$f"
done
npx wrangler@4.170.0 secret put RESEND_API_KEY
npx wrangler@4.170.0 deploy
```

Migration files run by path. A database built from `schema.sql` has no
`d1_migrations` table, so `d1 migrations apply` would replay the `ALTER TABLE`
files and fail. See [docs/ROUTES.md](docs/ROUTES.md) for routes, error codes,
limits, and backups.

## Links

- Site: <https://plainfork.com>
- API: <https://api.plainfork.com>
- Docs: <https://plainfork.com/docs>
- Status: <https://plainfork.com/status>

## License

MIT. See [LICENSE](LICENSE).
