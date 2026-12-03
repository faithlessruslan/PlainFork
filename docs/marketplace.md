# Codex and ChatGPT plugin submission

The public plugin directory is shared by ChatGPT and Codex. OpenAI runs the
review; Codex has separate local and repo marketplaces for testing. This page
tracks what the repo ships and what the submission still needs.

## Package

The portable package lives in [`plugin/`](../plugin/). It declares one remote
MCP server (`https://api.plainfork.com/mcp`), OAuth with dynamic client
registration, square icons, listing copy, and five positive plus three negative
review cases.

```sh
npm run plugin
```

That writes `plainfork-plugin.zip` at the repo root. Upload the ZIP at
<https://platform.openai.com/plugins> with **With MCP**.

## Status

| Item                                  | State                                    |
| ------------------------------------- | ---------------------------------------- |
| Hosted MCP endpoint                   | Live at `https://api.plainfork.com/mcp`  |
| OAuth discovery and DCR               | Live                                     |
| Tool names, descriptions, annotations | Done; tools are read-only                |
| Plugin package and icons              | Done                                     |
| Support page                          | Code done; deploy pending                |
| Privacy policy and terms              | Written; deploy pending                  |
| Domain verification route             | Code done; token and deploy pending      |
| Reviewer demo key                     | Needs a key minted in production         |
| Demo recording                        | Not recorded                             |
| OpenAI identity verification          | Account owner must verify                |
| Commerce policy                       | Plugin sells nothing; see the note below |

## Portal steps

1. Verify the individual or business identity in the OpenAI organization
   settings, and confirm the publisher name.
2. Upload `plainfork-plugin.zip`.
3. Fix metadata findings, then open **MCPs**, connect the server, and complete
   domain verification.
4. For domain verification, copy the token from the portal into
   `OPENAI_APPS_CHALLENGE` in `wrangler.toml`, deploy, and confirm
   `https://api.plainfork.com/.well-known/openai-apps-challenge` returns the
   token as plain text.
5. Add reviewer details: enter a demo key minted with `npm run key -- reviewer@example.com`, and say
   that the key goes on the OAuth consent screen. The consent screen asks for
   the key because a PlainFork account has no password.
6. Add the demo recording URL and confirm the five positive and three negative
   cases in `plugin/.codex-plugin/plugin.json`.
7. Submit for review.

## Before you submit

These items are outside the repo:

- A production demo account with a key that has quota available.
- A short video that walks through the five positive cases.
- OpenAI identity verification for the publishing organization.
- A decision on the magic-link login. Reviewers cannot receive email. The OAuth
  consent screen accepts a key, which avoids email, but a reviewer who needs
  the web account cannot sign in. Expect a question about this.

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
