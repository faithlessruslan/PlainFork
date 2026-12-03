/**
 * Transactional email through Resend. Plain fetch, no SDK.
 *
 * The messages are multipart: a text part and an HTML part that uses the site
 * palette. All CSS is inline because mail clients drop <style> blocks.
 */

const FONT = "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif"
const MONO = "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
const PAPER = '#F7F8FC'
const SURFACE = '#FFFFFF'
const LINE = '#E4E8F2'
const INK = '#0A0C10'
const MUTED = '#5A6475'
const BLUE = '#2947FF'
const LIME = '#D2F86B'
const NAVY = '#0B1222'

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function shell({ title, preheader, eyebrow, heading, body }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:${PAPER};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${PAPER};">
  <tr>
    <td align="center" style="padding:36px 16px;">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:100%;">
        <tr>
          <td style="padding:0 0 20px 2px;font-family:${FONT};font-size:19px;font-weight:700;letter-spacing:-0.02em;color:${INK};">
            PlainFork<span style="color:${BLUE};">.</span>
          </td>
        </tr>
        <tr>
          <td style="background:${SURFACE};border:1px solid ${LINE};border-radius:14px;padding:34px 34px 30px;">
            <p style="margin:0 0 14px;font-family:${MONO};font-size:10px;letter-spacing:0.14em;text-transform:uppercase;color:${MUTED};">${escapeHtml(eyebrow)}</p>
            <h1 style="margin:0 0 26px;font-family:${FONT};font-size:28px;line-height:1.15;font-weight:600;letter-spacing:-0.03em;color:${INK};">${escapeHtml(heading)}</h1>
            ${body}
          </td>
        </tr>
        <tr>
          <td style="padding:20px 2px 0;font-family:${FONT};font-size:12px;line-height:1.6;color:${MUTED};">
            <a href="https://plainfork.com" style="color:${MUTED};text-decoration:none;">PlainFork</a>
            <span style="color:#B9C0CE;">/</span>
            <a href="https://plainfork.com/docs" style="color:${MUTED};text-decoration:none;">Docs</a>
            <span style="color:#B9C0CE;">/</span>
            <a href="https://plainfork.com/status" style="color:${MUTED};text-decoration:none;">Status</a>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`
}

function detailRow(label, value, last = false) {
  const edge = last ? '' : `border-bottom:1px solid ${LINE};`
  return `<tr>
  <td style="padding:12px 0;${edge}font-family:${FONT};font-size:12px;color:${MUTED};">${escapeHtml(label)}</td>
  <td align="right" style="padding:12px 0;${edge}font-family:${FONT};font-size:13px;font-weight:500;color:${INK};">${escapeHtml(value)}</td>
</tr>`
}

function keyBlock(key) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${NAVY};border-radius:10px;">
  <tr>
    <td style="padding:18px 20px;border-left:4px solid ${LIME};">
      <div style="font-family:${MONO};font-size:9px;letter-spacing:0.14em;text-transform:uppercase;color:#9AA6C4;">Key</div>
      <div style="margin-top:6px;font-family:${MONO};font-size:14px;line-height:1.5;color:#FFFFFF;word-break:break-all;">${escapeHtml(key)}</div>
    </td>
  </tr>
</table>`
}

function button(href, label) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0">
  <tr>
    <td style="border-radius:9px;background:${BLUE};">
      <a href="${escapeHtml(href)}" style="display:inline-block;padding:14px 24px;font-family:${FONT};font-size:14px;font-weight:600;line-height:1;color:#FFFFFF;text-decoration:none;border-radius:9px;">${escapeHtml(label)}</a>
    </td>
  </tr>
</table>`
}

function linkBlock(href, label) {
  return `<p style="margin:0 0 8px;font-family:${MONO};font-size:9px;letter-spacing:0.14em;text-transform:uppercase;color:${MUTED};">${escapeHtml(label)}</p>
<p style="margin:0;font-family:${MONO};font-size:12px;line-height:1.6;word-break:break-all;"><a href="${escapeHtml(href)}" style="color:${BLUE};text-decoration:none;">${escapeHtml(href)}</a></p>`
}

/**
 * Send the API key to a buyer. Best effort: the welcome page still shows the
 * key when email fails.
 */
export async function sendKeyEmail({
  apiKey,
  from,
  to,
  key,
  plan,
  docsUrl = 'https://plainfork.com/docs',
  connectUrl = 'https://plainfork.com/connect',
  fetchImpl = fetch,
}) {
  if (typeof apiKey !== 'string' || apiKey === '') return { ok: false, error: 'missing api key' }
  if (typeof to !== 'string' || to.trim() === '') return { ok: false, error: 'missing recipient' }
  const connect = `${connectUrl}#key=${key}`
  const text = [
    'PlainFork',
    '',
    'Your key.',
    '',
    key,
    '',
    `Plan: ${plan}`,
    `Email: ${to}`,
    '',
    `Open connect: ${connect}`,
    `Docs: ${docsUrl}`,
    '',
    'https://plainfork.com',
  ].join('\n')
  const html = shell({
    title: 'Your PlainFork API key',
    preheader: 'Your PlainFork API key is ready.',
    eyebrow: 'API key / 01',
    heading: 'Your key.',
    body: `${keyBlock(key)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 28px;">
${detailRow('Plan', plan)}
${detailRow('Email', to, true)}
</table>
${button(connect, 'Open connect')}
<p style="margin:18px 0 0;font-family:${FONT};font-size:12px;"><a href="${escapeHtml(docsUrl)}" style="color:${BLUE};text-decoration:none;">Docs</a></p>`,
  })
  const response = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${apiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      reply_to: 'hello@plainfork.com',
      subject: 'Your PlainFork API key',
      text,
      html,
    }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    return { ok: false, error: String(data?.message ?? `resend status ${response.status}`) }
  }
  return { ok: true, id: String(data?.id ?? '') }
}

/**
 * Send a one-time login link. The token is in the URL, so the link must be
 * short-lived and single use.
 */
export async function sendMagicLinkEmail({
  apiKey,
  from,
  to,
  url,
  fetchImpl = fetch,
}) {
  if (typeof apiKey !== 'string' || apiKey === '') return { ok: false, error: 'missing api key' }
  if (typeof to !== 'string' || to.trim() === '') return { ok: false, error: 'missing recipient' }
  if (typeof url !== 'string' || url === '') return { ok: false, error: 'missing link' }
  const text = [
    'PlainFork',
    '',
    'Log in to PlainFork:',
    '',
    url,
    '',
    'The link works once and expires in 15 minutes.',
    '',
    'https://plainfork.com',
  ].join('\n')
  const html = shell({
    title: 'Your PlainFork login link',
    preheader: 'Your one-time login link.',
    eyebrow: 'Account / 01',
    heading: 'Log in to PlainFork.',
    body: `${button(url, 'Log in')}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 26px;">
${detailRow('Expires', '15 minutes', true)}
</table>
${linkBlock(url, 'Link')}`,
  })
  const response = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${apiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      reply_to: 'hello@plainfork.com',
      subject: 'Your PlainFork login link',
      text,
      html,
    }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    return { ok: false, error: String(data?.message ?? `resend status ${response.status}`) }
  }
  return { ok: true, id: String(data?.id ?? '') }
}
