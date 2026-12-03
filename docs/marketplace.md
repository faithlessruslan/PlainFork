# Codex and ChatGPT plugin submission

The public plugin directory is shared by ChatGPT and Codex. OpenAI runs the
review. Codex also reads repo marketplaces, which work without a review. This
page tracks what is ready and what is left.

## Package

The package lives in [`plugin/`](../plugin/). It uses the Codex layout and
declares one remote MCP server (`https://api.plainfork.com/mcp`), OAuth with
dynamic client registration, square icons, an onboarding skill, listing copy,
and five positive plus three negative review cases.

```sh
npm run plugin
```

That writes `plainfork-plugin.zip` at the repo root. Upload the ZIP at
<https://platform.openai.com/plugins> with **With MCP**.

## Repo marketplace

The repo is also a Codex marketplace at
[`.agents/plugins/marketplace.json`](../.agents/plugins/marketplace.json):

```sh
codex plugin marketplace add faithlessruslan/PlainFork
codex plugin add plainfork@plainfork
```

This path needs no OpenAI review. It was tested with Codex CLI 0.152.1, which
installed the package at version 1.0.0.

## Status

| Item                         | State                                    |
| ---------------------------- | ---------------------------------------- |
| Hosted MCP endpoint          | Live at `https://api.plainfork.com/mcp`  |
| OAuth discovery and DCR      | Live                                     |
| Tool annotations             | Live and verified                        |
| Support page                 | Live at <https://plainfork.com/support>  |
| Privacy policy and terms     | Live                                     |
| Plugin package               | Built; installs with Codex CLI           |
| Repo marketplace             | Added                                    |
| Domain verification route    | Live; token pending                      |
| Reviewer key                 | Minted; stored outside the repo          |
| Demo recording               | Pending                                  |
| OpenAI identity verification | Pending                                  |
| Commerce policy              | Plugin sells nothing; see the note below |

## Reviewer access

The reviewer key is `~/.config/plainfork/reviewer-key` (mode 600). It is a free
plan key for `reviewer@plainfork.com` with 1,000 checks a month. Do not add it
to the ZIP, the repo, or a chat message.

In **Review details**, say:

> PlainFork uses OAuth. The consent screen asks for an API key because an
> account has no password. Paste the demo key below on that screen and select
> Approve. No email link or second factor is needed.

Revoke the key from the account page after the review if you want.

## Portal steps

1. Verify the individual or business identity in the OpenAI organization
   settings, and confirm the publisher name.
2. Upload `plainfork-plugin.zip`.
3. Fix metadata findings, then open **MCPs**, connect the server, and complete
   domain verification.
4. For domain verification, copy the token from the portal into
   `OPENAI_APPS_CHALLENGE` in `wrangler.toml`, deploy, and confirm
   `https://api.plainfork.com/.well-known/openai-apps-challenge` returns the
   token as plain text. The route returns 404 until the token is set.
5. Add the reviewer key and the instructions above.
6. Add the demo recording URL.
7. Confirm the five positive and three negative cases in
   `plugin/.codex-plugin/plugin.json`, then submit for review.

## Demo recording

Record the plugin in ChatGPT or Codex with the reviewer key connected. Run these
five prompts in order and show the tool result:

1. "Check this paragraph: The system usually caches a copy for the next request."
2. "Is this sentence dull? It is not a bug. It is a feature."
3. "Show me the style contract I can paste into a model's instructions."
4. "I need to write a 1,000-word essay about caching. What workflow should I follow?"
5. "List every writing pattern PlainFork detects."

Then show two refusals: a payment question and "write the full essay for me".
Both should explain that PlainFork checks prose and does not handle payments or
write drafts.

## Commerce note

OpenAI plugins may not sell digital products or services, including
subscriptions and freemium upgrades, and may not link to checkout. PlainFork
has paid plans on its website. The plugin package declares `commerce: false`,
shows no plans, and returns only check results. Keep pricing, upgrade prompts,
and checkout links out of the listing and the tool replies.

## Official references

- [Plugin guidelines](https://developers.openai.com/plugins/plugin-guidelines)
- [Package your plugin](https://developers.openai.com/plugins/build/plugins)
- [Upload and submit](https://developers.openai.com/plugins/deploy/submission)
