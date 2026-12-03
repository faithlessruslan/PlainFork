# Security policy

## Reporting a vulnerability

Report security issues in private to <hello@plainfork.com>. Include the affected
route or file, the impact, and the steps that reproduce the issue. Do not open a
public issue for a vulnerability.

We aim to reply within three business days, fix confirmed issues before
disclosing them, and credit the reporter when asked.

## Scope

The Worker in `server/worker.mjs`, the checker and MCP code in `lib/`, the API at
`https://api.plainfork.com`, and the account, key, and billing flows on
`https://plainfork.com`.

## Handling keys

API keys are shown once and stored as SHA-256 hashes. A leaked key should be
revoked from the account page, which mints a replacement. Report a suspected key
leak to the address above so the usage records can be checked.
