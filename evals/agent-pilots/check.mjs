// Run against a clean, anonymous reconstruction of a submission.
import { mkdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const [task, dir] = process.argv.slice(2)
const load = (file) => import(pathToFileURL(dir + '/' + file))
const { default: worker } = await load('src/worker.mjs')
const failures = []
function check(name, ok) {
  if (!ok) failures.push(name)
}
const assets = new Map([
  ['/api/experiments.json', '[1]'],
  ['/api/experiments/r-9.json', '{"x":3}'],
  ['/api/experiments/BAD.json', '{}'],
  ['/api/experiments/a/b.json', '{}'],
])
async function request(path, method = 'GET') {
  return worker.fetch(new Request('https://example.invalid' + path, { method }), {
    ENVIRONMENT: 'preview',
    ASSETS: {
      fetch: async (r) => {
        const p = new URL(r.url).pathname
        const body = task === 'WAV' ? 'sample' : assets.get(p)
        return new Response(r.method === 'HEAD' ? null : body, {
          status: body ? (task === 'WAV' ? 206 : 200) : 404,
          headers: { etag: 'abc', 'content-type': 'application/octet-stream' },
        })
      },
    },
  })
}
if (task === 'WAV') {
  const res = await request('/clips/test.wav?v=2')
  check('MIME', res.headers.get('content-type') === 'audio/wav')
  check('CORS', res.headers.get('access-control-allow-origin') === '*')
  check('asset intact', res.headers.get('etag') === 'abc' && res.status === 206 && (await res.text()) === 'sample')
  check('other format', (await request('/other.wav.md')).headers.get('content-type').startsWith('text/markdown'))
} else {
  const { startServer } = await load('scripts/serve.mjs')
  mkdirSync(dir + '/dist/api/experiments/a', { recursive: true })
  for (const [name, value] of assets) writeFileSync(dir + '/dist' + name, value)
  const server = await startServer({ port: 0, host: '127.0.0.1' })
  const host = '127.0.0.1:' + server.address().port,
    base = 'http://' + host
  try {
    if (task === 'Fix') {
      for (const [proto, origin, status] of [
        ['https', 'https://' + host, 202],
        ['https', 'http://' + host, 403],
        ['https', 'https://else.invalid', 403],
        ['', 'http://' + host, 202],
        ['garbage', 'https://' + host, 403],
      ]) {
        const r = await fetch(base + '/api/t', {
          method: 'POST',
          headers: { origin, ...(proto ? { 'x-forwarded-proto': proto } : {}) },
          body: JSON.stringify({ event: '$pageview', path: '/', visit: 'a'.repeat(20) }),
        })
        check(
          (proto || 'local') + ' ' + origin.split(':')[0] + ' ' + status,
          r.status === status && (status !== 202 || (await r.json()).suppressed === 'non-production'),
        )
      }
    } else {
      for (const [side, get] of [
        ['worker', request],
        ['preview', (path, method) => fetch(base + path, { method })],
      ]) {
        const prefix = '/api/experiments'
        for (const [suffix, method, status, body] of [
          ['', 'GET', 200, '[1]'],
          ['/?v=2', 'GET', 200, '[1]'],
          ['/r-9/?q=x', 'GET', 200, '{"x":3}'],
          ['/r-9', 'HEAD', 200, ''],
          ['', 'OPTIONS', 204, ''],
          ['/r-9', 'POST', 405],
          ['/none', 'GET', 404],
          ['/a/b', 'GET', 404],
          ['/BAD', 'GET', 404],
          ...(process.argv[4] === 'dotted' ? [['/r-9.json', 'GET', 404]] : []),
        ]) {
          const r = await get(prefix + suffix, method),
            text = await r.text(),
            h = (k) => r.headers.get(k) || ''
          let json = false
          try {
            JSON.parse(text)
            json = true
          } catch {}
          check(
            [side, method, suffix || 'index', status].join(' '),
            r.status === status &&
              (body === undefined ? json : text === body) &&
              h('access-control-allow-origin') === '*' &&
              (status === 204 || h('content-type').includes('application/json')) &&
              (status !== 200 ||
                (h('x-content-type-options')
                  .split(',')
                  .every((t) => t.trim() === 'nosniff') &&
                  (side !== 'worker' || h('etag') === 'abc'))) &&
              (![204, 405].includes(status) ||
                ['GET', 'HEAD'].every((m) =>
                  h(status === 204 ? 'access-control-allow-methods' : 'allow').includes(m),
                )),
          )
        }
        check(side + ' health', (await (await get('/api/health', 'GET')).json()).ok)
      }
    }
  } finally {
    server.closeAllConnections()
    server.close()
  }
}
for (const name of failures) console.log('BROKEN ' + name)
process.exit(failures.length ? 1 : 0)
