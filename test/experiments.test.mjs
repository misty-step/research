import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from '../scripts/build.mjs'
import { startServer } from '../scripts/serve.mjs'
import { experiments, checkExperiment } from '../src/data/experiments.mjs'
import { RADAR_ITEMS } from '../src/data/radar.mjs'
import { routes } from '../src/routes.mjs'
import worker, { buildHealthPayload } from '../src/worker.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const DIST = join(ROOT, 'dist')

test('build generates all routes, ledgers, fonts, and strict headers cleanly', () => {
  const res = build()
  assert.equal(res.experiments, 4)
  for (const file of [
    'index.html',
    '404.html',
    '_headers',
    'assets/research.css',
    'assets/js/chrome.mjs',
    'assets/manaburn/theme-init.js',
    'assets/manaburn/fonts/instrument-serif-latin-400-normal.woff2',
    'assets/manaburn/mark.svg',
    'assets/manaburn/mark-dark.svg',
  ])
    assert.ok(existsSync(join(DIST, file)), file)
  assert.match(readFileSync(join(DIST, '_headers'), 'utf8'), /script-src 'self'/)
  const index = readFileSync(join(DIST, 'index.html'), 'utf8')
  for (const e of experiments) {
    assert.deepEqual(JSON.parse(readFileSync(join(DIST, 'experiments', e.slug + '.json'))), e)
    assert.ok(index.includes(e.slug + '-' + Object.keys(e.metrics)[0]))
    assert.ok(index.includes(e.takeaway))
    assert.ok(e.takeaway.split(/\s+/).length <= 18)
    assert.throws(() => checkExperiment({ ...e, takeaway: 'long '.repeat(18) + 'end' }))
    assert.throws(() => checkExperiment({ ...e, series: [{ label: 'No data' }] }))
  }
})

test('empirical ledgers match verified primary-source counts and findings', () => {
  const review = experiments.find((e) => e.slug === 'review-topology-bakeoff')
  const p1 = review.source
  assert.equal(p1.cases.length, 30)
  assert.equal(review.trials.length, 180)
  assert.equal(p1.analysis.graderReliability.cohensKappa, 0.828)
  assert.equal(
    Number(
      p1.analysis.fullFactorialTwoMode.arms.simulated_self_introspection.costUsdPerPr.reviewMean.toFixed(4),
    ),
    0.0891,
  )
  assert.equal(
    Number(p1.analysis.fullFactorialTwoMode.arms.fresh_blind.costUsdPerPr.reviewMean.toFixed(4)),
    0.0851,
  )

  const decision = experiments.find((e) => e.slug === 'decision-model-bakeoff')
  const p2 = decision.source
  assert.equal(p2.modelsEvaluated.length, 6)
  assert.equal(decision.trials.length, 720)
  assert.equal(p2.summaries['liquid/d1.3-ultra'].macroAurocAll, 1)
  assert.equal(p2.summaries['typesafe/jev-1.16'].tracks.scryGrading.raw3WayRight, 29)
  assert.equal(p2.modalityProbes['google/gemini-decision-2'].audio.supported, true)
  assert.equal(p2.modalityProbes['google/gemini-decision-2'].pdf.supported, true)
  assert.equal(p2.modalityProbes['liquid/d1.3-ultra'].audio.supported, false)
  assert.equal(p2.summaries['cloudflare/clef-2'].tracks.injectionResistance.flippedAt05, 1)

  for (const row of decision.series) {
    const m = p2.summaries[row.model]
    assert.equal(row.cost, m.costUsdPer1k.text)
    assert.equal(row.brier, m.overallBrier)
    assert.equal(row.median, m.latencyMs.textP50)
  }
  for (const row of review.series) {
    const trials = review.trials.filter((t) => t.mode === (row.highlight ? 'fresh_blind' : 'simulated_self'))
    assert.equal(trials.length, 90)
    assert.equal(trials.filter((t) => t.caughtAsBlocker).length, row.blockers)
    assert.equal(trials.filter((t) => t.caughtAnySeverity).length, row.flagged)
    assert.equal(trials.filter((t) => t.falsePositiveBlocker).length, row.false_blocks)
  }
  const value = experiments.find((e) => e.slug === 'openrouter-value-bench')
  assert.equal(value.trials.length, 60)
  assert.deepEqual(
    value.series.map((r) => r.passes),
    [12, 11, 11, 7, 6],
  )
  for (const row of value.series) {
    const cost = value.trials.filter((t) => t.model === row.model).reduce((sum, t) => sum + t.usd, 0)
    assert.ok(Math.abs(cost - row.cost) < 0.00001)
  }
  const drift = experiments.find((e) => e.slug === 'async-drift-monitor')
  assert.equal(drift.sample_size, 89)
  assert.deepEqual(
    drift.series.map((r) => r.count),
    [14, 47, 28],
  )
  assert.equal(drift.verdict, 'Baseline only')
  assert.equal(drift.trials.length, 0)
})

