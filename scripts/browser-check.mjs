import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { startServer } from './serve.mjs'
import { experiments } from '../src/data/experiments.mjs'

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

async function check(width, colorScheme) {
  const page = await browser.newPage({
    baseURL,
    viewport: { width, height: width === 390 ? 844 : 920 },
    colorScheme,
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  page.setDefaultTimeout(5000)
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`)
  })
  const loc = (selector) => page.locator(selector)

  async function capture(label, opts = {}) {
    await page.evaluate(() => document.fonts.ready)
    await page.mouse.move(2, 2)
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `${label} (${width} ${colorScheme}) horizontal overflow`,
    )
    await page.screenshot({ path: out + '/' + [label, width, colorScheme].join('-') + '.png', ...opts })
  }

  await page.goto('/')
  await capture('index')
  assert.equal(await loc('.card figure').count(), 4)
  const bg = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)
  const start = await bg()
  const other = colorScheme === 'light' ? 'dark' : 'light'
  await page.emulateMedia({ colorScheme: other })
  assert.notEqual(await bg(), start)
  for (const mode of ['light', 'dark', 'system']) {
    await loc('#rj-theme-toggle').press('Enter')
    assert.equal(await loc('#rj-theme-toggle').getAttribute('data-theme-mode'), mode)
    if (mode === 'light') await page.reload()
  }
  await page.emulateMedia({ colorScheme })
  assert.equal(await bg(), start)

  for (const e of experiments) {
    const path = '/experiments/' + e.slug
    await loc('.card[href="' + path + '"]').click()
    await page.waitForURL('**' + path)
    await capture(e.slug)
    assert.ok(
      await loc('figure:visible .plot').evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight),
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
      assert.equal(await loc('figure:visible').getAttribute('id'), await button.getAttribute('aria-controls'))
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    }
    for (const summary of await loc('summary').all()) await summary.press('Enter')
    assert.equal(await loc('details[open]').count(), 2)
    await loc('[data-copy]').click()
    assert.deepEqual(JSON.parse(await page.evaluate(() => navigator.clipboard.readText())), e)
    const download = page.waitForEvent('download')
    await loc('[download]').click()
    assert.deepEqual(JSON.parse(readFileSync(await (await download).path())), e)
    await loc('.return').click()
  }

  // RADAR visual-first redesign verification
  await loc('header [href="/radar"]').click()
  await page.waitForURL('**/radar')
  await capture('radar')

  // 1. Live filters & visual overview immediately visible (zero collapsed <details> hiding filters)
  assert.ok(await loc('#radar-search').isVisible(), 'search input must be immediately visible')
  assert.ok(await loc('#radar-ring-group').isVisible(), 'ring filters must be immediately visible')
  assert.ok(await loc('#radar-domain-group').isVisible(), 'domain filters must be immediately visible')
  assert.ok(await loc('.rj-radar-svg').isVisible(), 'visual radar SVG must be visible')
  assert.equal(await loc('table').count(), 0, 'cramped table must be removed')

  // 2. Scroll cleanly to swimlane header & capture cards view
  await page.evaluate(() => {
    const el = document.querySelector('[data-swimlane="reasoning-coding"]')
    if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 12)
  })
  await capture('radar-cards')

  // 3. Zero mid-token wrapping on EVERY canonical model pill (single-line nowrap check)
  const pillAudit = await page.evaluate(() => {
    const pills = [...document.querySelectorAll('.rj-model-pill')]
    const bad = []
    for (const pill of pills) {
      const idEl = pill.querySelector('.rj-model-id')
      const range = document.createRange()
      range.selectNodeContents(idEl)
      const rects = range.getClientRects()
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
  const liveTranscribePill = loc('[data-copy-id="google/gemini-transcribe-live-1"]')
  await liveTranscribePill.click()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'google/gemini-transcribe-live-1')
  assert.equal(await liveTranscribePill.locator('.rj-copy-label').textContent(), 'Copied')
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
  assert.ok(await loc('#entry-deepseek-v4-1-flash').isVisible())
  assert.equal(await loc('#entry-gemini-decision-1-retired').isVisible(), false)
  // Click again to clear ring filter
  await loc('#radar-ring-group [data-ring-filter="all"]').click()

  await loc('.rj-svg-domain-label[data-svg-domain="speech-audio"]').click()
  assert.equal(await loc('#radar-domain-group [data-domain-filter="speech-audio"]').getAttribute('aria-pressed'), 'true')
  assert.ok(await loc('#entry-gemini-transcribe-1').isVisible())
  assert.ok(await loc('#entry-gemini-transcribe-live-1').isVisible())
  assert.equal(await loc('#entry-liquid-d1-3-ultra').isVisible(), false)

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
  await loc('#radar-sort-group [data-sort="cost"]').click()
  assert.equal(await firstVisibleId(), 'typesafe-jev-1-16')
  await loc('#radar-sort-group [data-sort="latency"]').click()
  assert.equal(await firstVisibleId(), 'cloudflare-clef-2')
  await loc('#radar-sort-group [data-sort="default"]').click()

  // 9. URL query persistence across reload + direct link to Experiment ledger
  await loc('#radar-domain-group [data-domain-filter="reasoning-coding"]').click()
  await page.reload()
  assert.equal(await loc('#radar-domain-group [data-domain-filter="reasoning-coding"]').getAttribute('aria-pressed'), 'true')
  assert.ok(await loc('#entry-deepseek-v4-1-flash').isVisible())
  await loc('#entry-deepseek-v4-1-flash a[href="/experiments/openrouter-value-bench"]').click()
  await page.waitForURL('**/experiments/openrouter-value-bench')

  // 10. Legal routes
  for (const path of ['/privacy', '/terms']) {
    await page.goto(path)
    assert.ok(await loc('h1').isVisible())
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await page.close()
  console.log(
    width,
    colorScheme,
    'PASS: index, live themes, bordered verdict pills, visual RADAR, nowrap copy pills, live filters, and legal',
  )
}

try {
  for (const width of [1280, 390]) for (const scheme of ['light', 'dark']) await check(width, scheme)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  srv.close()
}
