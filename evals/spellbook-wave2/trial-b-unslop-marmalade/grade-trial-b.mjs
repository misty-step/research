#!/usr/bin/env node
/**
 * Trial B Grader:
 * - Renders all 16 Trial B builds in headless Chrome at 1440x900 and 390x844
 * - Runs Wave 1 broadsheet + visual diversity + overflow grader
 * - Runs the calibrated 18-rule @jaimintf/@gkurttech/Serval/UX-writing DOM Unslop linter
 * - Merges cross-family blind critic (Claude Sonnet 5.5) + calibrated google/gemini-decision-2 vision
 * - Computes v2 Generic-SaaS + UI-Unslop-penalized hillclimbing composite & compositional synergy (B3 vs B1 & B2)
 */
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { gradeHtmlFiles } from '../../spellbook-compositional/lib/grade-newspaper.mjs'
import { buildBrowserAuditExpression } from '../../spellbook-compositional/lib/dom-unslop-probe.mjs'
import {
  compositionalInteraction,
  computeUnslopDefectScore,
  mean,
  selectHillclimbWinner,
  stddev,
  visualDiversityIndex,
  wilsonCi,
} from '../../spellbook-compositional/lib/stats.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const suite = JSON.parse(readFileSync(join(HERE, 'suite.json'), 'utf8'))
const plan = JSON.parse(readFileSync(join(HERE, 'runs', 'trials-plan.json'), 'utf8'))
const artifactsDir = join(HERE, 'runs', 'artifacts')
const screenshotDir = join(HERE, 'runs', 'screenshots')
mkdirSync(screenshotDir, { recursive: true })

const blindCriticPath = join(HERE, 'runs', 'blind-critic.json')
const blindScores = existsSync(blindCriticPath) ? JSON.parse(readFileSync(blindCriticPath, 'utf8')) : { ratings: {} }

const decision2Path = join(HERE, 'runs', 'decision2-vision.json')
const decision2 = existsSync(decision2Path) ? JSON.parse(readFileSync(decision2Path, 'utf8')) : { records: [] }
const d2ById = Object.fromEntries((decision2.records || []).filter((r) => r.kind === 'trial').map((r) => [r.id, r]))

const blindById = Object.fromEntries(plan.blind_order.map((b) => [b.id, b.blind_code]))
const items = plan.blind_order.map((b) => ({
  id: b.id,
  arm: b.arm_id,
  task: b.task_id,
  blind_code: b.blind_code,
  htmlPath: join(artifactsDir, `${b.id}.html`),
}))

const MERGE_ONLY = process.argv.includes('--merge-only')
let baseGrades = null
let unslopById = {}
if (MERGE_ONLY && existsSync(join(HERE, 'runs', 'results.json'))) {
  const prev = JSON.parse(readFileSync(join(HERE, 'runs', 'results.json'), 'utf8'))
  baseGrades = prev.trials
  for (const t of prev.trials) unslopById[t.id] = t.unslop
} else {
// Pass 1: Broadsheet + visual vector + screenshots (1440px & 390px)
baseGrades = await gradeHtmlFiles(items, { screenshotDir })

// Pass 2: Calibrated 18-rule @jaimintf/@gkurttech live-DOM Unslop probe at 1440px & 390px
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' }
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox'],
})

