import test from 'node:test'
import assert from 'node:assert/strict'

import { createApp } from '../server/app.mjs'

async function withServer(run) {
  const server = createApp()
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  try {
    await run(`http://127.0.0.1:${address.port}`)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

test('health returns ok', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/health`)
    assert.equal(res.status, 200)
    assert.equal(await res.text(), 'ok')
  })
})

test('root returns service info', async () => {
  await withServer(async (base) => {
    const res = await fetch(base)
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.service, 'essay-guard')
    assert.equal(body.status, 'up')
  })
})

test('unknown route returns 404', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/nope`)
    assert.equal(res.status, 404)
  })
})
