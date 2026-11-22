/**
 * Static HTML pages. Plain strings, no framework, served by the Worker.
 *
 * Keep interface text to headers, labels, table data, and short status tokens.
 * Explanations belong in the docs page or the README.
 */

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function htmlPage(body, status = 200) {
  const doc = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Essay Guard</title>
<style>
body{font:16px/1.6 system-ui,sans-serif;max-width:720px;margin:48px auto;padding:0 16px;color:#111}
h1{font-size:28px;margin:0 0 16px}
h2{font-size:20px;margin:32px 0 8px}
h3{font-size:16px;margin:24px 0 4px}
table{border-collapse:collapse;width:100%;margin:16px 0}
th,td{text-align:left;padding:8px 4px;border-bottom:1px solid #ddd;vertical-align:top}
th{font-weight:600}
a{color:#111}
a.button{display:inline-block;padding:8px 14px;background:#111;color:#fff;text-decoration:none;border-radius:6px}
code,pre{font:14px ui-monospace,Menlo,monospace}
pre{background:#f4f4f4;padding:12px;overflow-x:auto;border-radius:6px}
p{margin:8px 0}
</style>
</head>
<body>
${body}
</body>
</html>`
  return new Response(doc, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', ...securityHeaders() },
  })
}

function securityHeaders() {
  return {
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'no-referrer',
    'strict-transport-security': 'max-age=31536000',
  }
}

export function statusPage(components, checkedAt) {
  const rows = Object.entries(components)
    .map(([name, state]) => `<tr><td>${escapeHtml(name)}</td><td>${escapeHtml(state)}</td></tr>`)
    .join('\n')
  return htmlPage(`
<h1>Status</h1>
<table>
<tr><th>Component</th><th>Status</th></tr>
${rows}
</table>
<p>Checked: ${escapeHtml(checkedAt)}</p>`)
}

export function landingPage(env) {
  const live = env.CHECKOUT_LIVE === 'true'
  const starter = escapeHtml(env.STRIPE_LINK_STARTER ?? '#')
  const team = escapeHtml(env.STRIPE_LINK_TEAM ?? '#')
  const starterAction = live
    ? `<a class="button" href="${starter}">Start</a>`
    : '<span>Coming soon</span>'
  const teamAction = live
    ? `<a class="button" href="${team}">Start</a>`
    : '<span>Coming soon</span>'
  return htmlPage(`
<h1>Essay Guard</h1>
<table>
<tr><th>Plan</th><th>Price</th><th>Calls a month</th><th></th></tr>
<tr><td>Free</td><td>$0</td><td>1,000</td><td><a class="button" href="/signup">Get key</a></td></tr>
<tr><td>Starter</td><td>$19</td><td>50,000</td><td>${starterAction}</td></tr>
<tr><td>Team</td><td>$99</td><td>500,000</td><td>${teamAction}</td></tr>
</table>
<p><a href="/docs">Docs</a> &nbsp; <a href="/status">Status</a> &nbsp; <a href="/signup">Free key</a> &nbsp; <a href="/connect">Connect</a> &nbsp; <a href="/demo">Demo</a> &nbsp; <a href="/billing">Billing</a> &nbsp; <a href="/privacy">Privacy</a> &nbsp; <a href="/terms">Terms</a></p>`)
}

export function pricingPage(env) {
  return landingPage(env)
}

const CHAT_INSTRUCTIONS = [
  'Write plain, formal prose. State the claim first. Use third person: no you,',
  'no commands, no think-about scenes. No staged examples or extended analogies;',
  'if an example is needed, put it in one clause. Aim for a grade 7 to 8 reading',
  'level: mostly short sentences, common words, varied length. Cut filler',
  'modifiers: usually, typically, generally, very, really, quite, simply,',
  'basically, actually, clearly. If a fact holds only sometimes, name the',
  'condition.',
  '',
  'Avoid these shapes:',
  '1. Negation-first reveal: It is not X. It is Y.',
  '2. Significance designation: the part that matters.',
  '3. Abstract noun as actor: the table shows.',
  '4. Deferred noun: the sixth one before it is named.',
  '5. Coy header that hints instead of stating.',
  '6. Aphoristic closer built to sound wise.',
  '7. Straw-man: the obvious reading is wrong.',
  '8. Fragment cadence: short clipped sentences in a row.',
  '9. Dressed metaphor: a metaphor with costume words.',
  '10. Pointing at a column or row instead of saying the fact.',
  '11. Commentary echo: a sentence that only restates or praises the last one.',
  '12. Guidance voice: addressing the reader or giving orders.',
  '13. Analogy scene: a cook, a library, a story.',
  '14. Redundant descriptor: filler adverbs and implied adjectives.',
  '15. Comma-chained sequence: actions joined by commas and then.',
  '',
  'Before sending long prose, check each sentence against this list and rewrite',
  'the parts that break it.',
].join('\n')

export function oauthConsentPage({ clientName, redirectUri, params }) {
  const hidden = Object.entries(params)
    .filter(([, value]) => typeof value === 'string' && value !== '')
    .map(([name, value]) => `<input type="hidden" name="${escapeHtml(name)}" value="${escapeHtml(value)}">`)
    .join('\n')
  let redirectHost = redirectUri
  try {
    redirectHost = new URL(redirectUri).host
  } catch {
    redirectHost = redirectUri
  }
  return htmlPage(`
<h1>Authorize</h1>
<table>
<tr><th>Client</th><td>${escapeHtml(clientName)}</td></tr>
<tr><th>Redirect</th><td>${escapeHtml(redirectHost)}</td></tr>
<tr><th>Scope</th><td>prose.check</td></tr>
</table>
<form method="post" action="/oauth/authorize">
${hidden}
<label for="key">Key</label>
<p><input id="key" name="key" type="password" autocomplete="off" required style="width:100%;font:15px system-ui;padding:8px;border:1px solid #ccc;border-radius:6px"></p>
<p><button class="button" type="submit">Approve</button></p>
</form>`)
}

export function connectPage() {
  return htmlPage(`
<h1>Connect</h1>
<label for="key">Key</label>
<p><input id="key" type="password" autocomplete="off" style="width:100%;font:15px system-ui;padding:8px;border:1px solid #ccc;border-radius:6px"></p>
<p>
<button class="button" id="copy-command">Copy Claude Code command</button>
<button class="button" id="copy-cursor">Copy Cursor config</button>
<button class="button" id="copy-curl">Copy curl</button>
<button class="button" id="copy-instructions">Copy ChatGPT instructions</button>
<button class="button" id="copy-connector">Copy connector URL</button>
</p>
<table>
<tr><th>Client</th><th>Steps</th></tr>
<tr><td>Claude Code</td><td>2: copy command, paste in Terminal</td></tr>
<tr><td>Cursor</td><td>2: copy config, paste in mcp.json</td></tr>
<tr><td>ChatGPT</td><td>2: copy instructions, paste in Custom instructions</td></tr>
<tr><td>Claude web / Desktop</td><td>4: Settings, Connectors, add URL, approve</td></tr>
<tr><td>ChatGPT</td><td>4: developer mode, add connector URL, approve</td></tr>
</table>
<table>
<tr><th>Status</th><td id="status">-</td></tr>
</table>
<script>
const hashKey = new URLSearchParams(location.hash.slice(1)).get('key')
if (hashKey) document.getElementById('key').value = hashKey
const instructions = ${JSON.stringify(CHAT_INSTRUCTIONS)}
function key() { return document.getElementById('key').value.trim() }
function command() { return 'claude mcp add --transport http essay-guard https://api.plainfork.com/mcp -H "Authorization: Bearer ' + key() + '"' }
function cursor() { return JSON.stringify({ mcpServers: { 'essay-guard': { url: 'https://api.plainfork.com/mcp', headers: { Authorization: 'Bearer ' + key() } } } }, null, 2) }
function curl() { return 'curl -X POST https://api.plainfork.com/v1/check -H "Authorization: Bearer ' + key() + '" -H "content-type: application/json" -d \'{"text":"Sample text."}\'' }
async function copy(text, label) {
  const status = document.getElementById('status')
  status.textContent = 'missing key'
  if (key() === '') return
  try {
    await navigator.clipboard.writeText(text)
    status.textContent = 'copied ' + label
  } catch {
    status.textContent = 'copy failed'
  }
}
document.getElementById('copy-command').addEventListener('click', () => copy(command(), 'command'))
document.getElementById('copy-cursor').addEventListener('click', () => copy(cursor(), 'config'))
document.getElementById('copy-curl').addEventListener('click', () => copy(curl(), 'curl'))
document.getElementById('copy-instructions').addEventListener('click', () => copy(instructions, 'instructions'))
document.getElementById('copy-connector').addEventListener('click', () => copy('https://api.plainfork.com/mcp', 'connector URL'))
</script>`)
}

export function signupPage() {
  return htmlPage(`
<h1>Free key</h1>
<table>
<tr><th>Plan</th><td>Free</td></tr>
<tr><th>Calls a month</th><td>1,000</td></tr>
</table>
<label for="email">Email</label>
<p><input id="email" type="email" style="width:100%;font:15px system-ui;padding:8px;border:1px solid #ccc;border-radius:6px"></p>
<p><button id="get" class="button">Get key</button></p>
<table>
<tr><th>Status</th><td id="status">-</td></tr>
</table>
<script>
document.getElementById('get').addEventListener('click', async () => {
  const status = document.getElementById('status')
  status.textContent = 'sending'
  try {
    const res = await fetch('/signup', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: document.getElementById('email').value }),
    })
    const data = await res.json()
    if (!res.ok) { status.textContent = data.error ? data.error.code : 'error'; return }
    status.textContent = data.emailed === 'sent' ? 'key sent' : 'email failed'
  } catch {
    status.textContent = 'error'
  }
})
</script>`)
}

export function demoPage() {
  return htmlPage(`
<h1>Demo</h1>
<label for="text">Text</label>
<textarea id="text" rows="8" style="width:100%;font:15px system-ui;padding:8px;border:1px solid #ccc;border-radius:6px"></textarea>
<p><button id="check" class="button">Check</button></p>
<table>
<tr><th>Flag</th><td id="flag">-</td></tr>
<tr><th>Tics</th><td id="tics">-</td></tr>
<tr><th>Evidence</th><td id="evidence">-</td></tr>
<tr><th>Reading</th><td id="reading">-</td></tr>
<tr><th>Status</th><td id="status">-</td></tr>
</table>
<script>
const button = document.getElementById('check')
button.addEventListener('click', async () => {
  const status = document.getElementById('status')
  status.textContent = 'checking'
  try {
    const res = await fetch('/demo/check', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: document.getElementById('text').value }),
    })
    const data = await res.json()
    document.getElementById('flag').textContent = res.ok ? String(data.flag) : '-'
    document.getElementById('tics').textContent = (data.names || []).join(', ') || '-'
    document.getElementById('evidence').textContent = (data.evidence || [])[0] || '-'
    document.getElementById('reading').textContent = data.reading ? data.reading.grade : '-'
    status.textContent = res.ok ? 'done' : (data.error ? data.error.code : 'error')
  } catch {
    status.textContent = 'error'
  }
})
</script>`)
}

export function billingPage() {
  return htmlPage(`
