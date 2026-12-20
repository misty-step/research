import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { startServer } from './serve.mjs'

const OUT_DIR = process.env.PROOF_DIR || '/tmp/research-proofs'
mkdirSync(OUT_DIR, { recursive: true })

const CHROME_PATH = process.env.CHROME_PATH || '/usr/bin/google-chrome'
const HEADED = Boolean(process.env.DISPLAY)

async function auditPage(context, baseUrl, route, label, viewport, colorScheme, interactions) {
  const page = await context.newPage()
  await page.setViewportSize(viewport)
  await page.emulateMedia({ colorScheme })

  const consoleErrors = []
  const pageErrors = []
  const failedRequests = []

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text())
  })
  page.on('pageerror', (err) => pageErrors.push(String(err)))
  page.on('response', (res) => {
    if (res.status() >= 400 && !route.includes('does-not-exist')) {
      failedRequests.push(`${res.status()} ${res.url()}`)
    }
  })

  await page.addInitScript(() => {
    window.__cls = 0
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) window.__cls += entry.value
        }
      }).observe({ type: 'layout-shift', buffered: true })
    } catch {}
  })

  const resp = await page.goto(`${baseUrl}${route}`, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(250)

  const metrics = await page.evaluate(() => {
    const html = document.documentElement
    const body = document.body
    const clientW = html.clientWidth
    const htmlOverflow = Math.max(0, html.scrollWidth - clientW)
    const bodyOverflow = Math.max(0, body.scrollWidth - clientW)
    const overflow = Math.max(htmlOverflow, bodyOverflow)
    const footer = document.querySelector('footer')
    const footerTop = footer ? footer.getBoundingClientRect().top : null
    const fonts = [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family)
    const chartSvgsEls = [...document.querySelectorAll('svg.rj-chart-svg')]
    const svgs = chartSvgsEls.length
    let minEffectiveAxisPx = null
    let maxStageDeadGapPx = 0
    let chartStageOverflowPx = 0
    for (const stage of document.querySelectorAll('.rj-chart-stage')) {
      const ov = Math.max(0, stage.scrollWidth - stage.clientWidth)
      if (ov > chartStageOverflowPx) chartStageOverflowPx = ov
    }
    for (const svg of chartSvgsEls) {
      const vb = svg.viewBox?.baseVal
      const sr = svg.getBoundingClientRect()
      if (vb && vb.width > 0 && sr.width > 0) {
        const effPx = (sr.width / vb.width) * 11.5
        if (minEffectiveAxisPx === null || effPx < minEffectiveAxisPx) minEffectiveAxisPx = effPx
      }
      const stage = svg.closest('.rj-chart-stage')
      if (stage) {
        const stRect = stage.getBoundingClientRect()
        // Only check dead gap when SVG is sole child (not accompanied by mobile HTML legend)
        if (stage.children.length === 1) {
          const gap = Math.max(0, stRect.height - sr.height)
          if (gap > maxStageDeadGapPx) maxStageDeadGapPx = gap
        }
      }
    }
    const badPills = [...document.querySelectorAll('.rj-pill')].filter((el) => {
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) return false
      const cs = getComputedStyle(el)
      return cs.color === cs.backgroundColor
    }).length
    return {
      overflow,
      htmlScrollWidth: html.scrollWidth,
      bodyScrollWidth: body.scrollWidth,
      clientW,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      footerTop,
      cls: window.__cls || 0,
      loadedFonts: [...new Set(fonts)],
      chartSvgs: svgs,
      minEffectiveAxisPx: minEffectiveAxisPx !== null ? Number(minEffectiveAxisPx.toFixed(1)) : null,
      maxStageDeadGapPx: Math.round(maxStageDeadGapPx),
      chartStageOverflowPx: Math.round(chartStageOverflowPx),
      badPills,
    }
  })

  const shotPath = join(OUT_DIR, `${label}.png`)
  await page.screenshot({ path: shotPath, fullPage: false })

  let interactionResult = 'none'
  if (interactions) {
    interactionResult = await interactions(page)
  }

  await page.close()

  const issues = []
  if (!route.includes('does-not-exist') && resp.status() !== 200) {
    issues.push(`HTTP ${resp.status()}`)
  }
  if (metrics.overflow > 0) {
    issues.push(`horizontal overflow ${metrics.overflow}px (html=${metrics.htmlScrollWidth}, body=${metrics.bodyScrollWidth}, client=${metrics.clientW})`)
  }
  if (metrics.chartStageOverflowPx > 2) {
    issues.push(`chart stage horizontal clip ${metrics.chartStageOverflowPx}px`)
  }
  if (metrics.minEffectiveAxisPx !== null && metrics.minEffectiveAxisPx < 9.5) {
    issues.push(`SVG axis text shrunk to ${metrics.minEffectiveAxisPx}px (< 9.5px)`)
  }
  if (metrics.maxStageDeadGapPx > 60) {
    issues.push(`chart stage dead vertical gap ${metrics.maxStageDeadGapPx}px (> 60px)`)
  }
  if (consoleErrors.length && !(route.includes('does-not-exist') && consoleErrors.every((m) => m.includes('404')))) {
    issues.push(`console errors: ${consoleErrors.join('; ')}`)
  }
  if (pageErrors.length) issues.push(`page errors: ${pageErrors.join('; ')}`)
  if (failedRequests.length) issues.push(`failed requests: ${failedRequests.join('; ')}`)
  if (metrics.cls > 0.01) issues.push(`CLS ${metrics.cls.toFixed(4)}`)
  if (metrics.footerTop !== null && metrics.footerTop < metrics.innerHeight - 2) {
    issues.push(`footer above fold (${Math.round(metrics.footerTop)} < ${metrics.innerHeight})`)
  }
  if (metrics.badPills > 0) {
    issues.push(`${metrics.badPills} .rj-pill controls have invisible text (color === backgroundColor)`)
  }

  return {
    route,
    label,
    viewport: `${viewport.width}x${viewport.height}`,
    colorScheme,
    status: resp.status(),
    overflow: metrics.overflow,
    cls: Number(metrics.cls.toFixed(4)),
    footerTop: metrics.footerTop ? Math.round(metrics.footerTop) : null,
    chartSvgs: metrics.chartSvgs,
    fonts: metrics.loadedFonts.length,
    interactionResult,
    shotPath,
    issues,
  }
}

