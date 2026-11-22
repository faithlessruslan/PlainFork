/**
 * Transactional email through Resend. Plain fetch, no SDK.
 */

/**
 * Send a key to the buyer. Best effort: the welcome page still shows the key
 * when email fails.
 */
export async function sendKeyEmail({
  apiKey,
  from,
  to,
  key,
  plan,
  limit,
  docsUrl = 'https://plainfork.com/docs',
  connectUrl = 'https://plainfork.com/connect',
  fetchImpl = fetch,
}) {
  if (typeof apiKey !== 'string' || apiKey === '') return { ok: false, error: 'missing api key' }
  if (typeof to !== 'string' || to.trim() === '') return { ok: false, error: 'missing recipient' }
  const text = [
    'Your Essay Guard API key:',
    '',
    key,
    '',
    `Plan: ${plan}`,
    `Calls a month: ${limit}`,
    '',
    'Use it as: Authorization: Bearer <key>',
    '',
    `Connect in one click: ${connectUrl}#key=${key}`,
    '',
    `Docs: ${docsUrl}`,
  ].join('\n')
  const response = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${apiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: 'Your Essay Guard API key',
      text,
    }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    return { ok: false, error: String(data?.message ?? `resend status ${response.status}`) }
  }
  return { ok: true, id: String(data?.id ?? '') }
}
