# PlainFork

Catch the writing habits that make text sound like a machine wrote it.

PlainFork reads a paragraph, names the dull pattern it found, quotes the line,
and gives a rule for fixing it. It runs on plain rules. No model, no tokens, and a
few milliseconds of compute per check.

| Input | Verdict |
|---|---|
| The system usually caches a copy for the next request. | flag: Redundant descriptor |
| The shared cache retains the most recent response for one hour. Each subsequent request reads the stored copy instead of executing the database query a second time. | clean, grade 8.0 |

The reply also carries a Flesch-Kincaid reading grade and a ready-to-send
rewrite message for a model.

## The tools

| Tool | Where | What it does |
|---|---|---|
| Checker API | `POST /v1/check` | Send text, get the tics, the evidence quotes, and a fix |
| MCP server | `POST /mcp` | Gives an AI agent the checker as callable tools |
| Tic catalog | `GET /v1/tics` | The full list, with a definition and example for each |
| Demo | `POST /demo/check` | A check with no key, up to 2,000 characters |
| Web app | `https://plainfork.com` | Sign up, make keys, read usage |

The MCP server has four tools:

| Tool | Job |
|---|---|
| `check_prose` | Check a draft. Returns the tics, quotes, fix, message, and grade |
| `get_style_contract` | The fifteen tics as prompt rules, to stop the shapes before writing |
| `get_essay_brief` | The draft, check, fix, send loop for essays |
| `list_tics` | The whole catalog as JSON |

## Use it for free

1. Open <https://plainfork.com/signup> and enter your email.
2. Click the link in the email. The link lives 15 minutes.
3. On the account page, press **Create key**. The key shows once.
4. Paste the key on <https://plainfork.com/connect> to get a copy-ready
   agent command.

No card. Free accounts get a monthly allowance; the account page shows what is
left.

Then check text from the terminal:

```bash
export PLAINFORK_KEY=tg_live_your_key
curl -X POST https://api.plainfork.com/v1/check \
  -H "Authorization: Bearer $PLAINFORK_KEY" \
  -H 'content-type: application/json' \
  -d '{"text":"The system usually caches a copy for the next request."}'
```

No account at all:

```bash
curl -X POST https://api.plainfork.com/demo/check \
  -H 'content-type: application/json' \
  -d '{"text":"The system usually caches a copy for the next request."}'
```

## Add it to an AI agent

One URL: `https://api.plainfork.com/mcp`. One header:
`Authorization: Bearer tg_live_...`. There is no local process to install.

### Claude Code

```bash
export PLAINFORK_KEY=tg_live_your_key
claude mcp add --transport http plainfork https://api.plainfork.com/mcp \
  -H "Authorization: Bearer $PLAINFORK_KEY"
```

### Codex

Set the key in your shell, then register the server:

```bash
export PLAINFORK_API_KEY=tg_live_your_key
codex mcp add plainfork --url https://api.plainfork.com/mcp \
  --bearer-token-env-var PLAINFORK_API_KEY
```

Or write it into `~/.codex/config.toml` yourself:

```toml
[mcp_servers.plainfork]
url = "https://api.plainfork.com/mcp"
bearer_token_env_var = "PLAINFORK_API_KEY"
```

Start `codex`, then ask it to run `check_prose` on a paragraph.

### Cursor, VS Code

Open <https://plainfork.com/connect>, paste the key, and press **Add to Cursor**
or **Add to VS Code**. Other clients take this config:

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

Settings, then connectors, then add `https://api.plainfork.com/mcp` as a custom
connector and approve it. Both use the same URL.

Once connected, ask the agent: "Check this draft with plainfork before you
send it."

## What it flags

Fifteen tics: negation-first reveal, significance designation, abstraction
agency, deferred noun, coy header, aphoristic closer, straw-man knockdown,
fragment cadence, dressed metaphor, label-first framing, commentary echo,
guidance voice, analogy scene, redundant descriptor, comma-chained sequence.

`GET /v1/tics` gives a definition, an example, and a fix for each one. Paste
`get_style_contract` into a model's system prompt to stop the shapes before
they appear.

## Run it yourself

Requires Node 22.

```bash
npm test             # 83 tests, no account needed
npm run dev:local    # local Worker, in-memory keys, prints a key
```

Self-host on your own Cloudflare account:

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

Run migration files by path. A database built from `schema.sql` has no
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
