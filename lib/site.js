/**
 * Static HTML pages. Plain strings, no framework, served by the Worker.
 *
 * The public site uses the same tokens and chrome as the homepage. Keep
 * interface text to headers, labels, table data, and short status tokens.
 */

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const NAV = [
  ['/demo', 'Demo'],
  ['/docs', 'Docs'],
  ['/pricing', 'Pricing'],
  ['/connect', 'Connect'],
]

function siteHeader() {
  const links = NAV.map(([href, label]) => `<a href="${href}">${label}</a>`).join('\n      ')
  const mobile = NAV.map(([href, label]) => `<a href="${href}">${label}</a>`).join('\n    ')
  return `<header class="site-head" id="site-head">
  <div class="wrap head-in">
    <a class="brand" href="/" aria-label="PlainFork home"><img src="/assets/logo.svg" alt="" width="679" height="160"></a>
    <nav class="nav" aria-label="Primary">
      ${links}
    </nav>
    <a class="btn btn-blue head-cta" href="/signup">Get a key<span class="arr" aria-hidden="true"></span></a>
    <button class="menu-btn" id="page-menu-btn" aria-expanded="false" aria-controls="page-mobile-nav" aria-label="Open menu"><span></span><span></span></button>
  </div>
  <div class="mobile-nav" id="page-mobile-nav" hidden>
    ${mobile}
    <a class="btn btn-blue" href="/signup">Get a key<span class="arr" aria-hidden="true"></span></a>
  </div>
</header>`
}

function siteFooter() {
  const year = new Date().getFullYear()
  return `<footer class="site-foot">
  <div class="wrap">
    <div class="foot-top">
      <div class="foot-brand"><img src="/assets/logo.svg" alt="PlainFork" width="679" height="160"></div>
      <nav class="foot-cols" aria-label="Footer">
        <div>
          <h3>Product</h3>
          <a href="/demo">Demo</a>
          <a href="/docs">Docs</a>
          <a href="/pricing">Pricing</a>
          <a href="/connect">Connect</a>
        </div>
        <div>
          <h3>Account</h3>
          <a href="/signup">Free key</a>
          <a href="/login">Log in</a>
          <a href="/billing">Billing</a>
          <a href="/status">Status</a>
          <a href="mailto:hello@plainfork.com">Contact</a>
        </div>
        <div>
          <h3>Legal</h3>
          <a href="/support">Support</a>
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
          <a href="https://plainfork.com">plainfork.com</a>
        </div>
      </nav>
    </div>
    <div class="foot-bottom">
      <p>© ${year} PlainFork</p>
      <a href="mailto:hello@plainfork.com">hello@plainfork.com</a>
    </div>
  </div>
</footer>`
}

