#!/usr/bin/env node
/**
 * Fix 0 Verification: Re-scores all 15 saved Wave 1 builds using:
 * 1) The upgraded v2 Generic-SaaS-penalized hillclimbing composite
 * 2) The calibrated 18-rule Chrome DOM UI Unslop linter (dom-unslop-probe.mjs)
 * Proves that fixing the Wave 1 grader gap cleanly flips Ban-Only (#1 naive 83.68 -> #3 63.68)
 * below Marmalade (#1 at 80.23).
 */
import { createServer } from 'node:http'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { buildBrowserAuditExpression } from '../spellbook-compositional/lib/dom-unslop-probe.mjs'
import { computeUnslopDefectScore, mean, selectHillclimbWinner } from '../spellbook-compositional/lib/stats.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const W1_DIR = resolve(HERE, '../spellbook-compositional')
const w1 = JSON.parse(readFileSync(join(W1_DIR, 'runs', 'results.json'), 'utf8'))
const d2 = JSON.parse(readFileSync(join(W1_DIR, 'runs', 'decision2-vision.json'), 'utf8'))
const d2ById = Object.fromEntries(d2.records.map((r) => [r.id, r]))

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' }

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox'],
})

const unslopByTrial = {}
try {
  for (const trial of w1.trials) {
    const absFile = resolve(W1_DIR, 'runs', 'artifacts', `${trial.id}.html`)
    const rootDir = dirname(absFile)
    const baseName = `${trial.id}.html`
    const server = createServer((req, res) => {
      const urlPath = new URL(req.url, 'http://127.0.0.1').pathname
      const rel = urlPath === '/' ? baseName : urlPath.replace(/^\/+/, '')
      const target = resolve(rootDir, rel)
      if (!target.startsWith(rootDir) || !existsSync(target)) {
        res.writeHead(404).end('not found')
        return
      }
      res.writeHead(200, { 'Content-Type': MIME[extname(target)] || 'application/octet-stream' })
      res.end(readFileSync(target))
    })
    await new Promise((r) => server.listen(0, '127.0.0.1', r))
    const port = server.address().port
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await ctx.newPage()
    try {
      await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle', timeout: 15000 }).catch(() => {})
      await page.waitForTimeout(250)
      const audit = await page.evaluate(buildBrowserAuditExpression())
      // Separate non-broadsheet unslop findings so broadsheet isn't double-counted in unslop defect score
      const nonBroadsheetFindings = audit.findings.filter((f) => f.rule !== 'slop/newspaper-broadsheet')
      const nbErrors = nonBroadsheetFindings.filter((f) => f.severity === 'error').length
      const nbWarnings = nonBroadsheetFindings.filter((f) => f.severity === 'warn').length
      unslopByTrial[trial.id] = {
        total_errors: audit.metrics.errors,
        total_warnings: audit.metrics.warnings,
        non_broadsheet_errors: nbErrors,
        non_broadsheet_warnings: nbWarnings,
        unslop_defect_score: computeUnslopDefectScore({ errors: nbErrors, warnings: nbWarnings }),
        rules_triggered: Object.keys(audit.byRule).filter((r) => r !== 'slop/newspaper-broadsheet'),
        by_rule: audit.byRule,
      }
    } finally {
      await ctx.close()
      server.close()
    }
  }
} finally {
  await browser.close()
}

const enrichedArms = w1.arms.map((arm) => {
  const rows = w1.trials.filter((t) => t.arm === arm.id)
  const genericSaasCount = rows.filter((t) => t.blind_critic?.visual_family === 'Generic SaaS').length
  const genericSaasRatePct = Number(((genericSaasCount / rows.length) * 100).toFixed(2))
  const d2Identity = rows.map((t) => d2ById[t.id]?.probs?.distinct_identity).filter((v) => typeof v === 'number')
  const unslopScores = rows.map((t) => unslopByTrial[t.id].unslop_defect_score)
  const nbErrMean = mean(rows.map((t) => unslopByTrial[t.id].non_broadsheet_errors))
  const nbWarnMean = mean(rows.map((t) => unslopByTrial[t.id].non_broadsheet_warnings))
  return {
    ...arm,
    generic_saas_count: genericSaasCount,
    generic_saas_rate_pct: genericSaasRatePct,
    decision2_identity_mean: Number((mean(d2Identity) * 100).toFixed(1)),
    unslop_nb_errors_mean: Number(nbErrMean.toFixed(2)),
    unslop_nb_warnings_mean: Number(nbWarnMean.toFixed(2)),
    unslop_defect_score: Number(mean(unslopScores).toFixed(2)),
  }
})

const v1Naive = selectHillclimbWinner(enrichedArms, { genericSaasPenaltyWeight: 0, unslopPenaltyWeight: 0 })
const v2GenericSaasOnly = selectHillclimbWinner(enrichedArms, { genericSaasPenaltyWeight: 0.30, unslopPenaltyWeight: 0 })
const v2Full = selectHillclimbWinner(enrichedArms, { genericSaasPenaltyWeight: 0.30, unslopPenaltyWeight: 0.25 })

const out = {
  schema: 'misty-step.wave1-generic-saas-rescore/v1',
  generated_at: new Date().toISOString(),
  source_commit: '34c8246',
  weights: { genericSaasPenaltyWeight: 0.30, unslopPenaltyWeight: 0.25 },
  v1_naive_winner: v1Naive.winner,
  v2_generic_saas_only_winner: v2GenericSaasOnly.winner,
  v2_full_winner: v2Full.winner,
  v1_naive: v1Naive,
  v2_generic_saas_only: v2GenericSaasOnly,
  v2_full: v2Full,
  arms: enrichedArms,
  trial_unslop_audits: unslopByTrial,
}

writeFileSync(join(HERE, 'results', 'wave1-generic-saas-fix.json'), JSON.stringify(out, null, 2) + '\n')
console.log('=== WAVE 1 RE-SCORE (Fix 0: Generic SaaS + Unslop Penalty) ===')
console.log('V1 Naive Winner (BROKEN):     ', v1Naive.winner, '->', v1Naive.rankings.map((r) => `${r.id}:${r.composite}`).join(' | '))
console.log('V2 Generic SaaS Penalty Only: ', v2GenericSaasOnly.winner, '->', v2GenericSaasOnly.rankings.map((r) => `${r.id}:${r.composite}`).join(' | '))
console.log('V2 Full (+ Unslop DOM Audit): ', v2Full.winner, '->', v2Full.rankings.map((r) => `${r.id}:${r.composite}`).join(' | '))
for (const a of enrichedArms) {
  console.log(`  ${a.id.padEnd(18)} GenericSaaS=${a.generic_saas_count}/${a.n_trials} (${a.generic_saas_rate_pct}%) p_id=${a.decision2_identity_mean}% unslop_score=${a.unslop_defect_score} (err=${a.unslop_nb_errors_mean}, warn=${a.unslop_nb_warnings_mean})`)
}
