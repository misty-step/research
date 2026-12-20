import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from '../scripts/build.mjs'
import { startServer } from '../scripts/serve.mjs'
import { PAPERS } from '../src/data/papers.mjs'
import { RADAR_ITEMS } from '../src/data/radar.mjs'
import { getRouteTable } from '../src/routes.mjs'
import worker, { buildHealthPayload } from '../src/worker.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const DIST = join(ROOT, 'dist')

test('build generates all routes, ledgers, fonts, and strict headers cleanly', () => {
  const res = build()
  assert.equal(res.papers, 4)

  const requiredFiles = [
    'index.html',
    'radar/index.html',
    'privacy/index.html',
    'terms/index.html',
    '404.html',
    'llms.txt',
    'openapi.json',
    'api/papers.json',
    'api/radar.json',
    'assets/journal.css',
    'assets/favicon.svg',
    'assets/js/chrome.mjs',
    'assets/js/charts.mjs',
    'assets/js/radar-app.mjs',
    'assets/manaburn/manaburn.css',
    'assets/manaburn/primitives.css',
    'assets/manaburn/feedback.css',
    'assets/manaburn/theme.mjs',
    'assets/manaburn/theme-init.js',
    'assets/manaburn/fonts/instrument-serif-latin-400-normal.woff2',
    'assets/manaburn/fonts/ibm-plex-sans-latin-400-normal.woff2',
    'assets/manaburn/fonts/ibm-plex-mono-latin-400-normal.woff2',
    '_headers',
  ]

  for (const rel of requiredFiles) {
    assert.ok(existsSync(join(DIST, rel)), `missing build output: ${rel}`)
  }

  for (const p of PAPERS) {
    assert.ok(existsSync(join(DIST, `papers/${p.slug}/index.html`)), `missing paper page: ${p.slug}`)
    assert.ok(existsSync(join(DIST, `api/papers/${p.slug}.json`)), `missing json ledger: ${p.slug}`)
    assert.ok(existsSync(join(DIST, `api/papers/${p.slug}.csv`)), `missing csv ledger: ${p.slug}`)
  }
})

test('empirical ledgers match verified primary-source counts and findings', () => {
  const p1 = JSON.parse(readFileSync(join(DIST, 'api/papers/review-topology-bakeoff.json'), 'utf8'))
  assert.equal(p1.cases.length, 30)
  assert.equal(p1.runs.length, 180)
  assert.equal(p1.analysis.graderReliability.cohensKappa, 0.828)
  assert.equal(Number(p1.analysis.fullFactorialTwoMode.arms.simulated_self_introspection.costUsdPerPr.reviewMean.toFixed(4)), 0.0891)
  assert.equal(Number(p1.analysis.fullFactorialTwoMode.arms.fresh_blind.costUsdPerPr.reviewMean.toFixed(4)), 0.0851)

  const p2 = JSON.parse(readFileSync(join(DIST, 'api/papers/decision-model-bakeoff.json'), 'utf8'))
  assert.equal(p2.modelsEvaluated.length, 6)
  assert.equal(p2.requests.length, 720)
  assert.equal(p2.summaries['liquid/d1.3-ultra'].macroAurocAll, 1)
  assert.equal(p2.summaries['typesafe/jev-1.16'].tracks.scryGrading.raw3WayRight, 29)
  assert.equal(p2.modalityProbes['google/gemini-decision-2'].audio.supported, true)
  assert.equal(p2.modalityProbes['google/gemini-decision-2'].pdf.supported, true)
  assert.equal(p2.modalityProbes['liquid/d1.3-ultra'].audio.supported, false)
  assert.equal(p2.summaries['cloudflare/clef-2'].tracks.injectionResistance.flippedAt05, 1)

  const p3 = JSON.parse(readFileSync(join(DIST, 'api/papers/spellbook-anti-slop-ablation.json'), 'utf8'))
  assert.equal(p3.fourArmExperiment.armSummaries.length, 4)
  assert.equal(p3.fourArmExperiment.specimens.length, 12)
  const mbArmB = p3.fourArmExperiment.specimens.find((s) => s.domainId === 'moneyball' && s.armId === 'B')
  const mbArmA = p3.fourArmExperiment.specimens.find((s) => s.domainId === 'moneyball' && s.armId === 'A')
  assert.equal(mbArmB.s2Rank, 4)
  assert.equal(mbArmA.s2Rank, 1)
  assert.equal(p3.matchedAblation.beforeTotal, 37)
  assert.equal(p3.matchedAblation.afterTotal, 46)
  assert.equal(p3.matchedAblation.tokenBudgetsO200k[0].before, 817)
  assert.equal(p3.matchedAblation.tokenBudgetsO200k[0].after, 548)
  assert.equal(p3.moneyballDataset.players.length, 6)

  const p4 = JSON.parse(readFileSync(join(DIST, 'api/papers/moku-go-coach-eval.json'), 'utf8'))
  assert.equal(p4.positions.length, 52)
  assert.equal(p4.bankValidation.bySize['9'], 20)
  assert.equal(p4.bankValidation.bySize['13'], 16)
  assert.equal(p4.bankValidation.bySize['19'], 16)
  assert.equal(p4.summary.models['google/gemini-helium'].fabricationVetoedAttempts, 0)
  assert.equal(p4.summary.models['google/gemini-4-neon'].fabricationVetoedAttempts, 0)
  // Reconcile per-position swappedWinner tally exactly against published 18-11-15-7 (n=51) + 1 transport excluded
  const counts = p4.positions.reduce((acc, r) => {
    acc[r.swappedWinner] = (acc[r.swappedWinner] || 0) + 1
    return acc
  }, {})
  assert.equal(counts['google/gemini-helium'], 18)
  assert.equal(counts['google/gemini-4-neon'], 11)
  assert.equal(counts.tie, 15)
  assert.equal(counts.inconclusive, 7)
  assert.equal(counts.excluded_transport, 1)
  const c1304 = p4.positions.find((r) => r.id === 'c13-04')
  assert.equal(c1304.transportExcluded, true)
  assert.equal(c1304.pedagogyEvaluated, false)
})

