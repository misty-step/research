import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execSync } from 'node:child_process'
import worker, { buildHealthPayload } from '../src/worker.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const DIST = join(ROOT, 'dist')
const PORT = Number(process.env.PORT || 4173)
const HOST = process.env.HOST || '0.0.0.0'

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.wav': 'audio/wav',
}

function getRelease() {
  if (process.env.RELEASE) return process.env.RELEASE
  try {
    return execSync('git rev-parse HEAD', { cwd: ROOT, encoding: 'utf8' }).trim()
  } catch {
    return 'dev'
  }
}

export function startServer({ port = PORT, host = HOST } = {}) {
  const release = getRelease()
  const server = createServer((req, res) => {
    // Behind an HTTPS preview link the browser's origin is https, and the beacon check compares origins.
    const scheme = req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'
    const url = new URL(req.url || '/', `${scheme}://${req.headers.host || '127.0.0.1'}`)
    const pathname = decodeURIComponent(url.pathname)

    const baseHeaders = {
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'DENY',
    }

    if (pathname === '/api/t' || pathname === '/api/t/preview-5xx') {
      // Same Worker entry as production; a local preview is never production, so nothing is forwarded.
      const chunks = []
      req.on('data', (c) => chunks.push(c))
      req.on('end', async () => {
        const hasBody = req.method !== 'GET' && req.method !== 'HEAD'
        const request = new Request(url, { method: req.method, headers: req.headers, body: hasBody ? Buffer.concat(chunks) : undefined })
        const response = await worker.fetch(
          request,
          {
            ENVIRONMENT: process.env.ENVIRONMENT || 'preview',
            RELEASE: release,
            SERVICE_NAME: 'research',
            ASSETS: { fetch: async () => new Response('Not found', { status: 404 }) },
          },
          null,
        )
        res.writeHead(response.status, { ...baseHeaders, ...Object.fromEntries(response.headers) })
        res.end(Buffer.from(await response.arrayBuffer()))
      })
      return
    }

    if (pathname === '/api/experiments' || pathname.startsWith('/api/experiments/')) {
      // Same Worker routing as production, over the built files.
      const ASSETS = {
        fetch: async (r) => {
          const file = join(DIST, normalize(new URL(r.url).pathname))
          return existsSync(file) && statSync(file).isFile()
            ? new Response(r.method === 'HEAD' ? null : readFileSync(file))
            : new Response('Not found', { status: 404 })
        },
      }
      const request = new Request(url, { method: req.method, headers: req.headers })
      worker.fetch(request, { ASSETS, ENVIRONMENT: 'preview' }, null).then(async (response) => {
        res.writeHead(response.status, { ...baseHeaders, ...Object.fromEntries(response.headers) })
        res.end(Buffer.from(await response.arrayBuffer()))
      })
      return
    }

    if (pathname === '/api/health') {
      const payload = JSON.stringify(
        buildHealthPayload({
          ENVIRONMENT: process.env.ENVIRONMENT || 'preview',
          RELEASE: release,
          SERVICE_NAME: 'research',
        }),
      )
      res.writeHead(200, {
        ...baseHeaders,
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
      })
      res.end(payload)
      return
    }

    const safePath = normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, '')
    let filePath = join(DIST, safePath)

    if (existsSync(`${filePath}.html`)) {
      filePath += '.html'
    } else if (existsSync(filePath) && statSync(filePath).isDirectory()) {
      filePath = join(filePath, 'index.html')
    }

    if (existsSync(filePath) && statSync(filePath).isFile()) {
      const ext = extname(filePath)
      const contentType = MIME[ext] || 'application/octet-stream'
      const headers = { ...baseHeaders, 'Content-Type': contentType }
      if (
        pathname.startsWith('/api/') ||
        pathname.endsWith('.json') ||
        pathname === '/llms.txt' ||
        pathname === '/openapi.json'
      ) {
        headers['Access-Control-Allow-Origin'] = '*'
      }
      const body = readFileSync(filePath)
      // Mirror the Worker's immutable snapshot, never the editable /assets aliases.
      if (/^\/static\/[a-f0-9]{20}\//.test(pathname)) {
        headers['Cache-Control'] = 'public, max-age=31536000, immutable'
        headers.ETag = '"' + createHash('sha256').update(body).digest('hex') + '"'
        if (req.headers['if-none-match'] === headers.ETag) {
          res.writeHead(304, headers)
          res.end()
          return
        }
      }
      res.writeHead(200, headers)
      res.end(body)
      return
    }

    if (pathname.startsWith('/api/') || pathname.endsWith('.json')) {
      res.writeHead(404, {
        ...baseHeaders,
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
      })
      res.end(JSON.stringify({ ok: false, error: 'not_found', path: pathname, index: '/llms.txt' }))
      return
    }

    const notFoundPath = join(DIST, '404.html')
    res.writeHead(404, { ...baseHeaders, 'Content-Type': 'text/html; charset=utf-8' })
    res.end(existsSync(notFoundPath) ? readFileSync(notFoundPath) : 'Not found')
  })

  return new Promise((resolve) => {
    server.listen(port, host, () => resolve(server))
  })
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  startServer().then((srv) => {
    const addr = srv.address()
    console.log(`Misty Step Research preview listening at http://${HOST}:${addr.port}`)
  })
}
