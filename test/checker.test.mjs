import test from 'node:test'
import assert from 'node:assert/strict'

import { catalog, checkText } from '../lib/portable.js'

test('checker flags a filler adverb in lexical mode', async () => {
  const result = await checkText({
    text: 'The system usually caches a copy for the next request.',
    lexical: true,
  })
  assert.equal(result.flag, true)
  assert.ok(result.names.includes('Redundant descriptor'), result.names.join('; '))
})

test('checker leaves clean prose alone', async () => {
  const result = await checkText({
    text: 'A cache stores a copy of a value close to the request. The copy is removed when it expires.',
    lexical: true,
  })
  assert.equal(result.flag, false)
  assert.equal(result.reading.target, 7.5)
})

test('catalog has fifteen tics', () => {
  assert.equal(catalog().length, 15)
})