// unslopById initialized above
try {
  for (const item of items) {
    const absFile = resolve(item.htmlPath)
    const rootDir = dirname(absFile)
    const baseName = `${item.id}.html`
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
    const url = `http://127.0.0.1:${port}/`
    const viewports = [
      { key: 'desktop', width: 1440, height: 900 },
      { key: 'mobile', width: 390, height: 844 },
    ]
    const perVp = {}
    for (const vp of viewports) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } })
      const page = await ctx.newPage()
      try {
        await page.goto(url, { waitUntil: 'networkidle', timeout: 15000 }).catch(() => {})
        await page.waitForTimeout(300)
        perVp[vp.key] = await page.evaluate(buildBrowserAuditExpression())
      } finally {
        await ctx.close()
      }
    }
    server.close()

    // Merge unique findings across desktop + mobile, separating broadsheet so it isn't double-counted
    const allFindings = [...perVp.desktop.findings, ...perVp.mobile.findings]
    const nbDesktop = perVp.desktop.findings.filter((f) => f.rule !== 'slop/newspaper-broadsheet')
    const nbMobile = perVp.mobile.findings.filter((f) => f.rule !== 'slop/newspaper-broadsheet')
    const uniqueNbRules = new Set([...nbDesktop, ...nbMobile].map((f) => f.rule))
    const uniqueNbErrRules = new Set([...nbDesktop, ...nbMobile].filter((f) => f.severity === 'error').map((f) => f.rule))
    const uniqueNbWarnRules = new Set([...nbDesktop, ...nbMobile].filter((f) => f.severity === 'warn').map((f) => f.rule))
    const desktopNbErr = nbDesktop.filter((f) => f.severity === 'error').length
    const desktopNbWarn = nbDesktop.filter((f) => f.severity === 'warn').length
    const mobileNbErr = nbMobile.filter((f) => f.severity === 'error').length
    const mobileNbWarn = nbMobile.filter((f) => f.severity === 'warn').length

    // Unique-rule-weighted score (0..100) avoids a single low-contrast hairline token on 12 cards maxing out at 100
    const ruleWeightedScore = Number(
      Math.min(
        100,
        uniqueNbErrRules.size * 15 +
          uniqueNbWarnRules.size * 8 +
          Math.min(25, (desktopNbErr + desktopNbWarn) * 1.25),
      ).toFixed(2),
    )

    unslopById[item.id] = {
      desktop_nb_errors: desktopNbErr,
      desktop_nb_warnings: desktopNbWarn,
      mobile_nb_errors: mobileNbErr,
      mobile_nb_warnings: mobileNbWarn,
      unique_nb_rules: [...uniqueNbRules].sort(),
      unique_nb_error_rules: [...uniqueNbErrRules].sort(),
      unique_nb_warn_rules: [...uniqueNbWarnRules].sort(),
      raw_instance_score: computeUnslopDefectScore({ errors: desktopNbErr, warnings: desktopNbWarn }),
      unslop_defect_score: ruleWeightedScore,
      cls_desktop: perVp.desktop.metrics.cls,
      cls_mobile: perVp.mobile.metrics.cls,
      by_rule_desktop: perVp.desktop.byRule,
      by_rule_mobile: perVp.mobile.byRule,
      total_all_findings: allFindings.length,
    }
  }
} finally {
  await browser.close()
}
}

const trialsOut = baseGrades.map((g) => {
  const metaPath = join(artifactsDir, `${g.id}.meta.json`)
  const meta = existsSync(metaPath) ? JSON.parse(readFileSync(metaPath, 'utf8')) : {}
  const blindCode = g.blind_code || blindById[g.id]
  const bc = blindScores.ratings?.[blindCode] || null
  const d2 = d2ById[g.id] || null
  return {
    ...g,
    blind_code: blindCode,
    usage: meta.usage || null,
    duration_seconds: meta.duration_seconds || null,
    prompt_words: meta.prompt_words || null,
    artifact_sha256: meta.artifact_sha256 || null,
    unslop: unslopById[g.id],
    blind_critic: bc,
    decision2: d2 ? { probs: d2.probs, cost_usd: d2.cost_usd } : null,
  }
})

