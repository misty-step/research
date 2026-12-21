import test from 'node:test'
import assert from 'node:assert/strict'
import worker from '../src/worker.mjs'
import { handleBeacon, parseBeacon, posthogPayload, scrub, sentryAuthHeader, sentryEndpoint, trafficSource } from '../src/telemetry.mjs'

const SITE = 'https://research.mistystep.io'
const VISIT = '0123456789abcdef0123456789abcdef'
const DSN = 'https://abc123def456@o4500000000000000.ingest.us.sentry.io/4500000000000001'
const PROD = { ENVIRONMENT: 'production', RELEASE: 'abcdef1', POSTHOG_API_KEY: 'phc_test_key', SENTRY_DSN: DSN }

function harness() {
  const calls = []
  const pending = []
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init, body: init.body })
    return new Response('{}', { status: 200 })
  }
  const ctx = { waitUntil: (p) => pending.push(p) }
  return { calls, ctx, fetchImpl, settle: () => Promise.all(pending) }
}

function beacon(body, { host = SITE, headers = {} } = {}) {
  return new Request(`${host}/api/t`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain', 'User-Agent': 'Mozilla/5.0 Chrome/131', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

test('PostHog payload is scoped to research.mistystep.io and carries no personal data', async () => {
  const h = harness()
  const res = await handleBeacon(beacon({ event: 'experiment_viewed', path: '/experiments/review-topology-bakeoff?utm=x', visit: VISIT }), PROD, h.ctx, h.fetchImpl)
  await h.settle()
  assert.equal(res.status, 202)
  assert.deepEqual(await res.json(), { ok: true, event: 'experiment_viewed', delivered: ['posthog'] })
  assert.equal(h.calls.length, 1)
  assert.equal(h.calls[0].url, 'https://us.i.posthog.com/i/v0/e/')
  const sent = JSON.parse(h.calls[0].body)
  assert.equal(sent.api_key, 'phc_test_key')
  assert.equal(sent.event, 'experiment_viewed')
  assert.equal(sent.distinct_id, VISIT)
  assert.deepEqual(sent.properties, {
    $host: 'research.mistystep.io',
    $pathname: '/experiments/review-topology-bakeoff',
    $current_url: 'https://research.mistystep.io/experiments/review-topology-bakeoff',
    project: 'research',
    repo: 'misty-step/research',
    environment: 'production',
    visit_id: VISIT,
    $process_person_profile: false,
    $geoip_disable: true,
    experiment: 'review-topology-bakeoff',
    release: 'abcdef1',
  })
  const text = h.calls[0].body
  for (const leak of ['Mozilla', 'utm', '$ip', 'cookie', 'referrer']) assert.ok(!text.includes(leak), `payload leaked ${leak}`)
})

test('environment property falls back to production', () => {
  const p = posthogPayload({ POSTHOG_API_KEY: 'k' }, { event: '$pageview', path: '/', visit: VISIT })
  assert.equal(p.properties.environment, 'production')
  assert.equal(p.properties.$host, 'research.mistystep.io')
})

test('closed vocabulary: only four event names and clean fields are accepted', async () => {
  for (const event of ['$pageview', 'radar_viewed', 'browser_error']) {
    assert.equal(parseBeacon(JSON.stringify({ event, path: '/radar', visit: VISIT })).event, event)
  }
  const bad = [
    [{ event: 'signup', path: '/', visit: VISIT }, 'unknown_event'],
    [{ event: '$identify', path: '/', visit: VISIT }, 'unknown_event'],
    [{ event: '$pageview', path: 'https://evil.example/', visit: VISIT }, 'invalid_path'],
    [{ event: '$pageview', path: '/<script>', visit: VISIT }, 'invalid_path'],
    [{ event: '$pageview', path: '/', visit: 'me@example.com' }, 'invalid_visit'],
    [{ event: 'experiment_viewed', path: '/radar', visit: VISIT }, 'invalid_path'],
    [['$pageview'], 'invalid_body'],
  ]
  for (const [body, error] of bad) {
    const h = harness()
    const res = await handleBeacon(beacon(body), PROD, h.ctx, h.fetchImpl)
    assert.equal(res.status, 400, JSON.stringify(body))
    assert.equal((await res.json()).error, error)
    assert.equal(h.calls.length, 0)
  }
  const h = harness()
  assert.equal((await handleBeacon(beacon('not json'), PROD, h.ctx, h.fetchImpl)).status, 400)
  assert.equal((await handleBeacon(beacon('x'.repeat(5000)), PROD, h.ctx, h.fetchImpl)).status, 400)
  assert.equal((await handleBeacon(new Request(`${SITE}/api/t`), PROD, h.ctx, h.fetchImpl)).status, 405)
  const cross = beacon({ event: '$pageview', path: '/', visit: VISIT }, { headers: { Origin: 'https://evil.example' } })
  assert.equal((await handleBeacon(cross, PROD, h.ctx, h.fetchImpl)).status, 403)
  assert.equal(h.calls.length, 0)
})

test('Simulacra and QA user agents are tagged as synthetic traffic', async () => {
  assert.equal(trafficSource('Mozilla/5.0 MistyStep-Simulacra/1.0'), 'simulacra')
  assert.equal(trafficSource('Mozilla/5.0 (X11) MistyStep-QA/2'), 'qa')
  assert.equal(trafficSource('Mozilla/5.0 Chrome/131'), null)
  for (const [ua, source] of [
    ['Mozilla/5.0 MistyStep-Simulacra/1.0', 'simulacra'],
    ['Mozilla/5.0 MistyStep-QA/2', 'qa'],
    ['Mozilla/5.0 Chrome/131', undefined],
  ]) {
    const h = harness()
    await handleBeacon(beacon({ event: '$pageview', path: '/', visit: VISIT }, { headers: { 'User-Agent': ua } }), PROD, h.ctx, h.fetchImpl)
    await h.settle()
    assert.equal(JSON.parse(h.calls[0].body).properties.traffic_source, source)
  }
})

test('delivery is suppressed outside production, without secrets, on local or workers.dev hosts, and for GPC', async () => {
  const cases = [
    [{ ...PROD, ENVIRONMENT: 'preview' }, SITE, 'non-production'],
    [{ ...PROD, ENVIRONMENT: undefined }, SITE, 'non-production'],
    [PROD, 'http://localhost:8787', 'non-production-host'],
    [PROD, 'http://127.0.0.1:4173', 'non-production-host'],
    [PROD, 'https://research.misty-step.workers.dev', 'non-production-host'],
    [PROD, 'https://abc123-research.misty-step.workers.dev', 'non-production-host'],
  ]
  for (const [env, host, reason] of cases) {
    for (const event of ['$pageview', 'browser_error']) {
      const h = harness()
      const res = await handleBeacon(beacon({ event, path: '/', visit: VISIT }, { host }), env, h.ctx, h.fetchImpl)
      await h.settle()
      const body = await res.json()
      assert.equal(res.status, 202)
      assert.equal(body.suppressed, reason, `${host} ${env.ENVIRONMENT}`)
      assert.deepEqual(body.delivered, [])
      assert.equal(h.calls.length, 0, `${host} must not forward`)
    }
  }

  const h = harness()
  const res = await handleBeacon(beacon({ event: 'browser_error', path: '/', visit: VISIT }), { ENVIRONMENT: 'production' }, h.ctx, h.fetchImpl)
  await h.settle()
  assert.deepEqual((await res.json()).delivered, [])
  assert.equal(h.calls.length, 0, 'unset secrets must not forward')

  const gpc = harness()
  await handleBeacon(beacon({ event: '$pageview', path: '/', visit: VISIT }, { headers: { 'Sec-GPC': '1' } }), PROD, gpc.ctx, gpc.fetchImpl)
  assert.equal(gpc.calls.length, 0, 'Global Privacy Control must stop page counts')
})

test('browser_error beacons reach Sentry as a sanitized envelope', async () => {
  assert.equal(sentryEndpoint(DSN), 'https://o4500000000000000.ingest.us.sentry.io/api/4500000000000001/envelope/')
  assert.equal(sentryEndpoint('http://k@sentry.example/1'), null)
  assert.equal(sentryEndpoint('not a dsn'), null)

  const h = harness()
  const res = await handleBeacon(
    beacon(
      {
        event: 'browser_error',
        path: '/radar',
        visit: VISIT,
        error: {
          kind: 'error',
          type: 'TypeError',
          message: 'Cannot read x for jane@example.com at https://research.mistystep.io/radar?token=abc 12345678 opaquetoken0abcdefghijklmnopqrstuvwxyz0123',
          source: '/assets/js/radar-app.mjs',
          line: 42,
          column: 7,
        },
      },
      { headers: { 'User-Agent': 'Mozilla/5.0 MistyStep-QA/1' } },
    ),
    PROD,
    h.ctx,
    h.fetchImpl,
  )
  await h.settle()
  assert.deepEqual((await res.json()).delivered, ['posthog', 'sentry'])
  const sentry = h.calls.find((c) => c.url.includes('sentry.io'))
  assert.equal(sentry.url, 'https://o4500000000000000.ingest.us.sentry.io/api/4500000000000001/envelope/')
  assert.equal(sentry.init.headers['Content-Type'], 'application/x-sentry-envelope')
  assert.equal(
    sentry.init.headers['X-Sentry-Auth'],
    'Sentry sentry_version=7, sentry_client=research-worker/1.0, sentry_key=abc123def456',
  )
  assert.equal(
    sentryAuthHeader(DSN),
    'Sentry sentry_version=7, sentry_client=research-worker/1.0, sentry_key=abc123def456',
  )
  assert.equal(sentryAuthHeader('http://k@sentry.example/1'), null)
  const [header, item, raw] = sentry.body.trim().split('\n')
  assert.equal(JSON.parse(header).dsn, DSN)
  assert.deepEqual(JSON.parse(item), { type: 'event' })
  const event = JSON.parse(raw)
  assert.equal(event.level, 'error')
  assert.equal(event.environment, 'production')
  assert.equal(event.release, 'research@abcdef1')
  assert.equal(event.request.url, 'https://research.mistystep.io/radar')
  assert.equal(event.tags.origin, 'browser')
  assert.equal(event.tags.traffic_source, 'qa')
  const ex = event.exception.values[0]
  assert.equal(ex.type, 'TypeError')
  assert.equal(ex.stacktrace.frames[0].filename, '/assets/js/radar-app.mjs')
  assert.equal(ex.stacktrace.frames[0].lineno, 42)
  for (const leak of ['jane@example.com', 'token=abc', '12345678', 'opaquetoken0', 'Mozilla', 'phc_test_key']) {
    assert.ok(!sentry.body.includes(leak), `envelope leaked ${leak}`)
  }
  assert.equal(ex.value, 'TypeError in /assets/js/radar-app.mjs:42:7 (error text withheld for privacy)')
  assert.ok(!sentry.body.includes('Cannot read'), 'browser error text is never forwarded')
  const posthog = JSON.parse(h.calls.find((c) => c.url.includes('posthog')).body)
  assert.ok(!JSON.stringify(posthog).includes('Cannot read'), 'error text stays out of PostHog')
})

test('uncaught Worker errors and 5xx responses are reported to Sentry; static pages untouched', async () => {
  const realFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: init.body })
    return new Response('{}')
  }
  try {
    const pending = []
    const ctx = { waitUntil: (p) => pending.push(p) }
    const thrown = await worker.fetch(new Request(`${SITE}/api/radar.json`), {
      ...PROD,
      ASSETS: {
        fetch: async () => {
          throw new TypeError('asset store down for ops@mistystep.io')
        },
      },
    }, ctx)
    assert.equal(thrown.status, 500)
    assert.deepEqual(await thrown.json(), { ok: false, error: 'internal_error' })

    const bad = await worker.fetch(new Request(`${SITE}/experiments/x.json`), {
      ...PROD,
      ASSETS: { fetch: async () => new Response('boom', { status: 503 }) },
    }, ctx)
    assert.equal(bad.status, 503)
    await Promise.all(pending)
    assert.equal(calls.length, 2)
    const [first, second] = calls.map((c) => JSON.parse(c.body.trim().split('\n')[2]))
    assert.equal(first.tags.origin, 'worker')
    assert.equal(first.exception.values[0].type, 'TypeError')
    assert.equal(first.exception.values[0].value, 'asset store down for [email]')
    assert.equal(first.request.url, 'https://research.mistystep.io/api/radar.json')
    assert.equal(second.exception.values[0].value, 'HTTP 503 on /experiments/x.json')

    calls.length = 0
    const preview = await worker.fetch(new Request('https://research.misty-step.workers.dev/api/radar.json'), {
      ...PROD,
      ASSETS: { fetch: async () => { throw new Error('down') } },
    }, ctx)
    assert.equal(preview.status, 500)
    assert.equal(calls.length, 0, 'workers.dev errors stay local')

    const viaWorker = await worker.fetch(beacon({ event: 'radar_viewed', path: '/radar', visit: VISIT }), { ...PROD, ASSETS: { fetch: async () => assert.fail('beacon must not hit assets') } }, ctx)
    assert.equal(viaWorker.status, 202)
  } finally {
    globalThis.fetch = realFetch
  }
})

