/**
 * First-party telemetry for research.mistystep.io.
 *
 * The browser posts a tiny beacon to POST /api/t. Only a closed set of event
 * names, a same-site path, a random per-tab visit ID and (for browser_error) a
 * standard error type plus file/line/column cross the network — never error
 * text, which can hold anything. The Worker forwards them to PostHog and Sentry
 * after the response is sent. No cookies, no third-party scripts, no IP, user
 * agent string, referrer or query string is ever forwarded.
 */

export const TELEMETRY_EVENTS = new Set(['$pageview', 'experiment_viewed', 'radar_viewed', 'browser_error'])

const SITE_HOST = 'research.mistystep.io'
const POSTHOG_CAPTURE_URL = 'https://us.i.posthog.com/i/v0/e/'
const MAX_BODY_BYTES = 4096
const PATH_RE = /^\/[A-Za-z0-9._~\-/]{0,199}$/
const VISIT_RE = /^[a-f0-9-]{16,64}$/
const SLUG_RE = /^[a-z0-9-]{1,80}$/
const ERROR_TYPES = new Set([
  'Error',
  'TypeError',
  'RangeError',
  'ReferenceError',
  'SyntaxError',
  'URIError',
  'EvalError',
  'AggregateError',
  'DOMException',
  'AbortError',
  'NetworkError',
  'NotAllowedError',
  'NotFoundError',
  'QuotaExceededError',
  'SecurityError',
])

/**
 * Scrub Worker-side error text (server code, not reader input) before Sentry:
 * emails, phone-like digit runs, key=value secrets, bearer tokens, long codes
 * and URL queries are removed.
 */
export function scrub(text, max = 300) {
  return String(text ?? '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/(https?:\/\/[^\s?#'")]+)[?#][^\s'")]*/gi, '$1')
    .replace(/\b(bearer|basic)\s+[^\s,;'")]+/gi, '$1 [redacted]')
    .replace(
      /\b((?:api[_-]?)?key|token|access[_-]?token|secret|password|passwd|pwd|auth|authorization|session|sid|sig|signature|code|dsn)(\s*[=:]\s*)(?:(?:bearer|basic)\s+)?("[^"]*"|'[^']*'|[^\s&,;'")]+)/gi,
      '$1$2[redacted]',
    )
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[redacted]')
    .replace(/(?=[A-Za-z0-9_-]*\d)(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]{20,}/g, '[redacted]')
    .replace(/[A-Za-z0-9_-]{32,}/g, '[redacted]')
    .replace(/(?:\+?\d|\(\d)[\d\s().-]{5,}\d/g, (m) => (m.replace(/\D/g, '').length >= 6 ? '[number]' : m))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}

/** Tag studio-owned synthetic traffic so it never reads as real readers. */
export function trafficSource(userAgent = '') {
  if (/MistyStep-Simulacra/i.test(userAgent)) return 'simulacra'
  if (/MistyStep-QA/i.test(userAgent)) return 'qa'
  return null
}

/** Name the first reason delivery must stay off, or null when it may proceed. */
export function suppressionReason(env = {}, url) {
  if (String(env.ENVIRONMENT || '') !== 'production') return 'non-production'
  const host = new URL(url).hostname.toLowerCase()
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.workers.dev')) {
    return 'non-production-host'
  }
  return null
}

