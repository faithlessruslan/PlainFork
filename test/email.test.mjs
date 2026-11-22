import test from 'node:test'
import assert from 'node:assert/strict'

import { sendKeyEmail } from '../lib/email.js'

test('sends the key through Resend', async () => {
  let seen
  const fetchImpl = async (url, init) => {
    seen = { url, init, body: JSON.parse(init.body) }
    return new Response(JSON.stringify({ id: 'email_1' }), { status: 200 })
  }
  const result = await sendKeyEmail({
    apiKey: 're_test',
    from: 'Essay Guard <hello@plainfork.com>',
    to: 'buyer@example.com',
    key: 'tg_live_abc',
    plan: 'starter',
    limit: 50000,
    fetchImpl,
  })
  assert.equal(result.ok, true)
  assert.equal(result.id, 'email_1')
  assert.equal(seen.url, 'https://api.resend.com/emails')
  assert.equal(seen.init.headers.authorization, 'Bearer re_test')
  assert.deepEqual(seen.body.to, ['buyer@example.com'])
  assert.equal(seen.body.from, 'Essay Guard <hello@plainfork.com>')
  assert.match(seen.body.text, /tg_live_abc/)
  assert.match(seen.body.text, /Calls a month: 50000/)
  assert.match(seen.body.text, /connect#key=tg_live_abc/)
})

test('reports a Resend error without throwing', async () => {
  const fetchImpl = async () => new Response(JSON.stringify({ message: 'domain not verified' }), { status: 403 })
  const result = await sendKeyEmail({
    apiKey: 're_test',
    from: 'Essay Guard <hello@plainfork.com>',
    to: 'buyer@example.com',
    key: 'tg_live_abc',
    plan: 'starter',
    limit: 50000,
    fetchImpl,
  })
  assert.equal(result.ok, false)
  assert.match(result.error, /domain not verified/)
})

test('skips without a key or a recipient', async () => {
  assert.equal((await sendKeyEmail({ apiKey: '', from: 'x', to: 'a@b.c', key: 'k', plan: 'free', limit: 1 })).ok, false)
  assert.equal((await sendKeyEmail({ apiKey: 're_x', from: 'x', to: '', key: 'k', plan: 'free', limit: 1 })).ok, false)
})