export function htmlPage(body, status = 200, options = {}) {
  const title = options.title ? `${escapeHtml(options.title)}` : 'PlainFork'
  const description = escapeHtml(options.description ?? 'A plain-writing check for drafts.')
  const doc = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
<meta name="theme-color" content="#F7F8FC">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<link rel="preload" href="/assets/fonts/inter-normal-400_600.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/page.css">
<script src="/page.js" defer></script>
</head>
<body class="ui-page">
<a class="skip" href="#main">Skip to content</a>
${siteHeader()}
<main id="main" class="ui-main">
  <div class="wrap">
${body}
  </div>
</main>
${siteFooter()}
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

export function pageHead(eyebrow, title, lede = '') {
  return `<header class="ui-head">
  <p class="eyebrow">${escapeHtml(eyebrow)}</p>
  <h1>${escapeHtml(title)}</h1>
  ${lede ? `<p class="ui-lede">${escapeHtml(lede)}</p>` : ''}
</header>`
}

export function statusPage(components, checkedAt) {
  const entries = Object.entries(components)
  let checked
  try {
    checked = `${new Date(checkedAt).toLocaleString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })} UTC`
  } catch {
    checked = checkedAt
  }
  const ok = entries.length > 0 && entries.every(([, state]) => state === 'operational')
  const label = ok ? 'Operational' : 'Degraded'
  const rows = entries
    .map(([name, state]) => {
      const clean = state === 'operational'
      return `<tr><td>${escapeHtml(name)}</td><td><span class="ui-status" data-state="${clean ? 'ok' : 'error'}">${escapeHtml(state)}</span></td></tr>`
    })
    .join('\n')
  return htmlPage(
    `
${pageHead('Status / live', 'System status.')}
<div class="ui-status-hero">
  <div><p class="ui-label">Current state</p><h2>${label}</h2></div>
  <span class="ui-status" data-state="${ok ? 'ok' : 'error'}">${label}</span>
</div>
<div class="ui-card ui-table-card">
  <table>
    <tr><th>Component</th><th>Status</th></tr>
    ${rows}
  </table>
</div>
<p class="ui-label" style="margin-top:18px">Checked ${escapeHtml(checked)}</p>`,
    200,
    { title: 'Status — PlainFork' },
  )
}

function planGrid(env) {
  const live = env.CHECKOUT_LIVE === 'true'
  const starter = escapeHtml(env.STRIPE_LINK_STARTER ?? '#')
  const team = escapeHtml(env.STRIPE_LINK_TEAM ?? '#')
  const starterAction = live
    ? `<a class="btn btn-blue" href="${starter}">Start<span class="arr" aria-hidden="true"></span></a>`
    : '<span class="ui-chip">Coming soon</span>'
  const teamAction = live
    ? `<a class="btn btn-blue" href="${team}">Start<span class="arr" aria-hidden="true"></span></a>`
    : '<span class="ui-chip">Coming soon</span>'
  return `<div class="ui-plans">
  <article class="ui-plan">
    <h2>Free</h2>
    <p class="ui-price">$0</p>
    <p class="ui-per">per month</p>
    <ul class="ui-plan-list"><li>16 patterns</li><li>API + MCP</li></ul>
    <a class="btn btn-blue" href="/signup">Get a key<span class="arr" aria-hidden="true"></span></a>
  </article>
  <article class="ui-plan ui-plan-featured">
    <h2>Starter</h2>
    <p class="ui-price">$19</p>
    <p class="ui-per">per month</p>
    <ul class="ui-plan-list"><li>16 patterns</li><li>API + MCP</li></ul>
    ${starterAction}
  </article>
  <article class="ui-plan">
    <h2>Team</h2>
    <p class="ui-price">$99</p>
    <p class="ui-per">per month</p>
    <ul class="ui-plan-list"><li>16 patterns</li><li>API + MCP</li></ul>
    ${teamAction}
  </article>
</div>`
}

export function landingPage(env) {
  return htmlPage(
    `
${pageHead('PlainFork / writing check', 'Make it plain.', 'Sixteen patterns. One pass.')}
${planGrid(env)}
<div class="ui-link-row">
  <a href="/signup">Free key</a>
  <a href="/billing">Billing</a>
  <a href="/status">Status</a>
  <a href="/connect">Connect</a>
  <a href="/docs">Docs</a>
</div>`,
    200,
    { title: 'PlainFork — Make it plain.' },
  )
}

export function pricingPage(env) {
  return htmlPage(
    `
${pageHead('Pricing / API + MCP', 'Priced by checks.', 'All plans use the same sixteen patterns.')}
${planGrid(env)}
<div class="ui-link-row">
  <a href="/signup">Free key</a>
  <a href="/billing">Billing</a>
  <a href="/docs">Docs</a>
</div>`,
    200,
    { title: 'Pricing — PlainFork' },
  )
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
  'Link each sentence to the one before it. When the next sentence adds a',
  'contrast, a cause, an example, or a result, open it with the transition that',
  'names the relation (however, therefore, for example, as a result). When it',
  'continues the same subject, carry one key noun over from the sentence before.',
  'Start a new paragraph when the subject really changes.',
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
  '16. Abrupt shift: a new subject with no transition and no shared word.',
  '',
  'Before sending long prose, check each sentence against this list and rewrite',
  'the parts that break it.',
  '',
  'Send the polished text only. The user does not see the draft or the flagged',
  'version, and one answer goes out, not a draft and a fix.',
].join('\n')

export const MCP_URL = 'https://api.plainfork.com/mcp'

/** One prompt a user can hand to an AI agent. The key is the only secret. */
export function aiCommandText(key) {
  const k = String(key ?? '') || 'tg_live_...'
  const config = JSON.stringify({
    mcpServers: {
      plainfork: {
        url: MCP_URL,
        headers: { Authorization: `Bearer ${k}` },
      },
    },
  })
  return [
    'Install the PlainFork MCP server.',
    '',
    'Name: plainfork',
    `URL: ${MCP_URL}`,
    `Header: Authorization: Bearer ${k}`,
    '',
    'Claude Code:',
    `claude mcp add --transport http plainfork ${MCP_URL} -H "Authorization: Bearer ${k}"`,
    '',
    'Other MCP clients:',
    "Merge this into the client's MCP config:",
    config,
    '',
    'Browser connectors:',
    `Add ${MCP_URL}, then approve.`,
    '',
    'Confirm plainfork is connected. Do not print the key.',
  ].join('\n')
}

/** Cursor install link. The config is base64 JSON, per Cursor's docs. */
export function cursorInstallUrl(key) {
  const config = { url: MCP_URL, headers: { Authorization: `Bearer ${key}` } }
  const encoded = btoa(JSON.stringify(config))
  return `cursor://anysphere.cursor-deeplink/mcp/install?name=plainfork&config=${encodeURIComponent(encoded)}`
}

/** VS Code install link. The whole config is URL-encoded JSON. */
export function vscodeInstallUrl(key) {
  const config = {
    name: 'plainfork',
    type: 'http',
    url: MCP_URL,
    headers: { Authorization: `Bearer ${key}` },
  }
  return `vscode:mcp/install?${encodeURIComponent(JSON.stringify(config))}`
}

export function oauthConsentPage({ clientName, redirectUri, params }) {
  const hidden = Object.entries(params)
    .filter(([, value]) => typeof value === 'string' && value !== '')
    .map(
      ([name, value]) =>
        `<input type="hidden" name="${escapeHtml(name)}" value="${escapeHtml(value)}">`,
    )
    .join('\n')
  let redirectHost
  try {
    redirectHost = new URL(redirectUri).host
  } catch {
    redirectHost = redirectUri
  }
  return htmlPage(
    `
${pageHead('Authorize / OAuth', 'Authorize a client.')}
<div class="ui-card ui-oauth">
  <table>
    <tr><th>Client</th><td>${escapeHtml(clientName)}</td></tr>
    <tr><th>Redirect</th><td>${escapeHtml(redirectHost)}</td></tr>
    <tr><th>Scope</th><td>prose.check</td></tr>
  </table>
  <form method="post" action="/oauth/authorize">
    ${hidden}
    <label class="ui-label" for="key">Key</label>
    <input class="ui-input" id="key" name="key" type="password" autocomplete="off" required>
    <div class="ui-actions"><button class="btn btn-blue" type="submit">Approve</button></div>
  </form>
</div>`,
    200,
    { title: 'Authorize — PlainFork' },
  )
}

export function connectPage() {
  return htmlPage(
    `
${pageHead('Connect / API + MCP', 'Connect a client.', 'Paste a key. Copy the AI command.')}
<div class="ui-connect-grid">
  <section class="ui-card">
    <div class="ui-card-head"><h2>Key</h2><span class="ui-label">Bearer</span></div>
    <label class="ui-label" for="key">API key</label>
    <input class="ui-input ui-input-mono" id="key" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="tg_live_...">
    <div class="ui-copy-grid">
      <button class="btn btn-blue btn-wide" id="copy-ai">Copy AI command</button>
      <button class="btn btn-outline" id="copy-key">Copy key</button>
      <button class="btn btn-outline" id="copy-command">Copy Claude Code command</button>
      <button class="btn btn-outline" id="copy-cursor">Copy Cursor config</button>
      <button class="btn btn-outline" id="copy-curl">Copy curl</button>
      <button class="btn btn-outline" id="copy-connector">Copy connector URL</button>
      <button class="btn btn-outline" id="copy-instructions">Copy writing instructions</button>
    </div>
    <div class="ui-status-line"><span class="ui-label">Status</span><span class="ui-status" id="status">ready</span></div>
  </section>
  <section class="ui-card ui-card-dark">
    <div class="ui-card-head"><h2>Endpoint</h2><span class="ui-label">MCP</span></div>
    <p class="ui-endpoint">https://api.plainfork.com/mcp</p>
    <div class="ui-actions">
      <a class="btn btn-lime" id="add-cursor" href="#" aria-disabled="true">Add to Cursor</a>
      <a class="btn btn-lime" id="add-vscode" href="#" aria-disabled="true">Add to VS Code</a>
    </div>
    <table class="ui-client-table">
      <tr><th>Client</th><th>Steps</th></tr>
      <tr><td>Claude Code</td><td>2: copy AI command, paste in Terminal</td></tr>
      <tr><td>Cursor</td><td>1: Add to Cursor, approve</td></tr>
      <tr><td>VS Code</td><td>1: Add to VS Code, approve</td></tr>
      <tr><td>Claude web / Desktop</td><td>4: Settings, Connectors, add URL, approve</td></tr>
      <tr><td>ChatGPT</td><td>4: developer mode, add connector URL, approve</td></tr>
    </table>
  </section>
</div>
<section class="ui-card ui-command-card">
  <div class="ui-card-head"><h2>AI command</h2><button class="btn btn-outline" id="select-ai" type="button">Select</button></div>
  <pre class="ui-command" id="preview" tabindex="0" aria-label="AI command"></pre>
</section>
<script>
const MCP = ${JSON.stringify(MCP_URL)}
const hashKey = new URLSearchParams(location.hash.slice(1)).get('key')
const keyInput = document.getElementById('key')
const preview = document.getElementById('preview')
const status = document.getElementById('status')
const addCursor = document.getElementById('add-cursor')
const addVscode = document.getElementById('add-vscode')
const instructions = ${JSON.stringify(CHAT_INSTRUCTIONS)}
if (hashKey) keyInput.value = hashKey

function key() { return keyInput.value.trim() }
function shownKey() { return key() || 'tg_live_...' }
function command() { return 'claude mcp add --transport http plainfork ' + MCP + ' -H "Authorization: Bearer ' + key() + '"' }
function cursor() { return JSON.stringify({ mcpServers: { 'plainfork': { url: MCP, headers: { Authorization: 'Bearer ' + key() } } } }, null, 2) }
function curl() { return 'curl -X POST https://api.plainfork.com/v1/check -H "Authorization: Bearer ' + key() + '" -H "content-type: application/json" -d \\'{"text":"Sample text."}\\'' }
function aiCommand() {
  const k = shownKey()
  const config = JSON.stringify({ mcpServers: { 'plainfork': { url: MCP, headers: { Authorization: 'Bearer ' + k } } } })
  return [
    'Install the PlainFork MCP server.',
    '',
    'Name: plainfork',
    'URL: ' + MCP,
    'Header: Authorization: Bearer ' + k,
    '',
    'Claude Code:',
    'claude mcp add --transport http plainfork ' + MCP + ' -H "Authorization: Bearer ' + k + '"',
    '',
    'Other MCP clients:',
    "Merge this into the client's MCP config:",
    config,
    '',
    'Browser connectors:',
    'Add ' + MCP + ', then approve.',
    '',
    'Confirm plainfork is connected. Do not print the key.',
  ].join('\\n')
}
function cursorLink() {
  const config = { url: MCP, headers: { Authorization: 'Bearer ' + key() } }
  return 'cursor://anysphere.cursor-deeplink/mcp/install?name=plainfork&config=' + encodeURIComponent(btoa(JSON.stringify(config)))
}
function vscodeLink() {
  const config = { name: 'plainfork', type: 'http', url: MCP, headers: { Authorization: 'Bearer ' + key() } }
  return 'vscode:mcp/install?' + encodeURIComponent(JSON.stringify(config))
}
function setStatus(text, state) {
  status.textContent = text
  status.dataset.state = state || ''
}
function fallbackCopy(text) {
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.top = '-1000px'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  area.setSelectionRange(0, area.value.length)
  let ok = false
  try { ok = document.execCommand('copy') } catch {}
  area.remove()
  return ok
}
async function copy(text, label, needsKey = true) {
  if (needsKey && key() === '') { setStatus('missing key', 'error'); return }
  let ok = false
  if (navigator.clipboard && window.isSecureContext) {
    try { await navigator.clipboard.writeText(text); ok = true } catch {}
  }
  if (!ok) ok = fallbackCopy(text)
  if (ok) setStatus('copied ' + label, 'ok')
  else setStatus('copy failed', 'error')
}
function sync() {
  preview.textContent = aiCommand()
  if (key() === '') {
    addCursor.removeAttribute('href')
    addVscode.removeAttribute('href')
    addCursor.setAttribute('aria-disabled', 'true')
    addVscode.setAttribute('aria-disabled', 'true')
  } else {
    addCursor.href = cursorLink()
    addVscode.href = vscodeLink()
    addCursor.removeAttribute('aria-disabled')
    addVscode.removeAttribute('aria-disabled')
  }
}
function selectCommand() {
  const range = document.createRange()
  range.selectNodeContents(preview)
  const selection = window.getSelection()
  selection.removeAllRanges()
  selection.addRange(range)
  setStatus('selected', 'ok')
}
keyInput.addEventListener('input', sync)
document.getElementById('copy-ai').addEventListener('click', () => copy(aiCommand(), 'AI command'))
document.getElementById('copy-key').addEventListener('click', () => copy(key(), 'key'))
document.getElementById('copy-command').addEventListener('click', () => copy(command(), 'command'))
document.getElementById('copy-cursor').addEventListener('click', () => copy(cursor(), 'config'))
document.getElementById('copy-curl').addEventListener('click', () => copy(curl(), 'curl'))
document.getElementById('copy-instructions').addEventListener('click', () => copy(instructions, 'instructions', false))
document.getElementById('copy-connector').addEventListener('click', () => copy(MCP, 'connector URL', false))
document.getElementById('select-ai').addEventListener('click', selectCommand)
addCursor.addEventListener('click', (event) => { if (key() === '') event.preventDefault() })
addVscode.addEventListener('click', (event) => { if (key() === '') event.preventDefault() })
sync()
</script>`,
    200,
    { title: 'Connect — PlainFork' },
  )
}

export function loginPage() {
  return htmlPage(
    `
${pageHead('Account / one email', 'Log in.')}
<div class="ui-signup-grid">
  <section class="ui-card ui-card-blue ui-offer">
    <p class="ui-label">Free</p>
    <p class="ui-big">$0</p>
    <p class="ui-per">per month</p>
    <ul class="ui-offer-list"><li>16 patterns</li><li>API + MCP</li></ul>
  </section>
  <section class="ui-card ui-form-card">
    <div class="ui-card-head"><h2>Email</h2><span class="ui-label">Magic link</span></div>
    <form id="login-form" novalidate>
      <label class="ui-label" for="email">Email</label>
      <input class="ui-input" id="email" name="email" type="email" autocomplete="email" required>
      <div class="ui-actions"><button class="btn btn-blue" type="submit">Email me a link<span class="arr" aria-hidden="true"></span></button></div>
    </form>
    <div class="ui-status-line"><span class="ui-label">Status</span><span class="ui-status" id="status">ready</span></div>
  </section>
</div>
<script>
const form = document.getElementById('login-form')
const status = document.getElementById('status')
form.addEventListener('submit', async (event) => {
  event.preventDefault()
  status.dataset.state = ''
  status.textContent = 'sending'
  try {
    const res = await fetch('/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: document.getElementById('email').value }),
    })
    const data = await res.json()
    if (!res.ok) {
      status.dataset.state = 'error'
      status.textContent = data.error ? data.error.code : 'error'
      return
    }
    status.dataset.state = 'ok'
    status.textContent = data.emailed === 'sent' ? 'check email' : 'email failed'
  } catch {
    status.dataset.state = 'error'
    status.textContent = 'error'
  }
})
</script>`,
    200,
    { title: 'Log in — PlainFork' },
  )
}

export const signupPage = loginPage

function statusToken(row) {
  return row.revoked_at == null ? 'active' : 'revoked'
}

function keyRow(row) {
  const id = escapeHtml(row.id)
  const label = row.name ? escapeHtml(row.name) : 'key'
  const created = escapeHtml(String(row.created_at ?? '').slice(0, 10))
  const used = row.last_used_at ? escapeHtml(String(row.last_used_at).slice(0, 10)) : '-'
  const state = statusToken(row)
  const action =
    state === 'active'
      ? `<form method="post" action="/account/keys/revoke"><input type="hidden" name="id" value="${id}"><button class="ui-sample" type="submit">Revoke</button></form>`
      : ''
  const hint = escapeHtml(row.key_hint ?? row.keyHint ?? '')
  return `<tr><td>${label}</td><td><code>tg_live_...${hint}</code></td><td>${created}</td><td>${used}</td><td><span class="ui-status" data-state="${state === 'active' ? 'ok' : 'error'}">${state}</span></td><td>${action}</td></tr>`
}

export function accountPage({ user, keys, used }) {
  const active = keys.filter((row) => row.revoked_at == null)
  const rows =
    keys.length === 0 ? '<tr><td colspan="6">0 keys</td></tr>' : keys.map(keyRow).join('')
  return htmlPage(
    `
${pageHead('Account', 'Your account.')}
<div class="ui-card ui-table-card">
  <table>
    <tr><th>Email</th><td>${escapeHtml(user.email)}</td></tr>
    <tr><th>Plan</th><td>${escapeHtml(active[0]?.plan ?? 'free')}</td></tr>
    <tr><th>Checks this month</th><td>${(Number(used) || 0).toLocaleString('en-US')}</td></tr>
    <tr><th>Active keys</th><td>${active.length}</td></tr>
  </table>
</div>
<div class="ui-card ui-table-card">
  <div class="ui-card-head"><h2>Keys</h2><span class="ui-label">${keys.length}</span></div>
  <table>
    <thead><tr><th>Name</th><th>Key</th><th>Created</th><th>Last used</th><th>Status</th><th></th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
</div>
<div class="ui-actions">
  <form method="post" action="/account/keys"><button class="btn btn-blue" type="submit">New key</button></form>
  ${active.length > 0 ? '<form method="post" action="/account/keys/rotate"><button class="btn btn-outline" type="submit">Rotate key</button></form>' : ''}
  <form method="post" action="/logout"><button class="btn btn-outline" type="submit">Log out</button></form>
  <form method="post" action="/logout-all"><button class="btn btn-outline" type="submit">Log out everywhere</button></form>
</div>
<div class="ui-link-row"><a href="/billing">Billing</a><a href="/docs">Docs</a><a href="/status">Status</a></div>`,
    200,
    { title: 'Account — PlainFork' },
  )
}

const COPY_SCRIPT = `
<script>
const status = document.getElementById('status')
function setStatus(text, state) {
  status.textContent = text
  status.dataset.state = state || ''
}
async function copy(text) {
  let ok = false
  if (navigator.clipboard && window.isSecureContext) {
    try { await navigator.clipboard.writeText(text); ok = true } catch {}
  }
  if (!ok) {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.top = '-1000px'
    document.body.appendChild(area)
    area.select()
    try { ok = document.execCommand('copy') } catch {}
    area.remove()
  }
  setStatus(ok ? 'copied' : 'copy failed', ok ? 'ok' : 'error')
}
document.getElementById('copy-key').addEventListener('click', () => copy(document.getElementById('key').textContent.trim()))
</script>`

export function keyPage({ key, plan, email }) {
  return htmlPage(
    `
${pageHead('Key / shown once', 'Your key.')}
<div class="ui-card ui-table-card">
  <table>
    <tr><th>Key</th><td><code id="key">${escapeHtml(key)}</code></td></tr>
    <tr><th>Plan</th><td>${escapeHtml(plan)}</td></tr>
    <tr><th>Email</th><td>${escapeHtml(email)}</td></tr>
    <tr><th>Key status</th><td><span class="ui-status" data-state="ok">shown once</span></td></tr>
  </table>
</div>
<div class="ui-actions">
  <button class="btn btn-blue" id="copy-key" type="button">Copy key</button>
  <a class="btn btn-outline" href="/connect#key=${escapeHtml(key)}">Open connect</a>
  <a class="btn btn-outline" href="/account">Account</a>
</div>
<div class="ui-status-line"><span class="ui-label">Status</span><span class="ui-status" id="status">ready</span></div>
${COPY_SCRIPT}`,
    200,
    { title: 'Key — PlainFork' },
  )
}

export function messagePage({
  eyebrow,
  title,
  status,
  state = 'error',
  href = '/login',
  action = 'Log in',
}) {
  return htmlPage(
    `
${pageHead(eyebrow, title)}
<div class="ui-card ui-table-card">
  <table><tr><th>Status</th><td><span class="ui-status" data-state="${escapeHtml(state)}">${escapeHtml(status)}</span></td></tr></table>
</div>
<div class="ui-actions"><a class="btn btn-blue" href="${escapeHtml(href)}">${escapeHtml(action)}</a></div>`,
    200,
    { title: `${title} — PlainFork` },
  )
}

export function demoPage() {
  return htmlPage(
    `
${pageHead('Demo / no key', 'Check a draft.', 'The demo needs no key. Text is checked in memory.')}
<div class="ui-demo-grid">
  <section class="ui-card">
    <div class="ui-card-head"><h2>Draft</h2><span class="ui-label">20k max</span></div>
    <label class="ui-label" for="text">Text</label>
    <textarea class="ui-textarea" id="text" rows="10"></textarea>
    <div class="ui-actions">
      <button class="btn btn-blue" id="check">Check<span class="arr" aria-hidden="true"></span></button>
      <button class="ui-sample" id="sample" type="button">Sample</button>
    </div>
  </section>
  <section class="ui-card ui-result" id="result" data-state="idle" aria-live="polite">
    <div class="ui-result-head"><span class="ui-dot" aria-hidden="true"></span><h2 id="result-title">Ready</h2><span class="ui-label">Result</span></div>
    <table>
      <tr><th>Flag</th><td><span id="flag">-</span></td></tr>
      <tr><th>Tics</th><td><span id="tics">-</span></td></tr>
      <tr><th>Evidence</th><td><span id="evidence">-</span></td></tr>
      <tr><th>Reading</th><td><span id="reading">-</span></td></tr>
      <tr><th>Status</th><td><span class="ui-status" id="status">ready</span></td></tr>
    </table>
  </section>
</div>
<script>
const button = document.getElementById('check')
const result = document.getElementById('result')
const resultTitle = document.getElementById('result-title')
document.getElementById('sample').addEventListener('click', () => {
  document.getElementById('text').value = 'The system usually caches a copy for the next request.'
  document.getElementById('text').focus()
})
button.addEventListener('click', async () => {
  const status = document.getElementById('status')
  result.dataset.state = 'busy'
  resultTitle.textContent = 'Checking'
  status.dataset.state = ''
  status.textContent = 'checking'
  try {
    const res = await fetch('/demo/check', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: document.getElementById('text').value }),
    })
    const data = await res.json()
    const flagged = Boolean(data.flag)
    document.getElementById('flag').textContent = res.ok ? String(flagged) : '-'
    document.getElementById('tics').textContent = (data.names || []).join(', ') || '-'
    document.getElementById('evidence').textContent = (data.evidence || [])[0] || '-'
    document.getElementById('reading').textContent = data.reading ? data.reading.grade : '-'
    if (res.ok) {
      result.dataset.state = flagged ? 'flag' : 'clean'
      resultTitle.textContent = flagged ? 'Flagged' : 'Clean'
      status.dataset.state = 'ok'
      status.textContent = flagged ? 'flag' : 'clean'
    } else {
      result.dataset.state = 'error'
      resultTitle.textContent = 'Error'
      status.dataset.state = 'error'
      status.textContent = data.error ? data.error.code : 'error'
    }
  } catch {
    result.dataset.state = 'error'
    resultTitle.textContent = 'Error'
    status.dataset.state = 'error'
    status.textContent = 'error'
  }
})
</script>`,
    200,
    { title: 'Demo — PlainFork' },
  )
}

export function billingPage() {
  return htmlPage(
    `
${pageHead('Billing / plans', 'Billing.', 'Plan changes are handled by email.')}
<h2>Manage</h2>
<div class="ui-card ui-table-card">
  <table>
    <tr><th>Plan changes</th><td><a href="mailto:hello@plainfork.com">Email hello@plainfork.com</a></td></tr>
    <tr><th>Cancellation</th><td><a href="mailto:hello@plainfork.com">Email hello@plainfork.com</a></td></tr>
    <tr><th>Invoices</th><td>Stripe receipt email</td></tr>
  </table>
</div>
<div class="ui-link-row"><a href="/pricing">Plans</a><a href="/status">Status</a></div>`,
    200,
    { title: 'Billing — PlainFork' },
  )
}

export function docsPage() {
  return htmlPage(
    `
${pageHead('Docs / API + MCP', 'Docs.', 'One check endpoint. One MCP server.')}
<div class="ui-docs-layout">
  <aside class="ui-side" aria-label="Docs sections">
    <span class="ui-side-label">Sections</span>
    <a href="#quickstart">Quickstart</a>
    <a href="#auth">Auth</a>
    <a href="#connectors">MCP connectors</a>
    <a href="#routes">Routes</a>
    <a href="#check">Check</a>
    <a href="#quotas">Quotas</a>
    <a href="#mcp">MCP</a>
    <a href="#errors">Errors</a>
    <a href="#limits">Limits</a>
  </aside>
  <article class="ui-docs-content">
    <h2 id="quickstart">Quickstart</h2>
    <pre><code>curl -X POST https://api.plainfork.com/v1/check \\
  -H "Authorization: Bearer tg_live_..." \\
  -H "content-type: application/json" \\
  -d '{"text":"The system usually caches a copy for the next request."}'</code></pre>

    <h2 id="auth">Auth</h2>
    <p>Every check and MCP call needs a key of the form <code>tg_live_...</code>.</p>
    <pre><code>Authorization: Bearer tg_live_...</code></pre>

    <h2 id="connectors">MCP connectors</h2>
    <p>MCP clients that support OAuth add the server by URL. The endpoint
    advertises its authorization server metadata, registers clients dynamically,
    and issues bearer tokens after a key entry and an Approve click.</p>
    <pre><code>https://api.plainfork.com/mcp</code></pre>
    <p><a href="/connect">Open connect</a> for a copy-ready AI command and
    one-click install links for Cursor and VS Code.</p>

    <h2 id="routes">Routes</h2>
    <table>
      <tr><th>Route</th><th>Method</th><th>Auth</th></tr>
      <tr><td>/health</td><td>GET</td><td>none</td></tr>
      <tr><td>/v1/tics</td><td>GET</td><td>none</td></tr>
      <tr><td>/v1/check</td><td>POST</td><td>key</td></tr>
      <tr><td>/mcp</td><td>POST</td><td>key</td></tr>
    </table>

    <h2 id="check">Check</h2>
    <pre><code>POST /v1/check
{"text": "..."}</code></pre>
    <p>The reply has <code>flag</code>, <code>tics</code>, <code>names</code>,
    <code>evidence</code>, <code>fix</code>, <code>message</code>,
    <code>reading</code>, <code>source</code>, <code>guide</code>, and
    <code>ms</code>.</p>

    <h2 id="quotas">Quotas</h2>
    <table>
      <tr><th>Plan</th><th>Price</th></tr>
      <tr><td>Starter</td><td>$19</td></tr>
      <tr><td>Team</td><td>$99</td></tr>
    </table>
    <p>Responses carry <code>x-quota-limit</code> and
    <code>x-quota-remaining</code>. A used-up month returns 429 with
    <code>Retry-After</code>.</p>

    <h2 id="mcp">MCP</h2>
    <pre><code>claude mcp add --transport http plainfork https://api.plainfork.com/mcp \\
  -H "Authorization: Bearer tg_live_..."</code></pre>
    <p>Tools: <code>check_prose</code>, <code>get_style_contract</code>,
    <code>get_essay_brief</code>, <code>list_tics</code>.</p>

    <h2 id="errors">Errors</h2>
    <table>
      <tr><th>Status</th><th>Code</th></tr>
      <tr><td>400</td><td>invalid_json, invalid_text, invalid_request</td></tr>
      <tr><td>401</td><td>missing_key, invalid_key</td></tr>
      <tr><td>413</td><td>text_too_large, body_too_large</td></tr>
      <tr><td>415</td><td>unsupported_media_type</td></tr>
      <tr><td>429</td><td>quota_exceeded</td></tr>
    </table>

    <h2 id="limits">Limits</h2>
    <p>Text up to 20,000 characters. Body up to 1 MB. Checks use deterministic
    rules only; no model runs on the server.</p>
  </article>
</div>`,
    200,
    { title: 'Docs — PlainFork' },
  )
}

export function privacyPage() {
  return htmlPage(
    `
${pageHead('Legal / privacy', 'Privacy.', 'What is stored, what is not.')}
<div class="ui-legal-layout">
  <aside class="ui-side">
    <span class="ui-side-label">Privacy</span>
    <div class="ui-legal-meta"><span>Effective <strong>3 December 2026</strong></span><span>Contact <strong>hello@plainfork.com</strong></span></div>
  </aside>
  <article class="ui-legal-content">
    <h2>Text you check</h2>
    <p>The text you send to the checker is held in memory while a reply is built,
    then discarded. It is not written to the database, is not logged, and is not
    used to train a model. No model runs on the server.</p>
    <h2>Account data</h2>
    <p>An account stores the email address, plan, subscription id, key hashes, and
    monthly call counts. Only a SHA-256 hash of each API key is stored. The
    plaintext key is shown once and cannot be recovered.</p>
    <h2>Request metadata</h2>
    <p>A reply carries a request id, status, size, timing, and the key id. Request
    bodies and checked text never enter these fields. Cloudflare processes network
    metadata for delivery under its own policy.</p>
    <h2>Payments</h2>
    <p>Stripe processes payments. Card details go to Stripe and never reach this
    service. We store the Stripe customer and subscription ids so billing and
    cancellation work.</p>
    <h2>Email</h2>
    <p>Resend delivers login links and key emails. The email address and the message
    content pass through Resend for delivery.</p>
    <h2>Service providers</h2>
    <p>Cloudflare hosts the Worker, the D1 database, and the assets. Stripe handles
    payments. Resend handles email. These providers receive only the data needed
    for their part of the service.</p>
    <h2>Retention</h2>
    <p>Account data is kept while the account is open. Monthly usage counts are kept
    for the life of the key. When you delete the account, the email, keys, and
    usage counts are removed. Checked text has no retention period because it is
    never stored.</p>
    <h2>Your controls</h2>
    <p>Revoke any key from the <a href="/account">account page</a>. Email
    <a href="mailto:hello@plainfork.com">hello@plainfork.com</a> to delete the
    account and its data.</p>
    <h2>Cookies</h2>
    <p>One session cookie keeps you logged in. There is no analytics cookie and no
    tracking script.</p>
    <h2>Contact</h2>
    <p>Questions about this policy:
    <a href="mailto:hello@plainfork.com">hello@plainfork.com</a>.</p>
  </article>
</div>`,
    200,
    { title: 'Privacy — PlainFork' },
  )
}

export function termsPage() {
  return htmlPage(
    `
${pageHead('Legal / terms', 'Terms.', 'The rules for using the service.')}
<div class="ui-legal-layout">
  <aside class="ui-side">
    <span class="ui-side-label">Terms</span>
    <div class="ui-legal-meta"><span>Effective <strong>3 December 2026</strong></span><span>Contact <strong>hello@plainfork.com</strong></span></div>
  </aside>
  <article class="ui-legal-content">
    <h2>Service</h2>
    <p>PlainFork checks prose against a fixed set of writing patterns and returns a
    verdict, evidence, a rewrite rule, and a reading grade. Results are estimates,
    not guarantees of quality or correctness.</p>
    <h2>Accounts and keys</h2>
    <p>You need an account and an API key for the checker API and the MCP server. You
    can hold several keys; rotating revokes the active keys and mints a new one. A
    revoked key stops working immediately. Do not share a key outside your
    organization, and do not resell access without a written agreement.</p>
    <h2>Quotas</h2>
    <p>Each plan has a monthly call limit. The limit resets at the start of the
    month, in UTC. A request over the limit returns 429 with Retry-After.</p>
    <h2>Billing</h2>
    <p>Paid plans renew monthly until cancelled. Prices and taxes are shown at
    checkout. Stripe processes payments and invoices. Cancel any time in the Stripe
    portal; the key drops to the free tier at the end of the paid period.</p>
    <h2>Acceptable use</h2>
    <p>Do not use the service to break the law, to attack the service or another
    system, to check content you have no right to process, or to resell access
    without a written agreement. We may revoke a key for abuse.</p>
    <h2>Availability</h2>
    <p>The service is provided as is, without warranties. We may change, pause, or
    stop a feature. Planned changes are noted on the
    <a href="/status">status page</a> when they affect availability.</p>
    <h2>Liability</h2>
    <p>Our liability is limited to the amount paid in the last three months.</p>
    <h2>Changes</h2>
    <p>We may update these terms. Continued use after a change means acceptance.</p>
    <h2>Contact</h2>
    <p><a href="mailto:hello@plainfork.com">hello@plainfork.com</a></p>
  </article>
</div>`,
    200,
    { title: 'Terms — PlainFork' },
  )
}

export function supportPage() {
  return htmlPage(
    `
${pageHead('Support / contact', 'Support.', 'How to get help.')}
<div class="ui-legal-layout">
  <aside class="ui-side">
    <span class="ui-side-label">Support</span>
    <div class="ui-legal-meta"><span>Email <strong>hello@plainfork.com</strong></span><span>Reply <strong>3 business days</strong></span></div>
  </aside>
  <article class="ui-legal-content">
    <h2>Contact</h2>
    <p>Email <a href="mailto:hello@plainfork.com">hello@plainfork.com</a>. Include the request id from an API reply when one failed.</p>
    <h2>Keys and billing</h2>
    <p><a href="/account">Account</a> lists keys and usage. <a href="/billing">Billing</a> opens the Stripe portal for plan changes and invoices.</p>
    <h2>Service status</h2>
    <p><a href="/status">Status</a> reports the API, database, email, and payments.</p>
    <h2>Security</h2>
    <p>Report a vulnerability to the same address. Do not open a public issue.</p>
  </article>
</div>`,
    200,
    { title: 'Support — PlainFork' },
  )
}

export function welcomePage({ key, plan, email, emailed }) {
  return htmlPage(
    `
${pageHead('Checkout / complete', 'Your key.', 'Shown once. It is also sent by email.')}
<div class="ui-card ui-table-card">
  <table>
    <tr><th>Key</th><td><code id="key">${escapeHtml(key)}</code></td></tr>
    <tr><th>Plan</th><td>${escapeHtml(plan)}</td></tr>
    <tr><th>Email</th><td>${escapeHtml(email)}</td></tr>
    <tr><th>Email status</th><td><span class="ui-status" data-state="${emailed === 'sent' ? 'ok' : 'error'}">${escapeHtml(emailed)}</span></td></tr>
    <tr><th>Key status</th><td><span class="ui-status" data-state="ok">shown once</span></td></tr>
  </table>
</div>
<div class="ui-actions">
  <button class="btn btn-blue" id="copy-ai">Copy AI command</button>
  <button class="btn btn-outline" id="copy-key">Copy key</button>
  <a class="btn btn-outline" href="/connect#key=${escapeHtml(key)}">Open connect</a>
</div>
<div class="ui-status-line"><span class="ui-label">Status</span><span class="ui-status" id="status">ready</span></div>
<section class="ui-card ui-command-card">
  <div class="ui-card-head"><h2>AI command</h2><button class="btn btn-outline" id="select-ai" type="button">Select</button></div>
  <pre class="ui-command" id="preview" tabindex="0" aria-label="AI command">${escapeHtml(aiCommandText(key))}</pre>
</section>
<div class="ui-link-row"><a href="/docs">Docs</a><a href="/connect">Connect</a><a href="/billing">Billing</a></div>
<script>
const status = document.getElementById('status')
const preview = document.getElementById('preview')
function setStatus(text, state) {
  status.textContent = text
  status.dataset.state = state || ''
}
function fallbackCopy(text) {
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.top = '-1000px'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  area.setSelectionRange(0, area.value.length)
  let ok = false
  try { ok = document.execCommand('copy') } catch {}
  area.remove()
  return ok
}
async function copy(text, label) {
  let ok = false
  if (navigator.clipboard && window.isSecureContext) {
    try { await navigator.clipboard.writeText(text); ok = true } catch {}
  }
  if (!ok) ok = fallbackCopy(text)
  if (ok) setStatus('copied ' + label, 'ok')
  else setStatus('copy failed', 'error')
}
function selectCommand() {
  const range = document.createRange()
  range.selectNodeContents(preview)
  const selection = window.getSelection()
  selection.removeAllRanges()
  selection.addRange(range)
  setStatus('selected', 'ok')
}
document.getElementById('copy-ai').addEventListener('click', () => copy(preview.textContent, 'AI command'))
document.getElementById('copy-key').addEventListener('click', () => copy(document.getElementById('key').textContent.trim(), 'key'))
document.getElementById('select-ai').addEventListener('click', selectCommand)
</script>`,
    200,
    { title: 'Your key — PlainFork' },
  )
}
