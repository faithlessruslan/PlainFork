import test from 'node:test'
import assert from 'node:assert/strict'

import { catalog, checkText } from '../lib/check.js'

test('checker flags a filler adverb', async () => {
  const result = checkText('The system usually caches a copy for the next request.')
  assert.equal(result.flag, true)
  assert.ok(result.names.includes('Redundant descriptor'), result.names.join('; '))
  assert.match(result.message, /Return only the rewritten answer/)
})

test('checker leaves clean prose alone', async () => {
  const result = checkText('A cache stores a copy of a value close to the request. The copy is removed when it expires.')
  assert.equal(result.flag, false)
  assert.equal(result.reading.target, 7.5)
  assert.equal(result.guide, 'skipped')
})

test('checker counts weak candidates without flagging them', async () => {
  const result = checkText('The report reads well, and the data looks solid.')
  assert.equal(result.flag, false)
  assert.equal(result.ok, true)
})

test('catalog has fifteen tics', () => {
  assert.equal(catalog().length, 15)
})