<h1>Billing</h1>
<table>
<tr><th>Plan changes</th><td>Email hello@plainfork.com</td></tr>
<tr><th>Cancellation</th><td>Email hello@plainfork.com</td></tr>
<tr><th>Invoices</th><td>Stripe receipt email</td></tr>
</table>`)
}

export function docsPage() {
  return htmlPage(`
<h1>Docs</h1>

<h2>Quickstart</h2>
<pre>curl -X POST https://api.plainfork.com/v1/check \\
  -H "Authorization: Bearer tg_live_..." \\
  -H "content-type: application/json" \\
  -d '{"text":"The system usually caches a copy for the next request."}'</pre>

<h2>Auth</h2>
<p>Every check and MCP call needs a key of the form <code>tg_live_...</code>.</p>
<pre>Authorization: Bearer tg_live_...</pre>

<h2>MCP connectors</h2>
<p>MCP clients that support OAuth add the server by URL. The endpoint
advertises its authorization server metadata, registers clients dynamically,
and issues bearer tokens after a key entry and an Approve click.</p>
<pre>https://api.plainfork.com/mcp</pre>

<h2>Routes</h2>
<table>
<tr><th>Route</th><th>Method</th><th>Auth</th></tr>
<tr><td>/health</td><td>GET</td><td>none</td></tr>
<tr><td>/v1/tics</td><td>GET</td><td>none</td></tr>
<tr><td>/v1/check</td><td>POST</td><td>key</td></tr>
<tr><td>/mcp</td><td>POST</td><td>key</td></tr>
</table>

