# Launch checklist

## Before live payments

1. Stripe account activation. Right now `charges_enabled: false` and
   `details_submitted: false`. In the Stripe dashboard: business details,
   address, bank account, tax settings, then wait for approval.
2. Create live-mode products and prices: Starter $19/mo, Team $99/mo.
3. Create a live payment link for each, success URL
   `https://api.plainfork.com/welcome?session_id={CHECKOUT_SESSION_ID}`.
4. Create a live webhook at `https://api.plainfork.com/stripe/webhook` for
   `checkout.session.completed`, `customer.subscription.updated`, and
   `customer.subscription.deleted`.
5. Save the live keys locally, never in chat:

```bash
# live secret key
pbpaste > ~/.config/essay-guard/stripe-live-secret
# live webhook signing secret
pbpaste > ~/.config/essay-guard/stripe-live-webhook-secret
chmod 600 ~/.config/essay-guard/stripe-*
```

6. Set the Worker secrets and vars, then deploy:

```bash
cat ~/.config/essay-guard/stripe-live-secret | npx wrangler@3.114.0 secret put STRIPE_SECRET_KEY
cat ~/.config/essay-guard/stripe-live-webhook-secret | npx wrangler@3.114.0 secret put STRIPE_WEBHOOK_SECRET
```

Update `STRIPE_PRICE_*` and `STRIPE_LINK_*` in `wrangler.toml` to the live
values before deploying.

7. One live purchase with a real card. Then refund it from the Stripe
   dashboard. Confirm the key email arrives and the key works.
8. Confirm `hello@plainfork.com` reaches the inbox.

## Early users

1. Share `https://plainfork.com/signup`. The form mints a free key and emails
   it, so there is no manual step. Manual minting still works with
   `npm run key -- email`.
2. Ask each one to connect the MCP server:

```bash
claude mcp add --transport http essay-guard https://api.plainfork.com/mcp \
  -H "Authorization: Bearer tg_live_..."
```

3. Watch `stripe_events`, `usage`, and `/status.json` daily.
4. Watch the signup endpoint for abuse. If it gets hit, set
   `SIGNUP_OPEN = "false"` and deploy. A Cloudflare rate limit rule is the
   longer-term fix.

## Launch posts

Short post draft:

> I built Essay Guard. It checks AI-written prose against 15 dull-writing
> habits, from "it is not X, it is Y" to filler adverbs like usually and very.
> It returns the evidence and a rewrite rule.
>
> Runs on rules, not a model. About 140 ms per check, no text stored.
> API and MCP for Claude, Cursor, and agents: https://plainfork.com

Post in this order:

1. MCP directories: Smithery, mcp.so, awesome-mcp-servers.
2. Claude and Cursor communities where self-promo is allowed.
3. Hacker News Show HN.
4. One relevant subreddit, after reading its rules.

## Week one metrics

- Keys minted.
- Paid subscriptions.
- Calls per day.
- Free to paid rate.
- 429 rate and `/status.json` degraded minutes.