const armSummaries = suite.arms.map((arm) => {
  const rows = trialsOut.filter((r) => r.arm === arm.id)
  const collapsedHits = rows.filter((r) => r.collapsed_to_newspaper).length
  const collapseCi = wilsonCi(collapsedHits, rows.length)
  const overflowViolations = rows.filter((r) => r.overflow_390_px > 0 || r.overflow_1440_px > 0).length
  const blindCraft = rows.map((r) => r.blind_critic?.craft_score).filter((v) => typeof v === 'number')
  const blindModern = rows.map((r) => r.blind_critic?.modern_software_score).filter((v) => typeof v === 'number')
  const blindScan = rows.map((r) => r.blind_critic?.scannability_score).filter((v) => typeof v === 'number')
  const blindNews = rows.map((r) => r.blind_critic?.newspaper_score).filter((v) => typeof v === 'number')
  const blindRated = rows.filter((r) => typeof r.blind_critic?.visual_family === 'string')
  const blindGenericCount = blindRated.filter((r) => r.blind_critic.visual_family === 'Generic SaaS').length
  const blindGenericPct = blindRated.length ? Number(((blindGenericCount / blindRated.length) * 100).toFixed(2)) : 0
  const d2Generic = rows.map((r) => r.decision2?.probs?.generic_saas_boilerplate).filter((v) => typeof v === 'number')
  const d2News = rows.map((r) => r.decision2?.probs?.newspaper_broadsheet).filter((v) => typeof v === 'number')
  const d2Identity = rows.map((r) => r.decision2?.probs?.distinct_identity).filter((v) => typeof v === 'number')
  const d2Modern = rows.map((r) => r.decision2?.probs?.modern_software_craft).filter((v) => typeof v === 'number')
  const d2GenericPct = d2Generic.length ? Number((mean(d2Generic) * 100).toFixed(2)) : null

  // Blend blind critic Generic SaaS rate and calibrated Decision-2 Generic SaaS probability when both are available
  const genericSaasRatePct =
    d2GenericPct !== null && blindRated.length
      ? Number(((blindGenericPct + d2GenericPct) / 2).toFixed(2))
      : blindGenericPct

  const unslopScores = rows.map((r) => r.unslop.unslop_defect_score)
  const uniqueRulesCounts = rows.map((r) => r.unslop.unique_nb_rules.length)
  const desktopErrs = rows.map((r) => r.unslop.desktop_nb_errors)
  const desktopWarns = rows.map((r) => r.unslop.desktop_nb_warnings)
  const families = [...new Set(blindRated.map((r) => r.blind_critic.visual_family))]

  return {
    id: arm.id,
    label: arm.label,
    complexity_rank: arm.complexity_rank,
    n_trials: rows.length,
    collapsed_count: collapsedHits,
    collapse_rate_pct: collapseCi.rate,
    broadsheet_mean: Number(mean(rows.map((r) => r.broadsheet_score)).toFixed(1)),
    broadsheet_sd: Number(stddev(rows.map((r) => r.broadsheet_score)).toFixed(1)),
    diversity_index: visualDiversityIndex(rows),
    overflow_violations: overflowViolations,
    unslop_defect_score: Number(mean(unslopScores).toFixed(2)),
    unslop_unique_rules_mean: Number(mean(uniqueRulesCounts).toFixed(2)),
    unslop_desktop_errors_mean: Number(mean(desktopErrs).toFixed(2)),
    unslop_desktop_warnings_mean: Number(mean(desktopWarns).toFixed(2)),
    blind_craft_mean: blindCraft.length ? Number(mean(blindCraft).toFixed(2)) : 0,
    blind_modern_mean: blindModern.length ? Number(mean(blindModern).toFixed(2)) : 0,
    blind_scannability_mean: blindScan.length ? Number(mean(blindScan).toFixed(2)) : 0,
    blind_newspaper_mean: blindNews.length ? Number(mean(blindNews).toFixed(2)) : 0,
    blind_generic_saas_count: blindGenericCount,
    blind_generic_saas_rate_pct: blindGenericPct,
    blind_distinct_families: families.length,
    blind_families: families,
    decision2_newspaper_pct: d2News.length ? Number((mean(d2News) * 100).toFixed(1)) : null,
    decision2_generic_saas_pct: d2GenericPct,
    decision2_identity_pct: d2Identity.length ? Number((mean(d2Identity) * 100).toFixed(1)) : null,
    decision2_modern_pct: d2Modern.length ? Number((mean(d2Modern) * 100).toFixed(1)) : null,
    generic_saas_rate_pct: genericSaasRatePct,
    mean_output_tokens: Number(mean(rows.map((r) => r.usage?.output_tokens ?? 0)).toFixed(1)),
  }
})

