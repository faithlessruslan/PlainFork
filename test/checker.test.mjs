import test from 'node:test'
import assert from 'node:assert/strict'

import { catalog, checkText, essayPreflightText } from '../lib/check.js'

test('checker flags a filler adverb', async () => {
  const result = checkText('The system usually caches a copy for the next request.')
  assert.equal(result.flag, true)
  assert.ok(result.names.includes('Redundant descriptor'), result.names.join('; '))
  assert.match(result.message, /Return only the rewritten answer/)
  assert.match(result.message, /one answer, this rewrite/)
})

test('essay brief allows only the polished text', () => {
  const brief = essayPreflightText()
  assert.match(brief, /Send only the corrected draft/)
  assert.match(brief, /one answer per turn/i)
})

test('checker leaves clean prose alone', async () => {
  const result = checkText(
    'A cache stores a copy of a value close to the request. The copy is removed when it expires.',
  )
  assert.equal(result.flag, false)
  assert.equal(result.reading.target, 7.5)
  assert.equal(result.guide, 'skipped')
})

test('checker counts weak candidates without flagging them', async () => {
  const result = checkText('The report reads well, and the data looks solid.')
  assert.equal(result.flag, false)
  assert.equal(result.ok, true)
})

test('catalog has sixteen tics', () => {
  assert.equal(catalog().length, 16)
})

test('checker flags a sentence that opens on a new subject', async () => {
  const result = checkText(
    'The cache stores a copy of each response. Billing runs on a separate server.',
  )
  assert.equal(result.flag, true)
  assert.ok(result.names.includes('Abrupt shift'), result.names.join('; '))
  assert.match(result.message, /transition/)
})

test('checker accepts a transition between sentences', async () => {
  const result = checkText(
    'The cache stores a copy of each response. However, billing runs on a separate server.',
  )
  assert.equal(result.tics.includes('abrupt-shift'), false, result.names.join('; '))
})

test('checker accepts a repeated key noun between sentences', async () => {
  const result = checkText(
    'The cache stores a copy of each response. The cache evicts old entries after one hour.',
  )
  assert.equal(result.tics.includes('abrupt-shift'), false, result.names.join('; '))
})

test('checker accepts a new subject across a paragraph break', async () => {
  const result = checkText(
    'The cache stores a copy of each response.\n\nBilling runs on a separate server.',
  )
  assert.equal(result.tics.includes('abrupt-shift'), false, result.names.join('; '))
})
