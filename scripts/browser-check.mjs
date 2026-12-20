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
    if (r.status() >= 400) errors.push(r.url())
  })
  const loc = (selector) => page.locator(selector)
  async function capture(label) {
    await page.evaluate(() => document.fonts.ready)
    await page.mouse.move(2, 2)
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      label + ' overflow',
    )
    await page.screenshot({ path: out + '/' + [label, width, colorScheme].join('-') + '.png' })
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
  await loc('header [href="/radar"]').click()
  await capture('radar')
  const pick = () => loc('.rj-tier-pick:visible').first().textContent()
  assert.equal(await pick(), 'google/gemini-transcribe-1')
  await loc('.filters summary').click()
  for (const [sort, name] of [
    ['cost', 'typesafe/jev-1.16'],
    ['latency', 'cloudflare/clef-2'],
  ]) {
    await loc('[data-sort=' + sort + ']').click()
    assert.equal(await pick(), name)
  }
  await loc('[data-tier-filter=house]').click()
  await loc('[data-cat-filter="Audio & Media"]').click()
  assert.ok(await loc('#radar-empty-state').isVisible())
  await loc('#radar-reset-btn').click()
  assert.equal(await pick(), 'google/gemini-transcribe-1')
  await loc('[data-cat-filter="Reasoning & Coaching"]').click()
  await page.reload()
  assert.equal(await pick(), 'deepseek/deepseek-v4.1-flash-1214')
  await loc('a[href="/experiments/openrouter-value-bench"]:visible').first().click()
  await page.waitForURL('**/experiments/openrouter-value-bench')
  for (const path of ['/privacy', '/terms']) {
    await page.goto(path)
    assert.ok(await loc('h1').isVisible())
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await page.close()
  console.log(
    width,
    colorScheme,
    'PASS: index, live themes, four charts, keyboard, copy, downloads, RADAR and legal',
  )
}
try {
  for (const width of [1280, 390]) for (const scheme of ['light', 'dark']) await check(width, scheme)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  srv.close()
}