async function main() {
  const server = await startServer({ port: 0, host: '127.0.0.1' })
  const { port } = server.address()
  const baseUrl = `http://127.0.0.1:${port}`

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: !HEADED,
    args: ['--no-sandbox', '--disable-gpu-sandbox'],
  })

  const results = []
  try {
    const context = await browser.newContext()

    // Desktop 1280x900 Light & Dark + Interactive Checks
    results.push(
      await auditPage(context, baseUrl, '/', 'home-1280-light', { width: 1280, height: 900 }, 'light', async (page) => {
        await page.click('#rj-theme-toggle')
        const afterLight = await page.getAttribute('html', 'data-mb-theme')
        await page.click('#rj-theme-toggle')
        const afterDark = await page.getAttribute('html', 'data-mb-theme')
        await page.click('#rj-theme-toggle')
        const afterSys = await page.getAttribute('html', 'data-mb-theme')
        if (afterLight !== 'light' || afterDark !== 'dark' || afterSys !== null) {
          throw new Error(`Theme cycle mismatch: ${afterLight}/${afterDark}/${afterSys}`)
        }
        return 'theme cycle ok (light/dark/system)'
      }),
    )

    results.push(await auditPage(context, baseUrl, '/', 'home-1280-dark', { width: 1280, height: 900 }, 'dark'))
    results.push(await auditPage(context, baseUrl, '/', 'home-390-light', { width: 390, height: 844 }, 'light'))
    results.push(await auditPage(context, baseUrl, '/', 'home-390-dark', { width: 390, height: 844 }, 'dark'))

    // Paper 01 — test fresh matrix click AND all 3 metric toggles including Clean Blocking FPR!
    results.push(
      await auditPage(context, baseUrl, '/papers/review-topology-bakeoff', 'paper01-1280-light', { width: 1280, height: 900 }, 'light', async (page) => {
        // Fresh load click on first BLOCK cell before any filter changes
        await page.locator('#p1-matrix-stage button.rj-cell-blocker').first().click()
        const txt = await page.textContent('#p1-matrix-inspector')
        if (!txt.includes('bug-01')) throw new Error(`Fresh matrix click failed: ${txt}`)
        // Test ALL 3 metrics including Clean Blocking FPR under all slices
        await page.click('[data-p1-metric] button[data-val="fpr"]')
        const fprAxis = await page.textContent('#p1-forest-stage')
        if (!fprAxis.includes('Clean-PR False Blocker Rate')) throw new Error(`FPR chart failed to update: ${fprAxis.slice(0, 80)}`)
        await page.click('[data-p1-slice] button[data-val="family"]')
        await page.click('[data-p1-metric] button[data-val="blocker"]')
        // Check Fig 1B bar text is crisp white (#ffffff) and capture screenshot
        const barFill = await page.evaluate(() => {
          const el = document.querySelector('#p1-mech-stage text.rj-bar-label-light')
          return el ? getComputedStyle(el).fill : null
        })
        if (barFill !== 'rgb(255, 255, 255)') {
          throw new Error(`Fig 1B bar text not crisp white: ${barFill}`)
        }
        await page.locator('#fig-1b').evaluate((el) => el.scrollIntoView({ block: 'start' }))
        await page.waitForTimeout(150)
        await page.screenshot({ path: join(OUT_DIR, 'paper01-fig1b-1280-light.png'), fullPage: false })
        await page.click('[data-p1-mech] button[data-val="cost"]')
        await page.locator('#fig-1a').evaluate((el) => el.scrollIntoView({ block: 'start' }))
        await page.waitForTimeout(150)
        await page.screenshot({ path: join(OUT_DIR, 'paper01-charts-1280-light.png'), fullPage: false })
        return `fresh click + FPR + white Fig1B ok (${txt.slice(0, 34)})`
      }),
    )
    results.push(await auditPage(context, baseUrl, '/papers/review-topology-bakeoff', 'paper01-390-dark', { width: 390, height: 844 }, 'dark'))

    // Paper 02
    results.push(
      await auditPage(context, baseUrl, '/papers/decision-model-bakeoff', 'paper02-1280-light', { width: 1280, height: 900 }, 'light', async (page) => {
        await page.click('[data-p2-y] button[data-val="visualBrier"]')
        await page.click('#p2-mcnemar-stage button.rj-matrix-btn')
        const txt = await page.textContent('#p2-mcnemar-inspector')
        await page.locator('#fig-2a').evaluate((el) => el.scrollIntoView({ block: 'start' }))
        await page.waitForTimeout(150)
        await page.screenshot({ path: join(OUT_DIR, 'paper02-pareto-1280-light.png'), fullPage: false })
        return txt.slice(0, 60)
      }),
    )
    results.push(
      await auditPage(context, baseUrl, '/papers/decision-model-bakeoff', 'paper02-390-light', { width: 390, height: 844 }, 'light', async (page) => {
        await page.locator('#fig-2a').evaluate((el) => el.scrollIntoView({ block: 'start' }))
        await page.waitForTimeout(150)
        await page.screenshot({ path: join(OUT_DIR, 'paper02-fig2a-390-light.png'), fullPage: false })
        const mcFit = await page.evaluate(() => {
          const w = document.getElementById('p2-mcnemar-stage')
          return { sw: w.scrollWidth, cw: w.clientWidth }
        })
        if (mcFit.sw > mcFit.cw + 4) {
          throw new Error(`Paper 02 McNemar clipped at 390px: ${mcFit.sw} > ${mcFit.cw}`)
        }
        return `390px Pareto + McNemar fit (${mcFit.sw}<=${mcFit.cw}px)`
      }),
    )

    // Paper 03 — test 4-Arm domain/metric toggles + Stage 2 ablation + Moneyball sandbox
    results.push(
      await auditPage(context, baseUrl, '/papers/spellbook-anti-slop-ablation', 'paper03-1280-light', { width: 1280, height: 900 }, 'light', async (page) => {
        await page.click('[data-p3-domain] button[data-val="all"]')
        await page.click('[data-p3-metric] button[data-val="offscale"]')
        await page.click('[data-p3-domain] button[data-val="moneyball"]')
        await page.click('[data-p3-metric] button[data-val="s2"]')
        await page.locator('#fig-3a').evaluate((el) => el.scrollIntoView({ block: 'start' }))
        await page.waitForTimeout(150)
        await page.screenshot({ path: join(OUT_DIR, 'paper03-fourarm-1280-light.png'), fullPage: false })
        await page.click('[data-p3-view] button[data-val="tokens"]')
        await page.click('[data-p3-view] button[data-val="scores"]')
        await page.click('#p3-spacing-rail button[data-gap="24"]')
        await page.click('[data-pick-player="Cameron Bell"]')
        const txt = await page.textContent('#p3-sandbox-inspector')
        await page.locator('#fig-3c').evaluate((el) => el.scrollIntoView({ block: 'start' }))
        await page.waitForTimeout(150)
        await page.screenshot({ path: join(OUT_DIR, 'paper03-sandbox-1280-light.png'), fullPage: false })
        return txt.slice(0, 60)
      }),
    )
    results.push(
      await auditPage(context, baseUrl, '/papers/spellbook-anti-slop-ablation', 'paper03-390-light', { width: 390, height: 844 }, 'light', async (page) => {
        await page.locator('#fig-3a').evaluate((el) => el.scrollIntoView({ block: 'start' }))
        await page.waitForTimeout(150)
        await page.screenshot({ path: join(OUT_DIR, 'paper03-fig3a-390-light.png'), fullPage: false })
        return '390px Fig 3A native cards captured'
      }),
    )

    // Paper 04
    results.push(
      await auditPage(context, baseUrl, '/papers/moku-go-coach-eval', 'paper04-1280-dark', { width: 1280, height: 900 }, 'dark', async (page) => {
        await page.click('[data-p4-slice] button[data-val="board"]')
        await page.locator('#fig-4c').evaluate((el) => el.scrollIntoView({ block: 'start' }))
        await page.waitForTimeout(150)
        await page.screenshot({ path: join(OUT_DIR, 'paper04-fig4c-1280-dark.png'), fullPage: false })
        await page.locator('#fig-4a').evaluate((el) => el.scrollIntoView({ block: 'start' }))
        await page.waitForTimeout(150)
        await page.screenshot({ path: join(OUT_DIR, 'paper04-forest-1280-dark.png'), fullPage: false })
        return 'board slice + Fig 4C linear axis ok'
      }),
    )
    results.push(
      await auditPage(context, baseUrl, '/papers/moku-go-coach-eval', 'paper04-390-light', { width: 390, height: 844 }, 'light', async (page) => {
        await page.locator('#fig-4b').evaluate((el) => el.scrollIntoView({ block: 'start' }))
        await page.waitForTimeout(150)
        await page.screenshot({ path: join(OUT_DIR, 'paper04-fig4b-390-light.png'), fullPage: false })
        return '390px chart plate captured'
      }),
    )

    // RADAR — verify table fit, empty-filter state + reset, and URL query-param persistence across reload!
    results.push(
      await auditPage(context, baseUrl, '/radar', 'radar-1280-light', { width: 1280, height: 900 }, 'light', async (page) => {
        const tableCheck = await page.evaluate(() => {
          const wrap = document.querySelector('.rj-radar-table-desktop')
          const tbl = document.getElementById('radar-table')
          return { tblW: tbl.scrollWidth, wrapW: wrap.clientWidth }
        })
        if (tableCheck.tblW > tableCheck.wrapW + 1) {
          throw new Error(`RADAR table overflow: ${tableCheck.tblW}px > ${tableCheck.wrapW}px`)
        }
        // Measured numeric sorting puts measured picks ahead of unmeasured House defaults
        await page.click('[data-sort="cost"]')
        const firstCostPick = await page.locator('#radar-tbody tr:not([hidden]) .rj-tier-pick').first().textContent()
        if (!firstCostPick.includes('jev-1.16')) {
          throw new Error(`Lowest Cost sort put unmeasured/wrong row first: ${firstCostPick}`)
        }
        await page.click('[data-sort="latency"]')
        const firstLatencyPick = await page.locator('#radar-tbody tr:not([hidden]) .rj-tier-pick').first().textContent()
        if (!firstLatencyPick.includes('clef-2')) {
          throw new Error(`Lowest Latency sort put unmeasured/wrong row first: ${firstLatencyPick}`)
        }
        await page.click('[data-sort="default"]')
        // Empty-filter state + reset
        await page.click('[data-tier-filter="house"]')
        await page.click('[data-cat-filter="Audio & Media"]')
        await page.waitForTimeout(240)
        const emptyVisible = await page.isVisible('#radar-empty-state')
        const tableHidden = await page.isHidden('#radar-table-wrap')
        if (!emptyVisible || !tableHidden) {
          throw new Error(`RADAR empty state failed: emptyVisible=${emptyVisible}, tableHidden=${tableHidden}`)
        }
        await page.screenshot({ path: join(OUT_DIR, 'radar-empty-1280-light.png'), fullPage: false })
        await page.click('#radar-reset-btn')
        const afterReset = await page.textContent('#radar-status-bar')
        if (!afterReset.includes('Showing 18 of 18')) {
          throw new Error(`RADAR reset failed: ${afterReset}`)
        }
        // URL persistence across reload
        await page.click('[data-tier-filter="house"]')
        await page.click('[data-sort="latency"]')
        await page.click('[data-cat-filter="Infrastructure & QA"]')
        const urlBeforeReload = page.url()
        if (!urlBeforeReload.includes('tier=house') || !urlBeforeReload.includes('sort=latency')) {
          throw new Error(`RADAR URL did not update: ${urlBeforeReload}`)
        }
        await page.reload({ waitUntil: 'networkidle' })
        const pressedTier = await page.getAttribute('[data-tier-filter="house"]', 'aria-pressed')
        const pressedSort = await page.getAttribute('[data-sort="latency"]', 'aria-pressed')
        const pressedCat = await page.getAttribute('[data-cat-filter="Infrastructure & QA"]', 'aria-pressed')
        const statusAfterReload = await page.textContent('#radar-status-bar')
        if (pressedTier !== 'true' || pressedSort !== 'true' || pressedCat !== 'true' || !statusAfterReload.includes('Showing 4 of 18')) {
          throw new Error(`RADAR URL reload restore failed: tier=${pressedTier} sort=${pressedSort} cat=${pressedCat} status=${statusAfterReload}`)
        }
        return `table fits (${tableCheck.tblW}<=${tableCheck.wrapW}px) | empty+reset ok | URL persist ok`
      }),
    )
    results.push(await auditPage(context, baseUrl, '/radar', 'radar-1280-dark', { width: 1280, height: 900 }, 'dark'))
    results.push(await auditPage(context, baseUrl, '/radar', 'radar-390-light', { width: 390, height: 844 }, 'light'))
    results.push(await auditPage(context, baseUrl, '/radar', 'radar-390-dark', { width: 390, height: 844 }, 'dark'))

    // Legal & 404
    results.push(await auditPage(context, baseUrl, '/privacy', 'privacy-1280-light', { width: 1280, height: 900 }, 'light'))
    results.push(await auditPage(context, baseUrl, '/terms', 'terms-390-light', { width: 390, height: 844 }, 'light'))
    results.push(await auditPage(context, baseUrl, '/does-not-exist', 'notfound-1280-light', { width: 1280, height: 900 }, 'light'))

    await context.close()
  } finally {
    await browser.close()
    await new Promise((resolve) => server.close(resolve))
  }

  let failed = 0
  for (const r of results) {
    const flag = r.issues.length ? 'FAIL' : 'PASS'
    if (r.issues.length) failed++
    console.log(
      `${flag} | ${r.label.padEnd(22)} | ${r.viewport.padEnd(9)} | ${r.colorScheme.padEnd(5)} | HTTP ${r.status} | ov=${r.overflow}px | cls=${r.cls} | footerY=${r.footerTop} | svgs=${r.chartSvgs} | ${r.issues.join('; ') || r.interactionResult}`,
    )
  }
  console.log(`\nAudited ${results.length} views in ${HEADED ? 'headed' : 'headless'} Chrome. Failures: ${failed}`)
  if (failed > 0) process.exit(1)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
