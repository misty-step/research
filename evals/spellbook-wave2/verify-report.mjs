#!/usr/bin/env node
/**
 * Verifies evals/spellbook-wave2/report/index.html in headless Chrome across
 * 1440x900 Light, 1440x900 Dark, 390x844 Light, and 390x844 Dark using the
 * calibrated 18-rule UI Unslop DOM linter + broadsheet & overflow checks.
 */
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { buildBrowserAuditExpression } from '../spellbook-compositional/lib/dom-unslop-probe.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, 'report')
const SHOTS = join(HERE, 'results', 'report-shots')
mkdirSync(SHOTS, { recursive: true })

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
}

const server = createServer((req, res) => {
  const p = new URL(req.url, 'http://127.0.0.1').pathname
  const rel = p === '/' ? 'index.html' : p.replace(/^\/+/, '')
  const target = resolve(ROOT, rel)
  if (!target.startsWith(ROOT) || !existsSync(target)) {
    res.writeHead(404).end('not found')
    return
  }
  res.writeHead(200, { 'Content-Type': MIME[extname(target)] || 'application/octet-stream' })
  res.end(readFileSync(target))
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const url = `http://127.0.0.1:${server.address().port}/`

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox'],
})

const matrix = [
  { id: 'desktop-light', width: 1440, height: 900, colorScheme: 'light' },
  { id: 'desktop-dark', width: 1440, height: 900, colorScheme: 'dark' },
  { id: 'mobile-light', width: 390, height: 844, colorScheme: 'light' },
  { id: 'mobile-dark', width: 390, height: 844, colorScheme: 'dark' },
]

const out = []
try {
  for (const m of matrix) {
    const ctx = await browser.newContext({ viewport: { width: m.width, height: m.height }, colorScheme: m.colorScheme })
    const page = await ctx.newPage()
    const consoleErrors = []
    page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()) })
    page.on('pageerror', (err) => consoleErrors.push(err.message))
    await page.goto(url, { waitUntil: 'networkidle' })
    await page.waitForTimeout(350)
    const audit = await page.evaluate(buildBrowserAuditExpression())
    await page.screenshot({ path: join(SHOTS, `${m.id}.png`), fullPage: false })
    if (m.id === 'desktop-light') {
      await page.screenshot({ path: join(SHOTS, 'desktop-light-full.png'), fullPage: true })
    }
    out.push({ id: m.id, metrics: audit.metrics, byRule: audit.byRule, findings: audit.findings, consoleErrors })
    console.log(
      `REPORT ${m.id.padEnd(14)} broadsheet=${audit.metrics.broadsheetScore}/100 ovf=${audit.metrics.overflowPx}px ` +
        `cls=${audit.metrics.cls} err=${audit.metrics.errors} warn=${audit.metrics.warnings} consoleErr=${consoleErrors.length}`,
    )
    if (audit.findings.length) {
      for (const f of audit.findings) console.log(`  [${f.severity}] ${f.rule}: ${f.message}`)
    }
    await ctx.close()
  }
} finally {
  await browser.close()
  server.close()
}

writeFileSync(join(HERE, 'results', 'report-self-lint.json'), JSON.stringify({ verified_at: new Date().toISOString(), matrix: out }, null, 2) + '\n')