test('browser error beacons keep only a standard type and location, never text', () => {
  const parsed = parseBeacon(
    JSON.stringify({
      event: 'browser_error',
      path: '/radar',
      visit: VISIT,
      error: { type: 'jane@example.com', message: 'Invalid phone: +1 (202) 555-0143; password: "example only"', source: 'https://evil.example/x.js', line: -1 },
    }),
  )
  assert.deepEqual(parsed.error, {
    kind: 'error',
    type: 'Error',
    message: 'Error in page script (error text withheld for privacy)',
    source: null,
    line: null,
    column: null,
  })
})

test('Worker error text is scrubbed of emails, phones, secrets, long codes and query strings', () => {
  const cases = [
    ['Error with fake@example.invalid token=abcdef1234567890123456789', 'Error with [email] token=[redacted]'],
    ['api_key: abc123 and session=xyz', 'api_key: [redacted] and session=[redacted]'],
    ['fetch https://research.mistystep.io/radar?q=sample-private failed', 'fetch https://research.mistystep.io/radar failed'],
    ['Authorization failed for Bearer abc.def.ghi', 'Authorization failed for Bearer [redacted]'],
    ['Authorization: Bearer shorttok', 'Authorization: [redacted]'],
    ['Call (202) 555-0143 now', 'Call [number] now'],
    ['order 1234567 missing', 'order [number] missing'],
    ['id a1b2c3d4e5f6g7h8i9j0k1l2 gone', 'id [redacted] gone'],
    ['Invalid phone: +1 (202) 555-0143; password: "example only"', 'Invalid phone: [number]; password: [redacted]'],
    ["secret='two words' left", 'secret=[redacted] left'],
  ]
  for (const [input, expected] of cases) assert.equal(scrub(input), expected)
  // Ordinary error text stays readable for debugging.
  for (const keep of ["Unexpected token '<', \"<!doctype \"... is not valid JSON", "Cannot read properties of undefined (reading 'key')", 'line 12 col 3 v1.2.3']) {
    assert.equal(scrub(keep), keep)
  }
  assert.equal(scrub('x'.repeat(500)).length <= 300, true)
})

