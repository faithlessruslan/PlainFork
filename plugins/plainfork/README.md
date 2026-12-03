# PlainFork plugin package

Portable plugin package for the Codex and ChatGPT plugin directory. It connects
the directory listing to the hosted MCP server at
`https://api.plainfork.com/mcp`.

## Contents

| Path                        | Job                                                 |
| --------------------------- | --------------------------------------------------- |
| `.codex-plugin/plugin.json` | Package identity, listing text, icons, review cases |
| `.mcp.json`                 | The remote MCP server and its OAuth resource        |
| `assets/icon.png`           | Square listing icon, light                          |
| `assets/icon-dark.png`      | Square listing icon, dark                           |

## Build the ZIP

```sh
npm run plugin
```

The command writes `plainfork-plugin.zip` at the repo root. Upload that file at
<https://platform.openai.com/plugins>.

## Submit

See [docs/marketplace.md](../docs/marketplace.md) for the portal steps and the
materials that are still missing.