test('RADAR exposes both House and Eval tiers with honest paper provenance', () => {
  const validSlugs = new Set(PAPERS.map((p) => p.slug))
  const house = RADAR_ITEMS.filter((i) => i.tier === 'house')
  const evalPicks = RADAR_ITEMS.filter((i) => i.tier === 'eval')
  assert.ok(house.length >= 5, 'expected >= 5 House/Ergonomic picks')
  assert.ok(evalPicks.length >= 10, 'expected >= 10 Experimental/Eval-Backed picks')

  const paperContent = new Map()
  for (const p of PAPERS) {
    const html = readFileSync(join(DIST, `papers/${p.slug}/index.html`), 'utf8').toLowerCase()
    const json = readFileSync(join(DIST, `api/papers/${p.slug}.json`), 'utf8').toLowerCase()
    paperContent.set(p.slug, `${html}\n${json}`)
  }

  const probeTokens = {
    'liquid-d1-3-ultra': 'liquid/d1.3-ultra',
    'typesafe-jev-1-16': 'typesafe/jev-1.16',
    'gemini-decision-2': 'google/gemini-decision-2',
    'cloudflare-clef-2': 'cloudflare/clef-2',
    'gpt-6-3-astra-review': 'gpt-6.3-astra',
    'gemini-helium-coach': 'google/gemini-helium',
    'gemini-decision-1-retired': 'google/gemini-decision-1',
    'house-flat-rate-seats': 'opus-5-5',
    'house-manaburn-design': '548',
    'house-blind-verify-tear': '15%',
  }

  for (const item of RADAR_ITEMS) {
    if (item.paperSlug !== null) {
      assert.ok(validSlugs.has(item.paperSlug), `invalid paperSlug on RADAR item ${item.id}: ${item.paperSlug}`)
      assert.ok(item.paperLabel, `missing paperLabel on linked RADAR item ${item.id}`)
      const token = probeTokens[item.id] || item.pick.toLowerCase()
      const corpus = paperContent.get(item.paperSlug)
      assert.ok(
        corpus.includes(token.toLowerCase()),
        `RADAR item ${item.id} links to ${item.paperSlug}, but "${token}" does not appear in that paper`,
      )
    } else {
      assert.ok(item.evidenceSource && item.evidenceSource.length > 0, `unlinked RADAR item ${item.id} must declare evidenceSource`)
    }
  }

  // Models from internal benches not yet published as Papers 01-04 must NOT link to unrelated papers
  for (const unlinkedId of ['gpt-6-luna', 'mai-transcribe-2', 'nano-banana-3', 'deepseek-v4-1-flash', 'amazon-ergo-1-0']) {
    const item = RADAR_ITEMS.find((i) => i.id === unlinkedId)
    assert.ok(item, `missing expected RADAR item ${unlinkedId}`)
    assert.equal(item.paperSlug, null, `${unlinkedId} must not link to an unrelated paper`)
  }
})