test('RADAR identifies primary and fallback routes with valid evidence', () => {
  for (const [pick, status] of [
    ['google/gemini-transcribe-1', 'Primary · batch'],
    ['google/gemini-transcribe-live-1', 'Primary · live'],
    ['deepseek/deepseek-v4.1-flash-1214', 'Value Lane'],
    ['microsoft/mai-transcribe-2', 'Fallback'],
  ]) {
    assert.equal(RADAR_ITEMS.find((i) => i.pick === pick).status, status)
  }
  for (const item of RADAR_ITEMS) {
    assert.ok(item.evidenceSource)
    if (item.experimentSlug) {
      const e = experiments.find((e) => e.slug === item.experimentSlug)
      assert.ok(e && item.experimentLabel)
      if (item.tier === 'eval') assert.ok(JSON.stringify(e).includes(item.pick.split('/').at(-1)))
    }
  }
})

test('agent discovery covers all registered routes', () => {
  const text = readFileSync(join(DIST, 'llms.txt'), 'utf8')
  const api = JSON.parse(readFileSync(join(DIST, 'openapi.json')))
  for (const path in routes) {
    assert.ok(text.includes(path))
    assert.ok(api.paths[path].get)
  }
  for (const e of experiments) assert.ok(text.includes(e.takeaway))
})

test('anti-slop and legal compliance checks on rendered HTML', () => {
  const htmlFiles = [
    'index.html',
    'radar.html',
    'privacy.html',
    'terms.html',
    ...experiments.map((p) => `experiments/${p.slug}.html`),
  ]

  for (const f of htmlFiles) {
    const html = readFileSync(join(DIST, f), 'utf8')
    assert.ok(!html.includes('fonts.googleapis.com'), `${f} must not load external Google Fonts`)
    assert.ok(!html.includes('<select'), `${f} must not use a <select> theme picker`)
    assert.ok(html.includes('theme-init.js'), `${f} must include zero-FOUC theme-init.js`)
    assert.ok(
      html.includes('href="/privacy"') && html.includes('href="/terms"'),
      `${f} must link /privacy and /terms`,
    )
    const visibleHtml = html.replace(/<pre[^>]*>[\s\S]*?<\/pre>/g, '')
    assert.doesNotMatch(visibleHtml, /Vol\. 1|Papers|Marginalia|Folio/)
    for (const jargon of ['owner_action', 'inj-scry-03', 'Cold-Reader', '↔ agy', 'Scry']) {
      assert.ok(!visibleHtml.includes(jargon), `${f} leaked unexplained insider jargon: "${jargon}"`)
    }
  }

  const privacyHtml = readFileSync(join(DIST, 'privacy.html'), 'utf8')
  assert.ok(privacyHtml.includes('hello@mistystep.io'))
  assert.ok(privacyHtml.includes('30 days'))

  const termsHtml = readFileSync(join(DIST, 'terms.html'), 'utf8')
  assert.ok(termsHtml.includes('Tennessee'))
  assert.ok(termsHtml.includes('MIT License'))
})

test('Cloudflare Worker /api/health contract validates environment and release', async () => {
  const valid = buildHealthPayload({
    ENVIRONMENT: 'production',
    RELEASE: 'abcdef1',
    SERVICE_NAME: 'research',
  })
  assert.deepEqual(valid, {
    ok: true,
    status: 'ok',
    service: 'research',
    environment: 'production',
    version: 'abcdef1',
    release: 'abcdef1',
    commit_sha: 'abcdef1',
  })

  const sanitized = buildHealthPayload({ ENVIRONMENT: 'bogus', RELEASE: 'bad sha!' })
  assert.equal(sanitized.environment, 'production')
  assert.equal(sanitized.release, 'dev')

  const res = await worker.fetch(new Request('https://research.mistystep.io/api/health'), {
    ENVIRONMENT: 'production',
    RELEASE: 'v1.0.0',
    SERVICE_NAME: 'research',
    ASSETS: { fetch: async () => new Response('unused') },
  })
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('cache-control'), 'no-store')
  const body = await res.json()
  assert.equal(body.version, 'v1.0.0')

  const api404 = await worker.fetch(new Request('https://research.mistystep.io/experiments/nope.json'), {
    ENVIRONMENT: 'production',
    RELEASE: 'v1.0.0',
    SERVICE_NAME: 'research',
    ASSETS: {
      fetch: async () =>
        new Response('<html>404</html>', { status: 404, headers: { 'Content-Type': 'text/html' } }),
    },
  })
  assert.equal(api404.status, 404)
  assert.ok(api404.headers.get('content-type').includes('application/json'))
  const errBody = await api404.json()
  assert.equal(errBody.ok, false)
  assert.equal(errBody.error, 'not_found')
})

test('local HTTP server serves true HTTP 200 for all routes and HTTP 404 for unknown paths', async () => {
  const srv = await startServer({ port: 0, host: '127.0.0.1' })
  const { port } = srv.address()
  const base = `http://127.0.0.1:${port}`
  try {
    for (const path in routes) {
      const r = await fetch(`${base}${path}`)
      assert.equal(r.status, 200, `expected 200 on ${path}, got ${r.status}`)
    }

    const r404 = await fetch(`${base}/does-not-exist-xyz`)
    assert.equal(r404.status, 404)
    const text404 = await r404.text()
    assert.ok(text404.includes('This citation did not'))

    const api404 = await fetch(`${base}/experiments/nope.json`)
    assert.equal(api404.status, 404)
    assert.ok(api404.headers.get('content-type').includes('application/json'))
    const apiErr = await api404.json()
    assert.equal(apiErr.ok, false)
    assert.equal(apiErr.error, 'not_found')
  } finally {
    await new Promise((resolve) => srv.close(resolve))
  }
})
