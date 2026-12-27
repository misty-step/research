import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from '../scripts/build.mjs'
import { startServer } from '../scripts/serve.mjs'
import { MISTY_STEP_MARK } from '../src/brand.mjs'
import { experiments, checkExperiment } from '../src/data/experiments.mjs'
import { RADAR_DOMAINS, RADAR_ITEMS, RADAR_RINGS } from '../src/data/radar.mjs'
import { routes } from '../src/routes.mjs'
import worker, { buildHealthPayload } from '../src/worker.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const DIST = join(ROOT, 'dist')

test('build generates all routes, ledgers, fonts, and strict headers cleanly', () => {
  const res = build()
  assert.equal(res.experiments, 15)
  for (const file of [
    'index.html',
    '404.html',
    '_headers',
    'assets/research.css',
    'assets/js/chrome.mjs',
    'assets/manaburn/theme-init.js',
    'assets/manaburn/fonts/instrument-serif-latin-400-normal.woff2',
    'assets/manaburn/fonts/ibm-plex-sans-latin-600-normal.woff2',
    'favicon.svg',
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

  const maelstrom = experiments.find((e) => e.slug === 'maelstrom-system1-bot-eval')
  assert.ok(maelstrom, 'missing maelstrom-system1-bot-eval ledger')
  assert.equal(maelstrom.verdict, 'HOLD')
  assert.equal(maelstrom.sample_size, 36)
  assert.equal(maelstrom.trials.length, 108)
  const ms = maelstrom.source.summary
  assert.equal(ms.seed, 20261220)
  assert.equal(ms.gamesPerArm, 36)
  assert.equal(ms.verdict.recommendation, 'HOLD')
  assert.equal(ms.verdict.latencyBarMs, 400)
  assert.equal(ms.receiptAudit.totalLiveReceipts, 1111)
  assert.equal(ms.receiptAudit.uniqueRequestIds, 1111)
  assert.equal(ms.receiptAudit.allZeroOutputTokens, true)
  assert.equal(ms.receiptAudit.totalFallbackCalls, 0)
  assert.equal(ms.receiptAudit.totalCostUsd, 0.092422662)
  assert.equal(
    ms.receiptAudit.rawGamesSha256,
    'a8a93b3567ef9d8c284985132e8b4b239f9115f8ae236124c80fe62230bb2ec9',
  )
  const gemini = maelstrom.series.find((r) => r.model === 'google/gemini-decision-2')
  const liquid = maelstrom.series.find((r) => r.model === 'liquid/d1.3-ultra')
  const control = maelstrom.series.find((r) => r.label === 'Control')
  assert.equal(gemini.win_rate, 58.33)
  assert.equal(gemini.win_ci_low, 42.2)
  assert.equal(gemini.win_ci_high, 72.86)
  assert.equal(gemini.latency_p50, 220.98)
  assert.equal(gemini.latency_p95, 578.19)
  assert.equal(gemini.blunders, 6)
  assert.equal(gemini.cost_per_game, 0.0016761)
  assert.equal(liquid.win_rate, 52.78)
  assert.equal(liquid.win_ci_low, 37.01)
  assert.equal(liquid.win_ci_high, 68.01)
  assert.equal(liquid.latency_p50, 250.25)
  assert.equal(liquid.latency_p95, 722.32)
  assert.equal(liquid.blunders, 4)
  assert.equal(liquid.cost_per_game, 0.0008912)
  assert.equal(control.win_rate, 50)
  assert.equal(control.win_ci_low, 34.47)
  assert.equal(control.win_ci_high, 65.53)
  assert.equal(control.latency_p50, 0)
  assert.equal(control.latency_p95, 0)
  assert.equal(control.blunders, 2)
  assert.equal(control.cost_per_game, 0)
  // Verify sanitized trials match aggregate counts per arm (zero leaked requestIds)
  assert.ok(!JSON.stringify(maelstrom.trials).includes('requestId'))
  for (const [armId, expected] of [
    ['A', ms.arms.A],
    ['B', ms.arms.B],
    ['C', ms.arms.C],
  ]) {
    const armTrials = maelstrom.trials.filter((t) => t.armId === armId)
    assert.equal(armTrials.length, 36)
    assert.equal(armTrials.filter((t) => t.passed).length, expected.winStats.wins)
    assert.equal(
      armTrials.reduce((sum, t) => sum + t.blunderCount, 0),
      expected.blundersTotal,
    )
    assert.equal(
      armTrials.reduce((sum, t) => sum + t.liveApiCalls, 0),
      expected.liveApiCalls,
    )
  }

  const stt = experiments.find((e) => e.slug === 'audio-transcription-model-eval')
  assert.ok(stt, 'missing audio-transcription-model-eval ledger')
  assert.equal(stt.verdict, 'Supported')
  assert.equal(stt.sample_size, 24)
  assert.equal(stt.trials.length, 120)
  const sttResults = JSON.parse(
    readFileSync(join(ROOT, 'evals', 'audio-transcription', 'results', 'results.json'), 'utf8'),
  )
  assert.equal(stt.source.receiptAudit.totalLiveSttCalls, 120)
  assert.equal(stt.source.receiptAudit.uniqueGenerationIds, 122)
  assert.equal(stt.source.receiptAudit.uniqueReceiptDigests, 122)
  assert.equal(stt.source.receiptAudit.allCallsHaveGenerationReceipt, true)
  assert.equal(stt.source.receiptAudit.rawOutputsSha256, sttResults.receiptAudit.rawOutputsSha256)
  assert.equal(stt.source.receiptAudit.manifestSha256, sttResults.receiptAudit.manifestSha256)
  assert.ok(!JSON.stringify(stt.trials).includes('gen-'), 'sanitized trials must not leak OpenRouter generation IDs')
  const trialDigests = new Set(stt.trials.map((t) => t.receiptSha256))
  assert.equal(trialDigests.size, 120, 'all 120 STT trials must carry unique 64-hex receiptSha256 digests')
  assert.ok(
    stt.trials.every(
      (t) =>
        typeof t.reference === 'string' &&
        t.reference.length > 0 &&
        typeof t.hypothesis === 'string' &&
        t.hypothesis.length > 0 &&
        typeof t.servedModel === 'string' &&
        /^[a-f0-9]{64}$/.test(t.receiptSha256 || '') &&
        t.hasGenerationReceipt === true &&
        typeof t.billedCostUsd === 'number',
    ),
    'every STT trial must include full reference, hypothesis, servedModel, unique receiptSha256, receipt flag, and billed cost',
  )
  assert.equal(stt.source.unavailableModels[0].requestedModel, 'google/gemini-transcribe-1')
  assert.equal(stt.source.unavailableModels[0].status, 'unavailable_in_sandbox')
  for (const [armId, label] of [
    ['scribe-v2', 'Scribe v2'],
    ['scribe-v2-keyterms', 'Scribe + word list'],
    ['gemini-helium-minimal', 'Helium, minimal reasoning'],
    ['gemini-helium-default', 'Helium, default reasoning'],
    ['gemini-helium-minimal-glossary', 'Helium + word list'],
  ]) {
    const row = stt.series.find((r) => r.label === label)
    const expected = sttResults.arms[armId]
    assert.ok(row, `missing series row ${label}`)
    assert.equal(row.jargon_exact, expected.jargonExactPct)
    assert.equal(row.jargon_ci_low, expected.jargonExactCiLow)
    assert.equal(row.jargon_ci_high, expected.jargonExactCiHigh)
    assert.equal(row.wer_normalized, expected.werNormalizedPct)
    assert.equal(row.wer_overall, expected.werOverallPct)
    assert.equal(row.latency_p50, expected.latencySecPerMinP50)
    assert.equal(row.latency_p95, expected.latencySecPerMinP95)
    assert.equal(row.cost_per_hour, expected.estimatedUsdPerHour)
  }
})

test('RADAR identifies primary and fallback routes with valid domains, rings, and evidence', () => {
  assert.equal(RADAR_DOMAINS.length, 5)
  assert.equal(RADAR_RINGS.length, 4)
  const domainIds = new Set(RADAR_DOMAINS.map((d) => d.id))
  const ringIds = new Set(RADAR_RINGS.map((r) => r.id))

  for (const [pick, status, ring] of [
    ['google/gemini-transcribe-1', 'Primary · batch', 'adopt'],
    ['google/gemini-transcribe-live-1', 'Primary · live', 'adopt'],
    ['deepseek/deepseek-v4.1-flash-1214', 'Value Lane', 'value'],
    ['liquid/d1.3-ultra', 'Default', 'adopt'],
    ['google/gemini-decision-2', 'Default', 'adopt'],
    ['microsoft/mai-transcribe-2', 'Fallback', 'trial'],
    ['google/gemini-decision-1', 'Retired', 'retire'],
  ]) {
    const item = RADAR_ITEMS.find((i) => i.pick === pick)
    assert.ok(item, `missing RADAR item: ${pick}`)
    assert.equal(item.status, status)
    assert.equal(item.ring, ring)
  }

  for (const item of RADAR_ITEMS) {
    assert.ok(item.evidenceSource)
    assert.ok(domainIds.has(item.domainId), `invalid domainId on ${item.id}`)
    assert.ok(ringIds.has(item.ring), `invalid ring on ${item.id}`)
    assert.ok(item.copyId, `missing copyId on ${item.id}`)
    if (item.experimentSlug) {
      const e = experiments.find((e) => e.slug === item.experimentSlug)
      assert.ok(e && item.experimentLabel)
      if (item.tier === 'eval') assert.ok(JSON.stringify(e).includes(item.pick.split('/').at(-1)))
    }
  }

  const radarJson = JSON.parse(readFileSync(join(DIST, 'api', 'radar.json'), 'utf8'))
  assert.equal(radarJson.domains.length, 5)
  assert.equal(radarJson.rings.length, 4)
  assert.equal(radarJson.items.length, RADAR_ITEMS.length)
  for (const pick of [
    'google/gemini-transcribe-1',
    'google/gemini-transcribe-live-1',
    'deepseek/deepseek-v4.1-flash-1214',
    'liquid/d1.3-ultra',
    'google/gemini-decision-2',
  ]) {
    assert.ok(radarJson.items.some((i) => i.pick === pick), `/api/radar.json missing ${pick}`)
  }

  const radarHtml = readFileSync(join(DIST, 'radar.html'), 'utf8')
  assert.ok(!radarHtml.includes('<table'), '/radar must not use a cramped HTML table')
  assert.ok(!radarHtml.includes('class="filters"'), '/radar must not hide filters inside collapsed <details>')
  assert.ok(radarHtml.includes('id="radar-search"'), '/radar must render live search input')
  assert.ok(radarHtml.includes('class="rj-radar-svg"'), '/radar must render visual radar SVG overview')
  for (const domain of RADAR_DOMAINS) {
    assert.ok(radarHtml.includes(domain.label.replaceAll('&', '&amp;')), `/radar missing domain ${domain.label}`)
  }
  for (const ring of RADAR_RINGS) {
    assert.ok(radarHtml.includes(ring.label.replaceAll('&', '&amp;')), `/radar missing ring ${ring.label}`)
  }
  for (const pick of [
    'google/gemini-transcribe-1',
    'google/gemini-transcribe-live-1',
    'deepseek/deepseek-v4.1-flash-1214',
    'liquid/d1.3-ultra',
    'google/gemini-decision-2',
  ]) {
    assert.ok(radarHtml.includes(`data-copy-id="${pick}"`), `/radar missing copyable pill for ${pick}`)
  }

  for (const e of experiments) {
    const html = readFileSync(join(DIST, 'experiments', `${e.slug}.html`), 'utf8')
    assert.match(html, /class="verdict verdict-(supported|inconclusive|refuted|baseline|hold)"/)
  }
})

test('agent discovery covers all registered routes and active RADAR models', () => {
  const text = readFileSync(join(DIST, 'llms.txt'), 'utf8')
  const api = JSON.parse(readFileSync(join(DIST, 'openapi.json')))
  for (const path in routes) {
    assert.ok(text.includes(path))
    assert.ok(api.paths[path].get)
  }
  for (const e of experiments) assert.ok(text.includes(e.takeaway))
  for (const item of RADAR_ITEMS) {
    assert.ok(text.includes(item.pick), `/llms.txt missing RADAR pick ${item.pick}`)
  }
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
    const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'))
    assert.ok(header.includes('<button id="rj-theme-toggle"') && !header.includes('<select'), `${f} must not use a <select> theme picker`)
    assert.ok(!/>[^<]*\bRADAR\b/.test(html) && !/<title>[^<]*RADAR/.test(html), `${f} must write Radar in title case`)
    assert.ok(html.includes('theme-init.js'), `${f} must include zero-FOUC theme-init.js`)
    assert.ok(
      html.includes('href="/privacy"') && html.includes('href="/terms"'),
      `${f} must link /privacy and /terms`,
    )
    // The name matrix is the one place studio names are the data under test, under a heading that says so.
    const visibleHtml = html.replace(/<pre[^>]*>[\s\S]*?<\/pre>/g, '').replace(/<table class="ar-matrix">[\s\S]*?<\/table>/, '')
    assert.doesNotMatch(visibleHtml, /Vol\. 1|Papers|Marginalia|Folio/)
    for (const jargon of ['owner_action', 'inj-scry-03', 'Cold-Reader', '↔ agy', 'Scry', 'Supercortex', 'Umber Gable']) {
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

test('research-instrument register detoxes Light broadsheet and locks 5-slot Radar subgrid cards', () => {
  const css = readFileSync(join(DIST, 'assets', 'research.css'), 'utf8')
  assert.match(css, /:root\[data-register='research-instrument'\]/, 'research.css must define research-instrument register')
  assert.doesNotMatch(css, /#ece7db|#f3efe5|Instrument Serif/i, 'research.css must not use cream broadsheet hexes or Instrument Serif')
  assert.match(css, /grid-template-rows:\s*subgrid/, 'Radar cards must align via CSS subgrid on desktop')
  assert.match(css, /\.rj-svg-domain-label\.is-dimmed\s*\{\s*fill:\s*var\(--mb-muted\)/, 'Dimmed SVG domain labels must use --mb-muted ink rather than low opacity')
  assert.doesNotMatch(css, /\.rj-svg-domain-label\.is-dimmed\s*\{[^}]*opacity:/, 'Dimmed SVG domain labels must not lower opacity below WCAG AA contrast')

  for (const f of ['index.html', 'radar.html', 'api.html']) {
    const html = readFileSync(join(DIST, f), 'utf8')
    assert.ok(html.includes('data-register="research-instrument"'), `${f} must set research-instrument register`)
    assert.ok(!html.includes('instrument-serif-latin-400'), `${f} must not preload Instrument Serif`)
    assert.ok(html.includes('ibm-plex-sans-latin-500-normal.woff2'), `${f} must preload IBM Plex Sans 500`)
    assert.ok(html.includes('ibm-plex-mono-latin-500-normal.woff2'), `${f} must preload IBM Plex Mono 500`)
  }

  const radarHtml = readFileSync(join(DIST, 'radar.html'), 'utf8')
  const cardStarts = radarHtml.match(/<article class="rj-entry-card"/g) || []
  const tops = radarHtml.match(/<div class="rj-entry-top">/g) || []
  const heads = radarHtml.match(/<div class="rj-entry-head">/g) || []
  const ctas = radarHtml.match(/<div class="rj-entry-cta">/g) || []
  const signals = radarHtml.match(/<(?:dl|div) class="rj-signal-grid/g) || []
  const guidances = radarHtml.match(/<details class="rj-guidance">/g) || []
  assert.equal(cardStarts.length, RADAR_ITEMS.length)
  assert.equal(tops.length, RADAR_ITEMS.length)
  assert.equal(heads.length, RADAR_ITEMS.length)
  assert.equal(ctas.length, RADAR_ITEMS.length)
  assert.equal(signals.length, RADAR_ITEMS.length)
  assert.equal(guidances.length, RADAR_ITEMS.length)
})

test('canonical Misty Step inline header mark and adaptive Light/Dark favicon match Manaburn', () => {
  const expectedLight = ['#171717', '#44403C', '#0562EF']
  const expectedDark = ['#F5F5F4', '#A8A29E', '#4D8DFF']
  assert.equal(MISTY_STEP_MARK.viewBox, '0 0 32 32')
  assert.equal(MISTY_STEP_MARK.slashes.length, 3)
  assert.deepEqual(
    MISTY_STEP_MARK.slashes.map((s) => s.light),
    expectedLight,
  )
  assert.deepEqual(
    MISTY_STEP_MARK.slashes.map((s) => s.dark),
    expectedDark,
  )

  const faviconSvg = readFileSync(join(DIST, 'favicon.svg'), 'utf8')
  assert.ok(faviconSvg.includes('viewBox="0 0 32 32"'), 'favicon must use canonical 32x32 viewBox')
  assert.ok(
    faviconSvg.includes('@media (prefers-color-scheme:dark)'),
    'favicon must embed dark-mode color-scheme media query',
  )
  for (const [idx, slash] of MISTY_STEP_MARK.slashes.entries()) {
    assert.ok(faviconSvg.includes(`points="${slash.points}"`), `favicon missing canonical slash ${idx} geometry`)
    assert.ok(faviconSvg.includes(slash.light), `favicon missing Light fill ${slash.light}`)
    assert.ok(faviconSvg.includes(slash.dark), `favicon missing Dark fill ${slash.dark}`)
  }

  const css = readFileSync(join(DIST, 'assets', 'research.css'), 'utf8')
  assert.ok(!css.includes('mark.svg') && !css.includes('mark-dark.svg'), 'CSS must not use legacy background-image marks')
  assert.match(css, /--ms-slash-0:\s*light-dark\(#171717,\s*#f5f5f4\)/i)
  assert.match(css, /--ms-slash-1:\s*light-dark\(#44403c,\s*#a8a29e\)/i)
  assert.match(css, /--ms-slash-2:\s*light-dark\(#0562ef,\s*#4d8dff\)/i)

  const htmlFiles = [
    'index.html',
    'radar.html',
    'privacy.html',
    'terms.html',
    '404.html',
    ...experiments.map((p) => `experiments/${p.slug}.html`),
  ]
  for (const f of htmlFiles) {
    const html = readFileSync(join(DIST, f), 'utf8')
    assert.ok(
      html.includes('<link rel="icon" href="/favicon.svg" type="image/svg+xml" sizes="any">'),
      `${f} must link adaptive /favicon.svg`,
    )
    const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'))
    assert.ok(header.includes('<svg class="brand-mark" viewBox="0 0 32 32"'), `${f} header must render inline Misty Step SVG`)
    for (const slash of MISTY_STEP_MARK.slashes) {
      assert.ok(header.includes(`points="${slash.points}"`), `${f} header SVG missing canonical slash points`)
    }
    assert.ok(header.includes('Misty Step') && header.includes('Research'), `${f} header must pair mark with Misty Step Research`)
    assert.ok(!/>\s*RESEARCH\s*</.test(header), `${f} header must not render bare all-caps RESEARCH`)
  }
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

    const home = await (await fetch(base)).text()
    const theme = base + home.match(/rel="modulepreload" href="([^"]+)"/)[1]
    const asset = await fetch(theme)
    assert.equal(asset.status, 200)
    assert.equal(asset.headers.get('cache-control'), 'public, max-age=31536000, immutable')
    const tag = asset.headers.get('etag')
    assert.ok(tag)
    assert.equal((await fetch(theme, { headers: { 'If-None-Match': tag } })).status, 304)
    const legacy = await fetch(base + '/assets/manaburn/theme.mjs')
    assert.equal(await legacy.text(), await asset.text())
    assert.doesNotMatch(legacy.headers.get('cache-control') || '', /immutable/)

    const fav = await fetch(`${base}/favicon.svg`)
    assert.equal(fav.status, 200, 'expected 200 on /favicon.svg')
    assert.ok(fav.headers.get('content-type')?.includes('image/svg+xml'), 'expected image/svg+xml for /favicon.svg')
    const favText = await fav.text()
    assert.ok(favText.includes('@media (prefers-color-scheme:dark)') && favText.includes('#4D8DFF'))

    const r404 = await fetch(`${base}/does-not-exist-xyz`)
    assert.equal(r404.status, 404)
    const text404 = await r404.text()
    assert.ok(text404.includes('This citation did not'))

    const wavRes = await fetch(`${base}/artifacts/audio-transcription-model-eval/clips/clean-01.wav`)
    assert.equal(wavRes.status, 200, 'expected 200 on published WAV clip')
    assert.ok(wavRes.headers.get('content-type')?.includes('audio/wav'), 'expected audio/wav content-type')
    assert.ok((await wavRes.arrayBuffer()).byteLength > 100000)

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

test('pages preload the shared theme and use a single immutable snapshot of the original assets', () => {
  build()
  const html = readFileSync(join(DIST, 'radar.html'), 'utf8')
  const prefix = html.match(/<link rel="modulepreload" href="(\/static\/[a-f0-9]{20})\/manaburn\/theme\.mjs">/)[1]
  const headers = readFileSync(join(DIST, '_headers'), 'utf8')
  assert.ok(headers.includes(`${prefix}/*\n  Cache-Control: public, max-age=31536000, immutable`))
  for (const page of ['index.html', 'radar.html', 'experiments/audio-transcription-model-eval.html', '404.html']) {
    const head = readFileSync(join(DIST, page), 'utf8').split('</head>')[0]
    assert.ok(head.includes(`${prefix}/js/chrome.mjs`))
    assert.ok(!head.includes('/assets/'))
    for (const [, path] of head.matchAll(/(?:href|src)="(\/static\/[^"]+)"/g)) {
      assert.ok(path.startsWith(prefix + '/'), path)
      assert.deepEqual(readFileSync(join(DIST, path)), readFileSync(join(DIST, path.replace(prefix, '/assets'))))
    }
  }
  assert.ok(readFileSync(join(DIST, prefix, 'js/chrome.mjs'), 'utf8').includes("from '../manaburn/theme.mjs'"))
})
