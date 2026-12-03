# PlainFork plugin package

Codex-format plugin artifact. It connects the listing to the hosted MCP server
at `https://api.plainfork.com/mcp`.

GitHub target for the Codex marketplace:
`faithlessruslan/PlainFork/plugins/plainfork`.

## Contents

| Path                        | Job                                          |
| --------------------------- | -------------------------------------------- |
| `.codex-plugin/plugin.json` | Identity, listing text, icons, review cases  |
| `.mcp.json`                 | The remote MCP server and its OAuth resource |
| `assets/icon.png`           | Square listing icon, light                   |
| `assets/icon-dark.png`      | Square listing icon, dark                    |
| `skills/setup/SKILL.md`     | Onboarding flow for a first key              |

## Build the ZIP

```sh
npm run plugin
```

The command writes `plainfork-plugin.zip` at the repo root for the ChatGPT
plugin directory upload.

## Submit

See [docs/marketplace.md](../../docs/marketplace.md).
