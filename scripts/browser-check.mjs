import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { startServer } from './serve.mjs'
import { COUNCIL_SLUG, documents } from '../src/data/council.mjs'
import { experiments, hasFullPage } from '../src/data/experiments.mjs'

const out = process.env.PROOF_DIR || '/tmp/research-proofs'
mkdirSync(out, { recursive: true })
const srv = await startServer({ port: 0, host: '127.0.0.1' })
const baseURL = process.env.CHECK_URL || 'http://127.0.0.1:' + srv.address().port
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  headless: !process.env.DISPLAY,
  args: ['--no-sandbox'],
})
const errors = []
const beacons = []

async function check(width, colorScheme) {
  const height = width === 390 ? 844 : width === 1440 ? 900 : 920
  const page = await browser.newPage({
    baseURL,
    viewport: { width, height },
    colorScheme,
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  page.setDefaultTimeout(5000)
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`)
  })
  await page.exposeFunction('__recordBeacon', (body) => beacons.push(JSON.parse(body)))
  await page.addInitScript(() => {
    const realFetch = window.fetch.bind(window)
    window.fetch = (url, init) => {
      if (url === '/api/t') window.__recordBeacon(init.body)
      return realFetch(url, init)
    }
  })
  page.on('request', async (r) => {
    if (new URL(r.url()).pathname !== '/api/t') return
    const headers = await r.allHeaders().catch(() => ({}))
    if (headers.referer) errors.push(`beacon sent Referer ${headers.referer}`)
    if (headers.cookie) errors.push('beacon sent a cookie')
  })
  page.on('response', (r) => {
    if (new URL(r.url()).pathname === '/api/t' && r.status() !== 202) errors.push(`beacon ${r.status()}`)
  })
  const loc = (selector) => page.locator(selector)

  async function clickInPlace(selector) {
    const control = loc(selector)
    await control.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    const position = () => page.evaluate(() => [performance.timeOrigin, scrollX, scrollY])
    const before = await position()
    await control.click()
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.deepEqual(await position(), before, `${selector} navigated or moved the viewport`)
  }

  async function capture(label, opts = {}) {
    await page.evaluate(() => document.fonts.ready)
    await page.mouse.move(2, 2)
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `${label} (${width} ${colorScheme}) horizontal overflow`,
    )
    await page.screenshot({ path: out + '/' + [label, width, colorScheme].join('-') + '.png', ...opts })
  }

  const LIGHT_SLASHES = ['rgb(23, 23, 23)', 'rgb(68, 64, 60)', 'rgb(5, 98, 239)']
  const DARK_SLASHES = ['rgb(245, 245, 244)', 'rgb(168, 162, 158)', 'rgb(77, 141, 255)']

  async function assertHeaderMarkAndChrome(label, expectedScheme) {
    const info = await page.evaluate(() => {
      const nav = document.querySelector('header nav')
      const brand = nav.querySelector('a.brand')
      const polygons = [...brand.querySelectorAll('svg.brand-mark polygon')]
      const fills = polygons.map((p) => getComputedStyle(p).fill)
      const items = [...nav.children].map((el) => {
        const r = el.getBoundingClientRect()
        return {
          tag: el.tagName,
          text: el.innerText.trim().replace(/\s+/g, ' '),
          top: r.top,
          bottom: r.bottom,
          centerY: (r.top + r.bottom) / 2,
          width: r.width,
          height: r.height,
          right: r.right,
        }
      })
      return {
        brandText: brand.innerText.trim().replace(/\s+/g, ' '),
        polygonCount: polygons.length,
        fills,
        items,
        navHeight: nav.getBoundingClientRect().height,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }
    })
    assert.equal(info.brandText, 'Misty Step Research', `${label} brand text mismatch: ${info.brandText}`)
    assert.equal(info.polygonCount, 3, `${label} must render 3 canonical slash polygons inline`)
    assert.deepEqual(
      info.fills,
      expectedScheme === 'dark' ? DARK_SLASHES : LIGHT_SLASHES,
      `${label} (${width} ${expectedScheme}) mark slash fills mismatch`,
    )
    assert.ok(info.scrollWidth <= info.innerWidth, `${label} (${width} ${expectedScheme}) horizontal overflow`)
    const centers = info.items.map((i) => i.centerY)
    assert.ok(
      Math.max(...centers) - Math.min(...centers) <= 2,
      `${label} (${width} ${expectedScheme}) header must stay single-row: ${JSON.stringify(info.items)}`,
    )
    for (const item of info.items) {
      assert.ok(item.height >= 44, `${label} (${width}) header tap target height < 44px: ${JSON.stringify(item)}`)
      assert.ok(item.width >= 44, `${label} (${width}) header tap target width < 44px: ${JSON.stringify(item)}`)
      assert.ok(item.right <= info.innerWidth + 0.5, `${label} (${width}) header item clipped right: ${JSON.stringify(item)}`)
    }
  }

  await page.goto('/')
  await capture('index')
  await assertHeaderMarkAndChrome('index-initial', colorScheme)
  assert.equal(await loc('.card figure').count(), experiments.length + 1)
  const bg = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)
  const start = await bg()
  const other = colorScheme === 'light' ? 'dark' : 'light'
  await page.emulateMedia({ colorScheme: other })
  assert.notEqual(await bg(), start)
  await assertHeaderMarkAndChrome('index-os-switch', other)
  for (const mode of ['light', 'dark', 'system']) {
    await loc('#rj-theme-toggle').press('Enter')
    assert.equal(await loc('#rj-theme-toggle').getAttribute('data-theme-mode'), mode)
    const activeScheme = mode === 'system' ? other : mode
    await assertHeaderMarkAndChrome(`index-toggle-${mode}`, activeScheme)
    if (mode === 'light') {
      await page.reload()
      await assertHeaderMarkAndChrome('index-reload-light', 'light')
    }
  }
  await page.emulateMedia({ colorScheme })
  assert.equal(await bg(), start)
  await assertHeaderMarkAndChrome('index-restored', colorScheme)

  for (const e of experiments) {
    const path = '/experiments/' + e.slug
    await loc('.card[href="' + path + '"]').click()
    await page.waitForURL('**' + path)
    await capture(e.slug)
    assert.ok(
      await loc(hasFullPage(e) ? '.ar-tiles' : 'figure:visible .plot').first().evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight),
    )
    const verdictStyle = await loc('.workbench .facts .verdict').evaluate((el) => {
      const s = getComputedStyle(el)
      return { width: parseFloat(s.borderTopWidth), color: s.borderTopColor, radius: parseFloat(s.borderRadius) }
    })
    assert.ok(verdictStyle.width >= 1, `${e.slug} verdict badge missing border width`)
    assert.notEqual(verdictStyle.color, 'rgba(0, 0, 0, 0)', `${e.slug} verdict badge border is transparent`)
    assert.ok(verdictStyle.radius >= 4, `${e.slug} verdict badge missing border radius`)

    for (const button of await loc('.switch button').all()) {
      await button.press('Enter')
      assert.ok(await loc('#' + (await button.getAttribute('aria-controls'))).isVisible())
      // Every chart on the page still shows exactly one measure.
      assert.equal(await loc('.evidence figure:visible').count(), await loc('.evidence').count())
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    }
    if (e.slug === 'maelstrom-system1-bot-eval') {
      // Verify interactive Wilson CI, 400 ms latency threshold, 6-category blunder taxonomy & receipt copy
      await loc('.switch button[aria-controls="maelstrom-system1-bot-eval-win_rate"]').click()
      await loc('#maelstrom-system1-bot-eval-win_rate [data-inspect-row]').nth(1).click()
      assert.ok((await loc('#maelstrom-system1-bot-eval-win_rate [data-chart-readout]').textContent()).includes('52.8%'))

      await clickInPlace('.switch button[aria-controls="maelstrom-system1-bot-eval-latency_p95"]')
      await page.evaluate(() => window.scrollTo(0, 0))
      await capture('maelstrom-latency')
      await loc('#maelstrom-system1-bot-eval-latency_p95 [data-inspect-row]').nth(1).click()
      assert.ok((await loc('#maelstrom-system1-bot-eval-latency_p95 [data-chart-readout]').textContent()).includes('722 ms'))

      await loc('.switch button[aria-controls="maelstrom-system1-bot-eval-blunders"]').click()
      await page.evaluate(() => window.scrollTo(0, 0))
      await capture('maelstrom-blunders')
      assert.equal(await loc('#maelstrom-system1-bot-eval-blunders .tax-row').count(), 6)
      await loc('#maelstrom-system1-bot-eval-blunders [data-tax-arm="2"]').click()
      assert.equal(await loc('#maelstrom-system1-bot-eval-blunders [data-tax-arm="2"]').getAttribute('aria-pressed'), 'true')
      await loc('#maelstrom-system1-bot-eval-blunders [data-tax-arm="all"]').click()

      await loc('[data-copy-target="#repro-commands"]').click()
      assert.ok((await page.evaluate(() => navigator.clipboard.readText())).includes('evals/bot-bench/run.mts audit'))
    }
    if (e.slug === 'audio-transcription-model-eval') {
      assert.ok(await loc('.rj-testing-banner').isVisible(), 'missing testing banner')
      await capture('stt-top')
      await capture('stt-full-length', { fullPage: true })
      // A point and its legend row select together and update the sentence under the chart
      await loc('.ar-key[data-inspect-key="gemini-helium-default"]').click()
      assert.equal(await loc('.ar-point[data-inspect-key="gemini-helium-default"]').getAttribute('aria-pressed'), 'true')
      assert.ok((await loc('[data-chart-readout]').textContent()).includes('Scribe + word list is cheaper and more accurate'))
      assert.equal(await loc('.ar-matrix tbody tr').count(), 20)
      await loc('#billing > summary').press('Enter')
      assert.ok((await loc('#billing .ar-eq').textContent()).includes('$0.129954'))
      await capture('stt-billing')
      await loc('.rj-full-page-link').click()
      await page.waitForURL('**/full')
      assert.equal(await loc('header nav').count(), 0)
      assert.equal(await loc('details.ar-fold[open]').count(), 6)
      await capture('stt-standalone')
      await loc('.rj-full-page-link').click()
      await page.waitForURL('**/' + e.slug)
      await loc('#samples > summary').press('Enter')
      const blindToggle = loc('[data-blind-toggle]')
      assert.equal(await loc('[data-blind-code]').first().textContent(), 'cobalt-meadow')
      await blindToggle.click()
      assert.equal(await loc('[data-blind-code]').first().textContent(), 'Scribe + word list')
      await capture('stt-blind-revealed')
      await blindToggle.click()
      await loc('#receipts > summary').press('Enter')
      await loc('[data-copy-target="#repro-commands"]').click()
      assert.ok((await page.evaluate(() => navigator.clipboard.readText())).includes('evals/audio-transcription/run.mjs audit'))
      for (const summary of await loc('summary').all())
        if ((await summary.evaluate((el) => el.parentElement.open)) === true) await summary.press('Enter')
    }
    if (e.effort_sweep) {
      await capture('effort-top')
      await capture('effort-full-length', { fullPage: true })
      const arm = e.effort_sweep.arms.find((a) => a.arm === 'sonnet-medium')
      await loc('.ar-key[data-inspect-key="sonnet-medium"]').click()
      assert.equal(await loc('.ar-point[data-inspect-key="sonnet-medium"]').getAttribute('aria-pressed'), 'true')
      assert.ok((await loc('[data-chart-readout]').textContent()).includes(`Sonnet medium: ${arm.code.review_mean.toFixed(2)} out of 5`))
      assert.equal(await loc('.ef-matrix tbody tr').count(), 6)
      assert.equal(await loc('.ef-runs i').count(), e.effort_sweep.pdf_trials.length)
      assert.equal(await loc('.ef-runs i.is-short').count(), e.effort_sweep.pdf_trials.filter((t) => t.found < t.planted).length)
      await loc('.rj-full-page-link').click()
      await page.waitForURL('**/full')
      assert.equal(await loc('header nav').count(), 0)
      assert.equal(await loc('details.ar-fold[open]').count(), 6)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'full page overflows')
      await loc('.rj-full-page-link').click()
      await page.waitForURL('**/' + e.slug)
    }
    if (e.ergonomics) {
      await capture('ergonomics-top')
      await capture('ergonomics-full-length', { fullPage: true })
      assert.equal(await loc('.eg-grid').first().locator('tbody tr').count(), 10)
    }
    for (const summary of await loc('summary').all()) await summary.press('Enter')
    assert.equal(await loc('details[open]').count(), hasFullPage(e) ? 7 : e.ergonomics ? 5 : 2)
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `${e.slug} (${width} ${colorScheme}) horizontal overflow with details open`,
    )
    if (e.slug === 'maelstrom-system1-bot-eval' && width === 390) {
      await loc('details').last().scrollIntoViewIfNeeded()
      await capture('maelstrom-ledger-open')
    }
    await loc('[data-copy]').click()
    assert.deepEqual(JSON.parse(await page.evaluate(() => navigator.clipboard.readText())), e)
    const download = page.waitForEvent('download')
    await loc('[download]').click()
    assert.deepEqual(JSON.parse(readFileSync(await (await download).path())), e)
    await loc('.return').click()
  }

  // Council: the comparison, then every full text, by ordinary links
  await loc(`.card[href="/experiments/${COUNCIL_SLUG}"]`).click()
  await page.waitForURL('**/' + COUNCIL_SLUG)
  await capture('council-top')
  await capture('council-full-length', { fullPage: true })
  assert.equal(await loc('.cn-matrix tbody tr').count(), 7)
  for (const d of documents) {
    await loc(`.cn-doc[href="/experiments/${d.slug}"]`).click()
    await page.waitForURL('**/' + d.slug)
    await capture(d.slug)
    if (d.id === 'astra') await capture(d.slug + '-full-length', { fullPage: true })
    await loc('.cn-toc summary').click()
    assert.ok(await loc('.cn-full').isVisible())
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${d.slug} (${width}) overflows`)
    await page.goto('/experiments/' + COUNCIL_SLUG)
  }

  // Radar: title case, single-row toolbar, chart above the fold
  await loc('header [href="/radar"]').click()
  await page.waitForURL('**/radar')
  await capture('radar')
  await assertHeaderMarkAndChrome('radar', colorScheme)
  assert.equal(await loc('header [href="/radar"]').innerText(), 'Radar')
  assert.equal(await loc('h1').innerText(), 'Radar')
  assert.ok((await page.title()).startsWith('Radar'), 'document title starts with title-case Radar')
  assert.ok(!(await page.evaluate(() => document.body.innerText)).includes('RADAR'), 'no all-caps RADAR visible')
  for (const sel of ['header [href="/radar"]', 'h1']) {
    assert.equal(await loc(sel).evaluate((el) => getComputedStyle(el).textTransform), 'none')
  }
  if (width >= 1280) {
    const tops = await page.evaluate(() =>
      [...document.querySelectorAll('.rj-toolbar > *')].map((el) => Math.round(el.getBoundingClientRect().top)),
    )
    assert.equal(new Set(tops).size, 1, `toolbar must be one row at ${width}px: ${tops}`)
    await loc('#radar-search').fill('gemini')
    await loc('#radar-search').blur()
    const searchTops = await page.evaluate(() =>
      [...document.querySelectorAll('.rj-toolbar > *')].map((el) => Math.round(el.getBoundingClientRect().top)),
    )
    assert.equal(new Set(searchTops).size, 1, `toolbar must stay one row while searching at ${width}px: ${searchTops}`)
    await loc('#radar-search-clear').click()
    await page.setViewportSize({ width: 1440, height: 900 })
    const svgBottom = await loc('.rj-radar-svg').evaluate((el) => el.getBoundingClientRect().bottom)
    assert.ok(svgBottom <= 900, `radar chart must be fully above the fold at 1440x900 (bottom ${svgBottom})`)
    await page.setViewportSize({ width, height })
  }

  // 1. Live filters & visual overview immediately visible (zero collapsed <details> hiding filters)
  assert.ok(await loc('#radar-search').isVisible(), 'search input must be immediately visible')
  assert.ok(await loc('#radar-ring-group').isVisible(), 'ring filters must be immediately visible')
  assert.ok(await loc('#radar-domain-select').isVisible(), 'domain filter must be immediately visible')
  assert.ok(await loc('#radar-sort-select').isVisible(), 'order control must be immediately visible')
  assert.ok(await loc('.rj-radar-svg').isVisible(), 'visual radar SVG must be visible')
  assert.equal(await loc('table').count(), 0, 'cramped table must be removed')

  // 2. Scroll cleanly to swimlane header & capture cards view
  await page.evaluate(() => {
    const el = document.querySelector('[data-swimlane="reasoning-coding"]')
    if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 12)
  })
  await capture('radar-cards')

  // 2b. Zero newspaper broadsheet collapse (non-cream canvas + non-serif h1) & 0px card-row CTA baseline drift
  const instrumentAudit = await page.evaluate(() => {
    const parseRgb = (s) => {
      const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(s || '')
      return m ? [+m[1], +m[2], +m[3]] : null
    }
    const bg = parseRgb(getComputedStyle(document.body).backgroundColor)
    let isWarmCream = false
    if (bg) {
      const [r, g, b] = bg.map((v) => v / 255)
      const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2
      const d = max - min
      const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
      let h = 0
      if (d !== 0) {
        if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60
        else if (max === g) h = ((b - r) / d + 2) * 60
        else h = ((r - g) / d + 4) * 60
      }
      isWarmCream = l >= 0.84 && l <= 0.97 && h >= 24 && h <= 58 && s >= 0.14
    }
    const h1 = document.querySelector('h1')
    const primaryH1 = (h1 ? getComputedStyle(h1).fontFamily : '').split(',')[0].trim()
    const isSerifH1 = /(?:\bserif\b|georgia|times|garamond|playfair|merriweather|instrument\s+serif)/i.test(primaryH1) && !/sans-serif/i.test(primaryH1)
    const driftedRows = []
    for (const grid of document.querySelectorAll('.rj-swimlane-grid')) {
      if (grid.getBoundingClientRect().width <= 0) continue
      const cards = [...grid.querySelectorAll(':scope > .rj-entry-card')].filter((c) => !c.hidden && c.getBoundingClientRect().width > 0)
      const rows = []
      for (const c of cards) {
        const top = c.getBoundingClientRect().top
        const row = rows.find((r) => Math.abs(r.top - top) <= 6)
        if (row) row.cards.push(c)
        else rows.push({ top, cards: [c] })
      }
      for (const row of rows) {
        if (row.cards.length < 2) continue
        const tops = row.cards.map((c) => c.querySelector('.rj-model-pill').getBoundingClientRect().top)
        const spread = Math.max(...tops) - Math.min(...tops)
        if (spread > 1) driftedRows.push({ ids: row.cards.map((c) => c.dataset.id), spread: +spread.toFixed(2) })
      }
    }
    return { isWarmCream, isSerifH1, primaryH1, driftedRows }
  })
  assert.equal(instrumentAudit.isWarmCream, false, `Radar (${width} ${colorScheme}) must not render warm cream broadsheet canvas`)
  assert.equal(instrumentAudit.isSerifH1, false, `Radar (${width} ${colorScheme}) must not render serif broadsheet h1 (${instrumentAudit.primaryH1})`)
  assert.deepEqual(instrumentAudit.driftedRows, [], `Radar (${width} ${colorScheme}) card-row CTA baseline drift: ${JSON.stringify(instrumentAudit.driftedRows)}`)

  // 3. Zero mid-token wrapping on EVERY canonical model pill (single-line nowrap check)
  const pillAudit = await page.evaluate(() => {
    const pills = [...document.querySelectorAll('.rj-model-pill')]
    const bad = []
    for (const pill of pills) {
      const idEl = pill.querySelector('.rj-model-id')
      // Compact pills stay on one line; multi-model pills may wrap only between whole IDs
      const units = pill.classList.contains('rj-model-pill-wrap') ? [...idEl.querySelectorAll('.rj-id-token')] : [idEl]
      const lineCounts = units.map((u) => {
        const range = document.createRange()
        range.selectNodeContents(u)
        return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size
      })
      const rects = { length: Math.max(...lineCounts) }
      const overflow = pill.scrollWidth > pill.clientWidth + 1 || pill.getBoundingClientRect().right > window.innerWidth + 1
      if (rects.length !== 1 || overflow) {
        bad.push({ text: idEl.textContent, lines: rects.length, overflow, pillRight: pill.getBoundingClientRect().right, vw: window.innerWidth })
      }
    }
    return { count: pills.length, bad }
  })
  assert.ok(pillAudit.count >= 25, `expected >= 25 model pills, got ${pillAudit.count}`)
  assert.deepEqual(pillAudit.bad, [], `wrapped or overflowing model pills at ${width}px: ${JSON.stringify(pillAudit.bad)}`)

  // 4. 1-click Copy ID interaction & "Copied" confirmation
  for (const id of ['google/gemini-transcribe-live-1', 'opus-5-5, gpt-6.3-astra, gemini-4-neon']) {
    const pill = loc(`[data-copy-id="${id}"]`)
    await pill.scrollIntoViewIfNeeded()
    const box = () => pill.evaluate((el) => {
      const r = el.getBoundingClientRect()
      const c = el.closest('article').getBoundingClientRect()
      return [r.x, r.width, r.height, c.height].map(Math.round)
    })
    const before = await box()
    await pill.click()
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), id)
    assert.equal(await pill.locator('.rj-copy-label').textContent(), 'Copied')
    assert.deepEqual(await box(), before, `Copied feedback shifted layout for ${id} at ${width}px`)
  }
  const liveTranscribePill = loc('[data-copy-id="google/gemini-transcribe-live-1"]')
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    `copied pill caused overflow at ${width}px`,
  )

  // 5. Expandable "When to use & switch trigger" guidance
  const firstGuidance = loc('#entry-gemini-transcribe-live-1 .rj-guidance summary')
  await firstGuidance.click()
  assert.ok(await loc('#entry-gemini-transcribe-live-1 .rj-guidance-body').isVisible())

  // 6. Interactive SVG blip hover (zero layout shift) + ring & domain click filtering
  await page.evaluate(() => window.scrollTo(0, 0))
  const overviewBefore = await loc('.rj-radar-overview').boundingBox()
  await loc('[data-blip-id="deepseek-v4-1-flash"]').hover()
  assert.ok((await loc('#radar-status-text').textContent()).includes('deepseek/deepseek-v4.1-flash-1214'))
  const overviewAfter = await loc('.rj-radar-overview').boundingBox()
  assert.equal(Math.round(overviewAfter.height), Math.round(overviewBefore.height), 'blip hover must not shift overview layout')
  await page.mouse.move(2, 2)

  await loc('.rj-svg-ring-label[data-svg-ring="value"]').click()
  assert.equal(await loc('#radar-ring-group [data-ring-filter="value"]').getAttribute('aria-pressed'), 'true')
  assert.equal(await loc('[data-blip-id="gemini-decision-1-retired"]').evaluate((el) => el.classList.contains('is-dimmed')), true)
  assert.ok(await loc('#entry-deepseek-v4-1-flash').isVisible())
  assert.equal(await loc('#entry-gemini-decision-1-retired').isVisible(), false)
  // Click again to clear ring filter
  await loc('#radar-ring-group [data-ring-filter="all"]').click()

  await loc('.rj-svg-domain-label[data-svg-domain="reasoning-coding"]').click()
  assert.equal(await loc('#radar-domain-select').inputValue(), 'reasoning-coding')
  await page.waitForTimeout(250)
  const domainContrast = await page.evaluate(() => {
    const parseColor = (str) => {
      const m = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/.exec(str || '')
      return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null
    }
    const blend = (fg, bg) => ({
      r: fg.r * fg.a + bg.r * (1 - fg.a),
      g: fg.g * fg.a + bg.g * (1 - fg.a),
      b: fg.b * fg.a + bg.b * (1 - fg.a),
      a: 1,
    })
    const lum = ({ r, g, b }) => {
      const [rl, gl, bl] = [r, g, b].map((v) => {
        const s = v / 255
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * rl + 0.7152 * gl + 0.0722 * bl
    }
    const contrast = (a, b) => {
      const l1 = lum(a), l2 = lum(b)
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
    }
    const resolveBg = (el) => {
      const chain = []
      let cur = el
      while (cur && cur.nodeType === 1) {
        const c = parseColor(getComputedStyle(cur).backgroundColor)
        if (c && c.a > 0) {
          chain.push(c)
          if (c.a >= 0.995) break
        }
        cur = cur.parentElement
      }
      const rootDark = matchMedia('(prefers-color-scheme: dark)').matches
      let acc = rootDark ? { r: 14, g: 17, b: 21, a: 1 } : { r: 255, g: 255, b: 255, a: 1 }
      for (let i = chain.length - 1; i >= 0; i--) acc = blend(chain[i], acc)
      return acc
    }
    return [...document.querySelectorAll('.rj-svg-domain-label')].map((el) => {
      const cs = getComputedStyle(el)
      const fg = parseColor(cs.fill)
      let op = 1
      for (let cur = el; cur && cur.nodeType === 1; cur = cur.parentElement) {
        op *= parseFloat(getComputedStyle(cur).opacity || '1')
      }
      const bg = resolveBg(el)
      const effFg = blend({ ...fg, a: fg.a * op }, bg)
      return {
        domain: el.getAttribute('data-svg-domain'),
        dimmed: el.classList.contains('is-dimmed'),
        active: el.classList.contains('is-active'),
        opacity: +op.toFixed(2),
        ratio: +contrast(effFg, bg).toFixed(2),
      }
    })
  })
  assert.equal(domainContrast.filter((d) => d.dimmed).length, 4, 'selecting one domain must mark the other four as dimmed')
  for (const d of domainContrast) {
    assert.ok(
      d.ratio >= 4.5,
      `Radar (${width} ${colorScheme}) domain label ${d.domain} (dimmed=${d.dimmed}, opacity=${d.opacity}) contrast ${d.ratio}:1 < 4.5:1`,
    )
  }

  await loc('.rj-svg-domain-label[data-svg-domain="speech-audio"]').click()
  assert.equal(await loc('#radar-domain-select').inputValue(), 'speech-audio')
  assert.ok(await loc('#entry-gemini-transcribe-1').isVisible())
  assert.ok(await loc('#entry-gemini-transcribe-live-1').isVisible())
  assert.equal(await loc('#entry-liquid-d1-3-ultra').isVisible(), false)

  // 6b. Models-only toggle hides studio standards and dims their blips
  await loc('#radar-domain-select').selectOption('all')
  await clickInPlace('#radar-models-toggle')
  assert.equal(await loc('#radar-models-toggle').getAttribute('aria-pressed'), 'true')
  assert.equal(await loc('[data-radar-entry][data-tier="studio"]:not([hidden])').count(), 0)
  assert.ok((await loc('[data-radar-entry][data-tier="eval"]:not([hidden])').count()) > 0)
  assert.equal(await loc('[data-blip-id][data-tier="studio"]:not(.is-dimmed)').count(), 0)
  await clickInPlace('#radar-models-toggle')

  // 6c. Closed selects show their full value; chart labels stay readable
  await loc('#radar-domain-select').selectOption('infrastructure-auth')
  await loc('#radar-sort-select').selectOption('accuracy')
  for (const sel of ['#radar-domain-select', '#radar-sort-select']) {
    const fits = await loc(sel).evaluate((el) => {
      const probe = document.createElement('span')
      probe.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${getComputedStyle(el).font}`
      probe.textContent = el.selectedOptions[0].text
      document.body.append(probe)
      const s = getComputedStyle(el)
      const room = el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)
      const need = probe.getBoundingClientRect().width
      probe.remove()
      return need <= room + 0.5
    })
    assert.ok(fits, `${sel} value is cut off at ${width}px`)
  }
  await loc('#radar-sort-select').selectOption('default')
  await loc('#radar-domain-select').selectOption('speech-audio')
  const minLabelPx = await page.evaluate(() => {
    const scale = document.querySelector('.rj-radar-svg').getBoundingClientRect().width / 540
    return Math.min(
      ...[...document.querySelectorAll('.rj-svg-domain-label, .rj-svg-ring-label text')].map((t) => {
        const ringScale = parseFloat(getComputedStyle(t.closest('.rj-svg-ring-label') || t).scale) || 1
        return parseFloat(getComputedStyle(t).fontSize) * scale * ringScale
      }),
    )
  })
  assert.ok(minLabelPx >= 9.5, `chart labels render at ${minLabelPx.toFixed(1)}px at ${width}px`)

  // 7. Live search & empty state + reset
  await loc('#radar-search').fill('deepseek')
  assert.ok(await loc('#radar-empty-state').isVisible(), 'deepseek inside speech-audio domain should show empty state')
  await loc('#radar-reset-btn').click()
  assert.equal(await loc('[data-radar-entry]:not([hidden])').count(), 35)

  await loc('#radar-search').fill('transcribe')
  assert.equal(await loc('[data-radar-entry]:not([hidden])').count(), 3)
  await loc('#radar-search-clear').click()
  assert.equal(await loc('[data-radar-entry]:not([hidden])').count(), 35)

  // 8. Metric sorting (Cost & Latency)
  const firstVisibleId = () => loc('[data-radar-entry]:not([hidden])').first().getAttribute('data-id')
  await loc('#radar-sort-select').selectOption('cost')
  assert.equal(await firstVisibleId(), 'typesafe-jev-1-16')
  await loc('#radar-sort-select').selectOption('latency')
  assert.equal(await firstVisibleId(), 'cloudflare-clef-2')
  await loc('#radar-sort-select').selectOption('default')

  // Filtering after sorting detaches cards. A dimmed point must still find its card.
  await loc('#radar-sort-select').selectOption('cost')
  await loc('#radar-domain-select').selectOption('speech-audio')
  assert.equal(await loc('#entry-typesafe-jev-1-16').isVisible(), false)
  await loc('[data-blip-id="typesafe-jev-1-16"]').press('Enter')
  assert.ok(await loc('#entry-typesafe-jev-1-16').isVisible())
  assert.equal(await loc('#radar-sort-select').inputValue(), 'default')
  assert.equal(await loc('#radar-domain-select').inputValue(), 'all')

  // 9. URL query persistence across reload + direct link to Experiment ledger
  await loc('#radar-domain-select').selectOption('reasoning-coding')
  await page.reload()
  assert.equal(await loc('#radar-domain-select').inputValue(), 'reasoning-coding')
  assert.ok(await loc('#entry-deepseek-v4-1-flash').isVisible())
  await loc('#entry-deepseek-v4-1-flash a[href="/experiments/openrouter-value-bench"]').click()
  await page.waitForURL('**/experiments/openrouter-value-bench')

  // 10. Legal routes + adaptive Light/Dark SVG favicon verification
  for (const path of ['/privacy', '/terms']) {
    await page.goto(path)
    assert.ok(await loc('h1').isVisible())
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await page.goto('/api')
  await loc('[data-copy-target="#api-calls"]').click()
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /\/api\/experiments\n/)
  await capture('api', { fullPage: true })
  const apiWidths = await page.evaluate(() => [...document.querySelectorAll('.api-list li')].map((li) => li.getBoundingClientRect().width / li.parentElement.getBoundingClientRect().width))
  assert.ok(apiWidths.every((r) => r > 0.99), 'API rows span the column')
  await page.goto('/favicon.svg')
  const favFills = await page.evaluate(() =>
    [...document.querySelectorAll('polygon')].map((p) => getComputedStyle(p).fill),
  )
  assert.deepEqual(
    favFills,
    colorScheme === 'dark' ? DARK_SLASHES : LIGHT_SLASHES,
    `/favicon.svg (${colorScheme}) adaptive polygon fills mismatch`,
  )
  // Search text in the address bar must never reach the beacon (no Referer, path only).
  const radarBeacon = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/t')
  await page.goto('/radar?q=sample-private')
  await radarBeacon
  assert.ok(!JSON.stringify(beacons).includes('sample-private'), 'beacon leaked Radar search text')
  assert.deepEqual(await page.context().cookies(), [], 'site must set zero cookies')
  await page.close()
  console.log(
    width,
    colorScheme,
    'PASS: index, live themes, verdict pills, title-case Radar, one-row toolbar, chart above fold, zero-shift copy, live filters, legal',
  )
}

try {
  // CHECK_ONLY=390-dark runs one combination, so the combinations can run side by side on separate displays.
  const only = process.env.CHECK_ONLY
  assert.ok(!only || /^(1280|1440|390)-(light|dark)$/.test(only), `Unknown CHECK_ONLY ${only}`)
  for (const width of [1280, 1440, 390])
    for (const scheme of ['light', 'dark']) if (!only || only === `${width}-${scheme}`) await check(width, scheme)
  assert.deepEqual(errors, [])
  // First-party telemetry: every page sends only event, path and a random visit code to /api/t (202 above).
  const seen = new Set(beacons.map((b) => b.event))
  for (const event of ['$pageview', 'experiment_viewed', 'radar_viewed']) assert.ok(seen.has(event), `missing ${event} beacon`)
  for (const b of beacons) {
    assert.deepEqual(Object.keys(b).sort(), ['event', 'path', 'visit'], `beacon carried extra fields: ${JSON.stringify(b)}`)
    assert.match(b.visit, /^[a-f0-9]{32}$/)
  }
  // A thrown error carrying sensitive text must report only its type and location.
  const errPage = await browser.newPage({ baseURL })
  const errBodies = []
  await errPage.exposeFunction('__recordBeacon', (body) => errBodies.push(JSON.parse(body)))
  await errPage.addInitScript(() => {
    const realFetch = window.fetch.bind(window)
    window.fetch = (url, init) => {
      if (url === '/api/t') window.__recordBeacon(init.body)
      return realFetch(url, init)
    }
  })
  // A made-up address reports as /404: typed text never leaves the page.
  const typedAnswered = errPage.waitForResponse((r) => new URL(r.url()).pathname === '/api/t')
  await errPage.goto('/jane-doe-555-0143')
  await typedAnswered
  assert.deepEqual(errBodies.map((b) => b.path), ['/404'])
  await errPage.goto('/radar')
  const errAnswered = errPage.waitForResponse((r) => new URL(r.url()).pathname === '/api/t' && r.request().postData()?.includes('browser_error'))
  await errPage.evaluate(() => setTimeout(() => { throw new TypeError('Invalid phone: +1 (202) 555-0143; password: "example only" jane@example.com') }))
  assert.equal((await errAnswered).status(), 202)
  const errBeacon = errBodies.find((b) => b.event === 'browser_error')
  assert.ok(errBeacon, 'browser_error beacon sent')
  assert.equal(errBeacon.error.type, 'TypeError')
  // The visit code is random hex and can contain 555 by chance, so check its shape and search the rest.
  assert.match(errBeacon.visit, /^[a-f0-9]{32}$/)
  const said = JSON.stringify({ ...errBeacon, visit: undefined })
  for (const leak of ['555', 'example only', 'jane', 'phone', 'password']) assert.ok(!said.includes(leak), `error beacon leaked ${leak}: ${said}`)
  const dryRunRes = await fetch(`${baseURL}/api/t`, {
    method: 'POST',
    headers: { 'User-Agent': 'Mozilla/5.0 MistyStep-Simulacra/1.0', Connection: 'close' },
    body: JSON.stringify(errBeacon),
  })
  assert.equal(dryRunRes.status, 202)
  const errReceipt = await dryRunRes.json()
  assert.equal(errReceipt.suppressed, 'non-production')
  assert.equal(errReceipt.dry_run.posthog.payload.properties.$host, 'research.mistystep.io')
  assert.equal(errReceipt.dry_run.posthog.payload.properties.traffic_source, 'simulacra')
  assert.equal(errReceipt.dry_run.sentry.envelope.event.tags.origin, 'browser')
  assert.equal(errReceipt.dry_run.worker_5xx_probe, '/api/t/preview-5xx')
  const probe5xx = await fetch(`${baseURL}/api/t/preview-5xx`, {
    headers: { 'User-Agent': 'Mozilla/5.0 MistyStep-QA/1.0', Connection: 'close' },
  })
  assert.equal(probe5xx.status, 500)
  const probe5xxBody = await probe5xx.json()
  assert.equal(probe5xxBody.dry_run.sentry.envelope.event.tags.origin, 'worker')
  assert.equal(probe5xxBody.dry_run.sentry.envelope.event.tags.traffic_source, 'qa')
  assert.ok(!JSON.stringify(probe5xxBody).includes('reader@example.invalid'))
  await errPage.close()
  console.log('PASS: telemetry beacons', [...seen].join(', '), `(${beacons.length} sent, all 202, no Referer, no query text, zero cookies)`)
} finally {
  await browser.close()
  srv.closeAllConnections?.()
  srv.close()
}