/** Validate an untrusted beacon body. Returns a clean event or throws. */
export function parseBeacon(text) {
  if (typeof text !== 'string' || text.length === 0 || text.length > MAX_BODY_BYTES) throw new Error('invalid_body')
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('invalid_json')
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('invalid_body')
  if (!TELEMETRY_EVENTS.has(data.event)) throw new Error('unknown_event')
  const path = typeof data.path === 'string' ? data.path.split(/[?#]/)[0] : ''
  if (!PATH_RE.test(path)) throw new Error('invalid_path')
  if (typeof data.visit !== 'string' || !VISIT_RE.test(data.visit)) throw new Error('invalid_visit')

  const clean = { event: data.event, path, visit: data.visit }
  if (data.event === 'experiment_viewed') {
    const slug = path.match(/^\/experiments\/([a-z0-9-]+)$/)?.[1]
    if (!slug || !SLUG_RE.test(slug)) throw new Error('invalid_path')
    clean.experiment = slug
  }
  if (data.event === 'browser_error') {
    // Error text is never accepted: only a standard type and a location in this site's own code.
    const err = data.error && typeof data.error === 'object' ? data.error : {}
    const source = typeof err.source === 'string' && PATH_RE.test(err.source) ? err.source : null
    const line = Number.isInteger(err.line) && err.line >= 0 ? err.line : null
    const column = Number.isInteger(err.column) && err.column >= 0 ? err.column : null
    const type = ERROR_TYPES.has(err.type) ? err.type : 'Error'
    clean.error = {
      kind: err.kind === 'unhandledrejection' ? 'unhandledrejection' : 'error',
      type,
      message: `${type} in ${source ? `${source}${line !== null ? `:${line}:${column ?? 0}` : ''}` : 'page script'} (error text withheld for privacy)`,
      source,
      line,
      column,
    }
  }
  return clean
}

/** The exact PostHog capture body for one accepted beacon. */
export function posthogPayload(env, beacon, userAgent = '', now = new Date()) {
  const properties = {
    $host: SITE_HOST,
    $pathname: beacon.path,
    $current_url: `https://${SITE_HOST}${beacon.path}`,
    project: 'research',
    repo: 'misty-step/research',
    environment: env.ENVIRONMENT || 'production',
    visit_id: beacon.visit,
    $process_person_profile: false,
    $geoip_disable: true,
  }
  const source = trafficSource(userAgent)
  if (source) properties.traffic_source = source
  if (beacon.experiment) properties.experiment = beacon.experiment
  if (beacon.error) properties.error_kind = beacon.error.kind
  if (env.RELEASE) properties.release = String(env.RELEASE)
  return {
    api_key: typeof env.POSTHOG_API_KEY === 'string' ? env.POSTHOG_API_KEY.trim() : env.POSTHOG_API_KEY,
    event: beacon.event,
    distinct_id: beacon.visit,
    timestamp: now.toISOString(),
    properties,
  }
}

/** Resolve a Sentry DSN into its envelope endpoint, or null if malformed. */
export function sentryEndpoint(dsn) {
  try {
    const u = new URL(String(dsn || '').trim())
    const projectId = u.pathname.replace(/^\/+|\/+$/g, '')
    if (u.protocol !== 'https:' || !u.username || !/^\d+$/.test(projectId)) return null
    return `${u.origin}/api/${projectId}/envelope/`
  } catch {
    return null
  }
}

/** Build the X-Sentry-Auth header from a Sentry DSN, or null if malformed. */
export function sentryAuthHeader(dsn) {
  try {
    const u = new URL(String(dsn || '').trim())
    const projectId = u.pathname.replace(/^\/+|\/+$/g, '')
    if (u.protocol !== 'https:' || !u.username || !/^\d+$/.test(projectId)) return null
    const parts = ['sentry_version=7', 'sentry_client=research-worker/1.0', `sentry_key=${u.username}`]
    if (u.password) parts.push(`sentry_secret=${u.password}`)
    return `Sentry ${parts.join(', ')}`
  } catch {
    return null
  }
}

/**
 * A Sentry envelope carrying one sanitized error. `report` is
 * {origin: 'browser'|'worker', type, message, path, source?, line?, column?, kind?, status?}.
 */
export function sentryEnvelope(env, report, userAgent = '', now = new Date()) {
  const eventId = crypto.randomUUID().replaceAll('-', '')
  const source = trafficSource(userAgent)
  const tags = { project: 'research', origin: report.origin, ...(source ? { traffic_source: source } : {}) }
  if (report.kind) tags.kind = report.kind
  if (report.status) tags.status = String(report.status)
  const frame = report.source
    ? [
        {
          filename: report.source,
          abs_path: `https://${SITE_HOST}${report.source}`,
          lineno: report.line ?? undefined,
          colno: report.column ?? undefined,
          in_app: true,
        },
      ]
    : null
  const event = {
    event_id: eventId,
    timestamp: now.getTime() / 1000,
    platform: 'javascript',
    level: 'error',
    logger: `research.${report.origin}`,
    environment: env.ENVIRONMENT || 'production',
    ...(env.RELEASE ? { release: `research@${env.RELEASE}` } : {}),
    server_name: SITE_HOST,
    transaction: report.path,
    request: { url: `https://${SITE_HOST}${report.path}` },
    tags,
    exception: {
      values: [
        {
          type: report.type,
          value: report.message,
          ...(frame ? { stacktrace: { frames: frame } } : {}),
          mechanism: { type: report.origin === 'worker' ? 'cloudflare' : 'onerror', handled: false },
        },
      ],
    },
  }
  return (
    [
      JSON.stringify({ event_id: eventId, sent_at: now.toISOString(), dsn: typeof env.SENTRY_DSN === 'string' ? env.SENTRY_DSN.trim() : env.SENTRY_DSN }),
      JSON.stringify({ type: 'event' }),
      JSON.stringify(event),
    ].join('\n') + '\n'
  )
}

/** Preview-only dry-run PostHog inspection receipt (never accesses secrets). */
export function dryRunPosthog(env, beacon, userAgent = '', optedOut = false, now = new Date()) {
  if (optedOut) {
    return { endpoint: POSTHOG_CAPTURE_URL, opted_out: true, payload: null }
  }
  const safeEnv = { ENVIRONMENT: env?.ENVIRONMENT, RELEASE: env?.RELEASE }
  const { api_key: _omit, ...payload } = posthogPayload(safeEnv, beacon, userAgent, now)
  return { endpoint: POSTHOG_CAPTURE_URL, opted_out: false, payload }
}

/** Preview-only dry-run Sentry envelope inspection receipt (never accesses secrets). */
export function dryRunSentry(env, report, userAgent = '', now = new Date()) {
  const safeEnv = { ENVIRONMENT: env?.ENVIRONMENT, RELEASE: env?.RELEASE, SENTRY_DSN: '[redacted]' }
  const raw = sentryEnvelope(safeEnv, report, userAgent, now)
  const [header, item, event] = raw.trim().split('\n').map((line) => JSON.parse(line))
  return {
    content_type: 'application/x-sentry-envelope',
    envelope: { header, item, event },
  }
}

function post(fetchImpl, url, body, contentType, extraHeaders = {}) {
  return fetchImpl(url, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'Content-Type': contentType, ...extraHeaders },
    body,
    signal: AbortSignal.timeout(3000),
  })
    .then((r) => r.body?.cancel())
    .catch(() => {})
}