test('preview-only dry-run receipt on /api/t exposes PostHog scoping, UA tagging and Sentry envelope without leaking secrets', async () => {
  const host = 'https://preview-research.misty-step.workers.dev'

  const hQa = harness()
  const resQa = await handleBeacon(
    beacon(
      { event: 'experiment_viewed', path: '/experiments/review-topology-bakeoff', visit: VISIT },
      { host, headers: { 'User-Agent': 'Mozilla/5.0 MistyStep-QA/2.0' } },
    ),
    PROD,
    hQa.ctx,
    hQa.fetchImpl,
  )
  await hQa.settle()
  assert.equal(resQa.status, 202)
  assert.equal(hQa.calls.length, 0)
  const qaBody = await resQa.json()
  assert.equal(qaBody.suppressed, 'non-production-host')
  assert.deepEqual(qaBody.delivered, [])
  assert.equal(qaBody.dry_run.worker_5xx_probe, '/api/t/preview-5xx')
  assert.equal(qaBody.dry_run.sentry, null)
  assert.equal(qaBody.dry_run.posthog.opted_out, false)
  assert.equal(qaBody.dry_run.posthog.endpoint, 'https://us.i.posthog.com/i/v0/e/')
  assert.equal(qaBody.dry_run.posthog.payload.event, 'experiment_viewed')
  assert.equal(qaBody.dry_run.posthog.payload.distinct_id, VISIT)
  assert.equal('api_key' in qaBody.dry_run.posthog.payload, false)
  assert.deepEqual(qaBody.dry_run.posthog.payload.properties, {
    $host: 'research.mistystep.io',
    $pathname: '/experiments/review-topology-bakeoff',
    $current_url: 'https://research.mistystep.io/experiments/review-topology-bakeoff',
    project: 'research',
    repo: 'misty-step/research',
    environment: 'production',
    visit_id: VISIT,
    $process_person_profile: false,
    $geoip_disable: true,
    traffic_source: 'qa',
    experiment: 'review-topology-bakeoff',
    release: 'abcdef1',
  })
  assert.ok(!JSON.stringify(qaBody).includes(PROD.POSTHOG_API_KEY), 'dry_run must never leak POSTHOG_API_KEY')
  assert.ok(!JSON.stringify(qaBody).includes(PROD.SENTRY_DSN), 'dry_run must never leak SENTRY_DSN')

  const hSim = harness()
  const resSim = await handleBeacon(
    beacon(
      {
        event: 'browser_error',
        path: '/radar',
        visit: VISIT,
        error: {
          kind: 'error',
          type: 'TypeError',
          message: 'secret password="hunter2" jane@example.com +1 (202) 555-0143',
          source: '/assets/js/radar-app.mjs',
          line: 19,
          column: 4,
        },
      },
      { host, headers: { 'User-Agent': 'Mozilla/5.0 MistyStep-Simulacra/1.0' } },
    ),
    PROD,
    hSim.ctx,
    hSim.fetchImpl,
  )
  await hSim.settle()
  assert.equal(hSim.calls.length, 0)
  const simBody = await resSim.json()
  assert.equal(simBody.dry_run.posthog.payload.properties.traffic_source, 'simulacra')
  assert.equal(simBody.dry_run.sentry.content_type, 'application/x-sentry-envelope')
  assert.equal(simBody.dry_run.sentry.envelope.header.dsn, '[redacted]')
  assert.deepEqual(simBody.dry_run.sentry.envelope.item, { type: 'event' })
  const simEvent = simBody.dry_run.sentry.envelope.event
  assert.equal(simEvent.tags.project, 'research')
  assert.equal(simEvent.tags.origin, 'browser')
  assert.equal(simEvent.tags.traffic_source, 'simulacra')
  assert.equal(
    simEvent.exception.values[0].value,
    'TypeError in /assets/js/radar-app.mjs:19:4 (error text withheld for privacy)',
  )
  const simRaw = JSON.stringify(simBody)
  for (const leak of [PROD.POSTHOG_API_KEY, PROD.SENTRY_DSN, 'hunter2', 'jane@example.com', '555']) {
    assert.ok(!simRaw.includes(leak), `dry_run leaked ${leak}`)
  }

  const hGpc = harness()
  const resGpc = await handleBeacon(
    beacon({ event: '$pageview', path: '/', visit: VISIT }, { host, headers: { 'Sec-GPC': '1' } }),
    PROD,
    hGpc.ctx,
    hGpc.fetchImpl,
  )
  const gpcBody = await resGpc.json()
  assert.equal(gpcBody.dry_run.posthog.opted_out, true)
  assert.equal(gpcBody.dry_run.posthog.payload, null)

  // Production responses must never include dry_run.
  const hProd = harness()
  const resProd = await handleBeacon(beacon({ event: '$pageview', path: '/', visit: VISIT }), PROD, hProd.ctx, hProd.fetchImpl)
  await hProd.settle()
  const prodBody = await resProd.json()
  assert.equal('dry_run' in prodBody, false)
  assert.equal('suppressed' in prodBody, false)
})