test('route-generated /llms.txt and /openapi.json match live route table without drift', () => {
  const routes = getRouteTable()
  const llms = readFileSync(join(DIST, 'llms.txt'), 'utf8')
  const openapi = JSON.parse(readFileSync(join(DIST, 'openapi.json'), 'utf8'))

  for (const r of routes.all) {
    assert.ok(llms.includes(r.path), `/llms.txt missing route ${r.path}`)
  }
  for (const r of routes.api) {
    assert.ok(openapi.paths[r.path], `/openapi.json missing API route ${r.path}`)
  }
})

test('anti-slop and legal compliance checks on rendered HTML', () => {
  const htmlFiles = [
    'index.html',
    'radar/index.html',
    'privacy/index.html',
    'terms/index.html',
    ...PAPERS.map((p) => `papers/${p.slug}/index.html`),
  ]

  for (const f of htmlFiles) {
    const html = readFileSync(join(DIST, f), 'utf8')
    assert.ok(!html.includes('fonts.googleapis.com'), `${f} must not load external Google Fonts`)
    assert.ok(!html.includes('<select'), `${f} must not use a <select> theme picker`)
    assert.ok(html.includes('theme-init.js'), `${f} must include zero-FOUC theme-init.js`)
    assert.ok(html.includes('href="/privacy"') && html.includes('href="/terms"'), `${f} must link /privacy and /terms`)
    // Strip embedded JSON script tags before checking reader-facing HTML copy for unexplained insider shorthand
    const visibleHtml = html.replace(/<script[^>]*type="application\/json"[^>]*>[\s\S]*?<\/script>/g, '')
    for (const jargon of ['owner_action', 'inj-scry-03', 'Cold-Reader', '↔ agy', 'Scry']) {
      assert.ok(!visibleHtml.includes(jargon), `${f} leaked unexplained insider jargon: "${jargon}"`)
    }
  }

  const privacyHtml = readFileSync(join(DIST, 'privacy/index.html'), 'utf8')
  assert.ok(privacyHtml.includes('hello@mistystep.io'))
  assert.ok(privacyHtml.includes('30 days'))

  const termsHtml = readFileSync(join(DIST, 'terms/index.html'), 'utf8')
  assert.ok(termsHtml.includes('Tennessee'))
  assert.ok(termsHtml.includes('MIT License'))
})

test('Cloudflare Worker /api/health contract validates environment and release', async () => {
  const valid = buildHealthPayload({ ENVIRONMENT: 'production', RELEASE: 'abcdef1', SERVICE_NAME: 'research' })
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

  const api404 = await worker.fetch(new Request('https://research.mistystep.io/api/papers/nope.json'), {
    ENVIRONMENT: 'production',
    RELEASE: 'v1.0.0',
    SERVICE_NAME: 'research',
    ASSETS: { fetch: async () => new Response('<html>404</html>', { status: 404, headers: { 'Content-Type': 'text/html' } }) },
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
    for (const path of [
      '/',
      '/radar',
      '/privacy',
      '/terms',
      '/llms.txt',
      '/openapi.json',
      '/api/health',
      '/api/papers.json',
      '/api/radar.json',
      ...PAPERS.flatMap((p) => [`/papers/${p.slug}`, `/api/papers/${p.slug}.json`, `/api/papers/${p.slug}.csv`]),
    ]) {
      const r = await fetch(`${base}${path}`)
      assert.equal(r.status, 200, `expected 200 on ${path}, got ${r.status}`)
    }

    const r404 = await fetch(`${base}/does-not-exist-xyz`)
    assert.equal(r404.status, 404)
    const text404 = await r404.text()
    assert.ok(text404.includes('This citation did not'))

    const api404 = await fetch(`${base}/api/papers/nope.json`)
    assert.equal(api404.status, 404)
    assert.ok(api404.headers.get('content-type').includes('application/json'))
    const apiErr = await api404.json()
    assert.equal(apiErr.ok, false)
    assert.equal(apiErr.error, 'not_found')
  } finally {
    await new Promise((resolve) => srv.close(resolve))
  }
})
