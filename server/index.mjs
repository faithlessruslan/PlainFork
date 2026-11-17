/**
 * Start the HTTP service.
 *
 * Fly sends traffic to PORT. HOST defaults to 0.0.0.0 so the app is reachable
 * from outside the container.
 */

import { createApp } from './app.mjs'

const port = Number(process.env.PORT ?? 8080)
const host = process.env.HOST ?? '0.0.0.0'
const server = createApp()

server.listen(port, host, () => {
  console.log(`essay-guard listening on http://${host}:${port}`)
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0))
  })
}
