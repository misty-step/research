/**
 * Misty Step Research — Cloudflare Worker Entry
 * Serves /api/health dynamically with release SHA, accepts first-party telemetry
 * beacons at POST /api/t, and enforces clean headers across route-generated
 * /llms.txt, /openapi.json and /api/* ledgers. Static pages and / skip the Worker.
 */

import { dryRunSentry, handleBeacon, reportError, scrub, suppressionReason } from './telemetry.mjs'

const ALLOWED_ENVIRONMENTS = new Set(['production', 'preview', 'development'])
const RELEASE_RE = /^[a-f0-9]{7,40}$|^v\d+\.\d+\.\d+(-[a-z0-9.]+)?$|^dev$/i

export function buildHealthPayload(env = {}) {
  const rawEnv = String(env.ENVIRONMENT || 'production').toLowerCase()
  const environment = ALLOWED_ENVIRONMENTS.has(rawEnv) ? rawEnv : 'production'
  const rawRelease = String(env.RELEASE || env.VERSION || 'dev').trim()
  const release = RELEASE_RE.test(rawRelease) ? rawRelease : 'dev'
  return {
    ok: true,
    status: 'ok',
    service: String(env.SERVICE_NAME || 'research'),
    environment,
    version: release,
    release,
    commit_sha: release,
  }
}

function withHeaders(response, extraHeaders) {
  const headers = new Headers(response.headers)
  for (const [k, v] of Object.entries(extraHeaders)) {
    headers.set(k, v)
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

const API_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'X-Content-Type-Options': 'nosniff',
}

/** Read-only: serves the built records; anything but GET/HEAD/OPTIONS is refused. */
async function experimentsApi(request, env, pathname) {
  const method = request.method
  if (method === 'OPTIONS')
    return new Response(null, {
      status: 204,
      headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, HEAD', Allow: 'GET, HEAD, OPTIONS' },
    })
  if (method !== 'GET' && method !== 'HEAD')
    return Response.json(
      { ok: false, error: 'method_not_allowed', allow: ['GET', 'HEAD'] },
      { status: 405, headers: { ...API_HEADERS, Allow: 'GET, HEAD, OPTIONS' } },
    )

  const rest = pathname.slice('/api/experiments'.length).replace(/^\/|\/$/g, '')
  if (rest === '' || /^[a-z0-9-]+$/.test(rest)) {
    const assetUrl = new URL(`/api/experiments${rest ? '/' + rest : ''}.json`, request.url)
    const found = await env.ASSETS.fetch(new Request(assetUrl, { method, headers: request.headers }))
    if (found.status !== 404) return withHeaders(found, API_HEADERS)
  }
  return Response.json(
    { ok: false, error: 'not_found', path: pathname, index: '/api/experiments' },
    { status: 404, headers: { ...API_HEADERS, 'Cache-Control': 'no-store' } },
  )
}

async function route(request, env, ctx) {
  const url = new URL(request.url)
  const { pathname } = url

  if (pathname === '/api/t') return handleBeacon(request, env, ctx)

  if (pathname === '/api/t/preview-5xx' && suppressionReason(env, request.url)) {
    const sample = url.searchParams.get('sample')?.slice(0, 500)
    throw new TypeError(
      sample ||
        'Preview 5xx check for reader@example.invalid token=secret12345678901234567890 phone=+1-202-555-0143 https://research.mistystep.io/radar?q=private',
    )
  }

  if (pathname === '/api/health') {
    return Response.json(buildHealthPayload(env), {
      headers: {
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  }

  if (pathname === '/api/experiments' || pathname.startsWith('/api/experiments/')) return experimentsApi(request, env, pathname)

  const assetResponse = await env.ASSETS.fetch(request)

  if ((pathname.startsWith('/api/') || pathname.endsWith('.json')) && assetResponse.status === 404) {
    return Response.json(
      {
        ok: false,
        error: 'not_found',
        path: pathname,
        index: '/llms.txt',
      },
      {
        status: 404,
        headers: {
          'Cache-Control': 'no-store',
          'Access-Control-Allow-Origin': '*',
          'X-Content-Type-Options': 'nosniff',
        },
      },
    )
  }

  if (pathname === '/llms.txt') {
    return withHeaders(assetResponse, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
    })
  }

  if (pathname === '/openapi.json' || pathname.endsWith('.json')) {
    const extra = {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
    }
    if (url.searchParams.get('download') === '1') {
      const filename = pathname.split('/').pop() || 'ledger.json'
      extra['Content-Disposition'] = `attachment; filename="${filename}"`
    }
    return withHeaders(assetResponse, extra)
  }

  if (pathname.endsWith('.wav')) {
    return withHeaders(assetResponse, {
      'Content-Type': 'audio/wav',
      'Access-Control-Allow-Origin': '*',
    })
  }

  if (pathname.endsWith('.md')) {
    return withHeaders(assetResponse, {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
    })
  }

  if (pathname.endsWith('.csv')) {
    const extra = {
      'Content-Type': 'text/csv; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
    }
    if (url.searchParams.get('download') === '1') {
      const filename = pathname.split('/').pop() || 'ledger.csv'
      extra['Content-Disposition'] = `attachment; filename="${filename}"`
    }
    return withHeaders(assetResponse, extra)
  }

  return assetResponse
}

export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname.slice(0, 200)
    try {
      const response = await route(request, env, ctx)
      if (response.status >= 500) {
        reportError(request, env, ctx, {
          origin: 'worker',
          type: 'WorkerResponseError',
          message: `HTTP ${response.status} on ${path}`,
          path,
          status: response.status,
        })
      }
      return response
    } catch (err) {
      const report = {
        origin: 'worker',
        type: scrub(err?.name || 'Error', 60),
        message: scrub(err?.message) || 'Uncaught Worker error',
        path,
        status: 500,
      }
      reportError(request, env, ctx, report)
      const suppressed = suppressionReason(env, request.url)
      const ua = request.headers.get('User-Agent') || ''
      return Response.json(
        {
          ok: false,
          error: 'internal_error',
          ...(suppressed
            ? {
                suppressed,
                delivered: [],
                dry_run: { sentry: dryRunSentry(env, report, ua) },
              }
            : {}),
        },
        { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } },
      )
    }
  },
}