test('preview-only /api/t/preview-5xx exposes scrubbed Worker Sentry envelope on non-prod and 404s in production', async () => {
  const realFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: init.body })
    return new Response('{}')
  }
  try {
    const pending = []
    const ctx = { waitUntil: (p) => pending.push(p) }
    const env = { ...PROD, ASSETS: { fetch: async () => new Response('Not found', { status: 404 }) } }

    const previewRes = await worker.fetch(
      new Request('https://preview-research.misty-step.workers.dev/api/t/preview-5xx', {
        headers: { 'User-Agent': 'Mozilla/5.0 MistyStep-QA/1.0' },
      }),
      env,
      ctx,
    )
    await Promise.all(pending)
    assert.equal(previewRes.status, 500)
    assert.equal(calls.length, 0, 'preview 5xx must not send to Sentry')
    const previewBody = await previewRes.json()
    assert.equal(previewBody.ok, false)
    assert.equal(previewBody.error, 'internal_error')
    assert.equal(previewBody.suppressed, 'non-production-host')
    assert.deepEqual(previewBody.delivered, [])
    assert.equal(previewBody.dry_run.sentry.envelope.header.dsn, '[redacted]')
    const ev = previewBody.dry_run.sentry.envelope.event
    assert.equal(ev.tags.project, 'research')
    assert.equal(ev.tags.origin, 'worker')
    assert.equal(ev.tags.status, '500')
    assert.equal(ev.tags.traffic_source, 'qa')
    assert.equal(ev.request.url, 'https://research.mistystep.io/api/t/preview-5xx')
    assert.equal(
      ev.exception.values[0].value,
      'Preview 5xx check for [email] token=[redacted] phone=[number] https://research.mistystep.io/radar',
    )
    const previewRaw = JSON.stringify(previewBody)
    for (const leak of [PROD.SENTRY_DSN, 'reader@example.invalid', 'secret123456', '555-0143', 'q=private']) {
      assert.ok(!previewRaw.includes(leak), `preview 5xx leaked ${leak}`)
    }

    // Custom ?sample=... is also scrubbed and query string never leaks into request.url.
    const customRes = await worker.fetch(
      new Request(
        'https://preview-research.misty-step.workers.dev/api/t/preview-5xx?sample=' +
          encodeURIComponent('Crash Authorization: Bearer topsecret alice@example.com (202) 555-0143'),
      ),
      env,
      ctx,
    )
    assert.equal(customRes.status, 500)
    const customBody = await customRes.json()
    assert.equal(customBody.dry_run.sentry.envelope.event.request.url, 'https://research.mistystep.io/api/t/preview-5xx')
    assert.equal(
      customBody.dry_run.sentry.envelope.event.exception.values[0].value,
      'Crash Authorization: [redacted] [email] [number]',
    )

    // In production on research.mistystep.io, /api/t/preview-5xx must be disabled (404, zero Sentry calls).
    const prodRes = await worker.fetch(new Request(`${SITE}/api/t/preview-5xx`), env, ctx)
    await Promise.all(pending)
    assert.equal(prodRes.status, 404)
    assert.equal((await prodRes.json()).error, 'not_found')
    assert.equal(calls.length, 0, 'production /api/t/preview-5xx must not trigger Sentry')
  } finally {
    globalThis.fetch = realFetch
  }
})
