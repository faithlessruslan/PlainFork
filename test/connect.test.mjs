import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

import {
  aiCommandText,
  connectPage,
  cursorInstallUrl,
  vscodeInstallUrl,
  welcomePage,
} from '../lib/site.js'

test('the AI command carries the endpoint, the key, and a no-print rule', () => {
  const text = aiCommandText('tg_live_abc')
  assert.match(text, /Install the PlainFork MCP server/)
  assert.match(
    text,
    /claude mcp add --transport http plainfork https:\/\/api\.plainfork\.com\/mcp -H "Authorization: Bearer tg_live_abc"/,
  )
  assert.match(text, /"Authorization":"Bearer tg_live_abc"/)
  assert.match(text, /Do not print the key/)
})

test('the AI command uses a placeholder when the key is empty', () => {
  assert.match(aiCommandText(''), /tg_live_\.\.\./)
})

test('the connect page shows the key and the AI command', async () => {
  const html = await connectPage().text()
  assert.match(html, /id="key"[^>]*type="text"/)
  assert.match(html, /Copy AI command/)
  assert.match(html, /Copy key/)
  assert.match(html, /Add to Cursor/)
  assert.match(html, /Add to VS Code/)
  assert.match(html, /id="preview"/)
  assert.match(html, /execCommand\('copy'\)/)
  assert.doesNotMatch(html, /id="key" type="password"/)
})

test('the Cursor and VS Code links carry the key', () => {
  const cursor = cursorInstallUrl('tg_live_abc')
  assert.ok(cursor.startsWith('cursor://anysphere.cursor-deeplink/mcp/install?'))
  assert.match(cursor, /name=plainfork/)
  const cursorConfig = JSON.parse(atob(new URLSearchParams(cursor.split('?')[1]).get('config')))
  assert.equal(cursorConfig.url, 'https://api.plainfork.com/mcp')
  assert.equal(cursorConfig.headers.Authorization, 'Bearer tg_live_abc')

  const vscode = vscodeInstallUrl('tg_live_abc')
  assert.ok(vscode.startsWith('vscode:mcp/install?'))
  const vscodeConfig = JSON.parse(decodeURIComponent(vscode.slice('vscode:mcp/install?'.length)))
  assert.equal(vscodeConfig.name, 'plainfork')
  assert.equal(vscodeConfig.type, 'http')
  assert.equal(vscodeConfig.url, 'https://api.plainfork.com/mcp')
  assert.equal(vscodeConfig.headers.Authorization, 'Bearer tg_live_abc')
})

test('the welcome page shows the key, copy buttons, and the connect link', async () => {
  const html = await welcomePage({
    key: 'tg_live_abc',
    plan: 'starter',
    limit: 50000,
    email: 'buyer@example.com',
    emailed: 'sent',
  }).text()
  assert.match(html, /<code id="key">tg_live_abc<\/code>/)
  assert.match(html, /Copy AI command/)
  assert.match(html, /Copy key/)
  assert.match(html, /href="\/connect#key=tg_live_abc"/)
  assert.match(html, /tg_live_abc/)
})

test('pages link a real favicon and apple touch icon', async () => {
  const welcome = await welcomePage({
    key: 'tg_live_abc',
    plan: 'starter',
    limit: 50000,
    email: 'buyer@example.com',
    emailed: 'sent',
  }).text()
  for (const html of [await connectPage().text(), welcome]) {
    assert.match(html, /href="\/favicon\.ico"/)
    assert.match(html, /href="\/assets\/favicon\.svg"/)
    assert.match(html, /href="\/assets\/apple-touch-icon\.png"/)
  }
  const ico = await readFile(new URL('../public/favicon.ico', import.meta.url))
  assert.equal(ico.subarray(0, 4).toString('hex'), '00000100')
  const home = await readFile(new URL('../public/index.html', import.meta.url), 'utf8')
  assert.match(home, /href="\/favicon\.ico"/)
  assert.match(home, /href="\/assets\/apple-touch-icon\.png"/)
})