/** Queue a sanitized error to Sentry if delivery is allowed. Never throws. */
export function reportError(request, env, ctx, report, fetchImpl = fetch) {
  try {
    const dsn = typeof env?.SENTRY_DSN === 'string' ? env.SENTRY_DSN.trim() : ''
    if (suppressionReason(env, request.url) || !dsn || !ctx?.waitUntil) return false
    const endpoint = sentryEndpoint(dsn)
    const auth = sentryAuthHeader(dsn)
    if (!endpoint || !auth) return false
    const ua = request.headers.get('User-Agent') || ''
    ctx.waitUntil(
      post(fetchImpl, endpoint, sentryEnvelope({ ...env, SENTRY_DSN: dsn }, report, ua), 'application/x-sentry-envelope', {
        'X-Sentry-Auth': auth,
      }),
    )
    return true
  } catch {
    return false
  }
}

function reply(status, body) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  })
}

/** POST /api/t — accept one beacon, answer at once, forward in the background. */
export async function handleBeacon(request, env, ctx, fetchImpl = fetch) {
  if (request.method !== 'POST') {
    return new Response(null, { status: 405, headers: { Allow: 'POST', 'Cache-Control': 'no-store' } })
  }
  const origin = request.headers.get('Origin')
  if (origin && origin !== new URL(request.url).origin) return reply(403, { ok: false, error: 'cross_origin' })

  let beacon
  try {
    const length = Number(request.headers.get('Content-Length') || 0)
    if (length > MAX_BODY_BYTES) throw new Error('invalid_body')
    beacon = parseBeacon(await request.text())
  } catch (err) {
    return reply(400, { ok: false, error: err.message })
  }

  const suppressed = suppressionReason(env, request.url)
  const ua = request.headers.get('User-Agent') || ''
  const optedOut = request.headers.get('Sec-GPC') === '1' || request.headers.get('DNT') === '1'
  const delivered = []
  if (!suppressed && ctx?.waitUntil) {
    const apiKey = typeof env?.POSTHOG_API_KEY === 'string' ? env.POSTHOG_API_KEY.trim() : ''
    if (apiKey && !optedOut) {
      ctx.waitUntil(
        post(
          fetchImpl,
          POSTHOG_CAPTURE_URL,
          JSON.stringify(posthogPayload({ ...env, POSTHOG_API_KEY: apiKey }, beacon, ua)),
          'application/json',
        ),
      )
      delivered.push('posthog')
    }
    if (
      beacon.event === 'browser_error' &&
      reportError(request, env, ctx, { origin: 'browser', path: beacon.path, ...beacon.error }, fetchImpl)
    ) {
      delivered.push('sentry')
    }
  }
  const dryRun = suppressed
    ? {
        posthog: dryRunPosthog(env, beacon, ua, optedOut),
        sentry:
          beacon.event === 'browser_error'
            ? dryRunSentry(env, { origin: 'browser', path: beacon.path, ...beacon.error }, ua)
            : null,
        worker_5xx_probe: '/api/t/preview-5xx',
      }
    : null
  return reply(202, {
    ok: true,
    event: beacon.event,
    delivered,
    ...(suppressed ? { suppressed, dry_run: dryRun } : {}),
  })
}