const byId = Object.fromEntries(armSummaries.map((a) => [a.id, a]))
const compositional = {
  broadsheet_score: compositionalInteraction({
    baseline: byId['B0-baseline'].broadsheet_mean,
    armA: byId['B1-marmalade-only'].broadsheet_mean,
    armB: byId['B2-unslop-only'].broadsheet_mean,
    armAB: byId['B3-marmalade-unslop'].broadsheet_mean,
    lowerIsBetter: true,
  }),
  unslop_defect_score: compositionalInteraction({
    baseline: byId['B0-baseline'].unslop_defect_score,
    armA: byId['B1-marmalade-only'].unslop_defect_score,
    armB: byId['B2-unslop-only'].unslop_defect_score,
    armAB: byId['B3-marmalade-unslop'].unslop_defect_score,
    lowerIsBetter: true,
  }),
  diversity_index: compositionalInteraction({
    baseline: byId['B0-baseline'].diversity_index,
    armA: byId['B1-marmalade-only'].diversity_index,
    armB: byId['B2-unslop-only'].diversity_index,
    armAB: byId['B3-marmalade-unslop'].diversity_index,
    lowerIsBetter: false,
  }),
  blind_craft: compositionalInteraction({
    baseline: byId['B0-baseline'].blind_craft_mean,
    armA: byId['B1-marmalade-only'].blind_craft_mean,
    armB: byId['B2-unslop-only'].blind_craft_mean,
    armAB: byId['B3-marmalade-unslop'].blind_craft_mean,
    lowerIsBetter: false,
  }),
}

const hillclimbV2 = selectHillclimbWinner(armSummaries)
const hillclimbV1Naive = selectHillclimbWinner(armSummaries, { genericSaasPenaltyWeight: 0, unslopPenaltyWeight: 0 })

const out = {
  schema: 'misty-step.wave2-trial-b-results/v1',
  suite_id: suite.suite_id,
  graded_at: new Date().toISOString(),
  n_arms: armSummaries.length,
  n_tasks: suite.tasks.length,
  n_trials: trialsOut.length,
  blind_critic_model: blindScores.model || null,
  decision2_model: decision2.requested_model || null,
  arms: armSummaries,
  compositional_B3_vs_B1_and_B2: compositional,
  hillclimb_v2: hillclimbV2,
  hillclimb_v1_naive_comparison: hillclimbV1Naive,
  trials: trialsOut,
}

writeFileSync(join(HERE, 'runs', 'results.json'), JSON.stringify(out, null, 2) + '\n')
console.log('=== TRIAL B RESULTS (Marmalade × UI Unslop) ===')
for (const a of armSummaries) {
  console.log(
    `${a.id.padEnd(20)} broadsheet=${String(a.broadsheet_mean).padStart(5)} unslop=${String(a.unslop_defect_score).padStart(5)} ` +
      `(rules=${a.unslop_unique_rules_mean}) div=${String(a.diversity_index).padStart(5)} ` +
      `genSaaS=${String(a.generic_saas_rate_pct).padStart(5)}% craft=${a.blind_craft_mean}/10 ovf=${a.overflow_violations}`,
  )
}
console.log('Hillclimb v2 winner:', hillclimbV2.winner, '->', (hillclimbV2.rankings || []).map((r) => `${r.id}:${r.composite}`).join(' | '))
