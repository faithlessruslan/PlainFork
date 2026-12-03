# Contributing

Bug reports, tic proposals, and pull requests are welcome.

## Setup

```sh
git clone https://github.com/faithlessruslan/PlainFork.git
cd PlainFork
npm ci
npm test
```

The tests use the Node test runner. They need no Cloudflare account, no D1, and
no keys.

## Before a pull request

Run the full check:

```sh
npm run check
```

That command runs `prettier --check`, `eslint`, and `node --test`. CI runs the
same three steps on Node 22 and Node 24.

## Adding a tic

1. Add the entry to `TICS` in `lib/tics.js`: id, name, definition, example,
   signal, fix, and patterns.
2. Add a flagged case and a clean case to `test/checker.test.mjs`.
3. If the catalog count changes, update the README, the landing page copy in
   `lib/site.js`, and `public/index.html`.

A pattern belongs in the catalog when it has a fixed shape that a rule can name.
Keep patterns narrow enough that ordinary prose stays clean.

## Style

- Prettier owns formatting: no semicolons, single quotes, 100 columns.
- ESLint must pass with no warnings.
- Write JSDoc on exported functions and on any function whose job is not obvious
  from its name.
- Comments explain why. The code already says what.

## Commits

Use a conventional prefix and an imperative subject:

```
feat(detect): flag abrupt shifts between sentences
fix(auth): reject a token used twice
docs: describe the backup procedure
```

Keep one concern per commit.

## Secrets

Never commit `.dev.vars`, API keys, Stripe keys, or exported D1 data. The Worker
reads secrets from `wrangler secret` in production and from `.dev.vars` locally;
both are ignored by git.