<h2>Check</h2>
<pre>POST /v1/check
{"text": "..."}</pre>
<p>The reply has <code>flag</code>, <code>tics</code>, <code>names</code>,
<code>evidence</code>, <code>fix</code>, <code>message</code>,
<code>reading</code>, <code>source</code>, <code>guide</code>, and
<code>ms</code>.</p>

<h2>Quotas</h2>
<table>
<tr><th>Plan</th><th>Price</th><th>Calls a month</th></tr>
<tr><td>Starter</td><td>$19</td><td>50,000</td></tr>
<tr><td>Team</td><td>$99</td><td>500,000</td></tr>
</table>
<p>Responses carry <code>x-quota-limit</code> and
<code>x-quota-remaining</code>. A used-up month returns 429 with
<code>Retry-After</code>.</p>

<h2>MCP</h2>
<pre>claude mcp add --transport http essay-guard https://api.plainfork.com/mcp \\
  -H "Authorization: Bearer tg_live_..."</pre>
<p>Tools: <code>check_prose</code>, <code>get_style_contract</code>,
<code>get_essay_brief</code>, <code>list_tics</code>.</p>

<h2>Errors</h2>
<table>
<tr><th>Status</th><th>Code</th></tr>
<tr><td>400</td><td>invalid_json, invalid_text, invalid_request</td></tr>
<tr><td>401</td><td>missing_key, invalid_key</td></tr>
<tr><td>413</td><td>text_too_large, body_too_large</td></tr>
<tr><td>415</td><td>unsupported_media_type</td></tr>
<tr><td>429</td><td>quota_exceeded</td></tr>
</table>

<h2>Limits</h2>
<p>Text up to 20,000 characters. Body up to 1 MB. Checks use deterministic
rules only; no model runs on the server.</p>`)
}

export function privacyPage() {
  return htmlPage(`
<h1>Privacy</h1>
<p>Draft.</p>

<h2>Text you check</h2>
<p>Text is processed in memory to produce a verdict and is not stored. It is not
used to train models. It does not leave the Cloudflare network for a model
call, because no model runs on the server.</p>

<h2>API keys</h2>
<p>Only a SHA-256 hash of each key is stored. The plaintext key is shown once,
at checkout, and cannot be recovered from the database.</p>

<h2>Account data</h2>
<p>We store the email address you used at checkout, the plan, the subscription
id, and monthly call counts. Payment details are handled by Stripe and never
reach our servers.</p>

<h2>Logs</h2>
<p>Requests produce a request id, status, size, timing, and the key id. Request
bodies and checked text are not written to logs.</p>

<h2>Cookies and analytics</h2>
<p>None.</p>

<h2>Deletion</h2>
<p>Email hello@plainfork.com to delete your key and email address. Monthly
counts are deleted with the key.</p>`)
}

export function termsPage() {
  return htmlPage(`
<h1>Terms</h1>
<p>Draft.</p>

<h2>Service</h2>
<p>Essay Guard checks prose against a fixed set of writing patterns and returns
a verdict. Results are estimates, not guarantees of quality or correctness.</p>

<h2>Keys and quotas</h2>
<p>One key per purchase. Quotas reset monthly. Do not share a key outside your
organization. We may revoke a key for abuse.</p>

<h2>Billing</h2>
<p>Subscriptions renew monthly until cancelled. Prices are shown at checkout.
Stripe processes payments.</p>

<h2>Cancellation</h2>
<p>Cancel any time in the Stripe customer portal. The key drops to the free
tier at the end of the paid period or when the subscription ends.</p>

<h2>Acceptable use</h2>
<p>Do not use the service to generate or check unlawful content, to attack the
service, or to resell access without a written agreement.</p>

<h2>Liability</h2>
<p>The service is provided as is, without warranties. Our liability is limited
to the amount paid in the last three months.</p>

<h2>Changes</h2>
<p>We may update these terms. Continued use after a change means acceptance.</p>`)
}
