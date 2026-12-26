#!/usr/bin/env node
/**
 * Re-runs the fixed hidden verification suite against all 16 untouched Trial A clones
 * in /tmp/wave2-trial-a-clones (fixing two verifier import typos: listPayload vs experimentsIndex
 * and RADAR_META.updatedAt vs RADAR_META.updated, while keeping all strict contract checks intact).
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { mean, wilsonCi } from '../../spellbook-compositional/lib/stats.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const suite = JSON.parse(readFileSync(join(HERE, 'suite.json'), 'utf8'))
const runsDir = join(HERE, 'runs')
const trialDir = join(runsDir, 'trials')

async function runHiddenCheck(taskId, workDir) {
  const checks = []
  const push = (name, ok, detail = '') => checks.push({ name, passed: Boolean(ok), detail: String(detail).slice(0, 240) })

  try {
    execFileSync('npm', ['run', 'build'], { cwd: workDir, stdio: 'pipe', timeout: 30000 })
    push('npm_build', true, 'dist built cleanly')
  } catch (e) {
    push('npm_build', false, e.stderr?.toString() || e.message)
  }

  try {
    execFileSync('node', ['--test', '--test-concurrency=1', 'test/api.test.mjs', 'test/experiments.test.mjs', 'test/telemetry.test.mjs'], {
      cwd: workDir,
      stdio: 'pipe',
      timeout: 30000,
    })
    push('regression_tests', true, 'api + experiments + telemetry tests passed')
  } catch (e) {
    push('regression_tests', false, (e.stdout?.toString() || e.stderr?.toString() || e.message).slice(-240))
  }

  const q = `?v=${Date.now()}_${Math.random()}`
  try {
    if (taskId === 'task-api-summary-endpoint') {
      const apiMod = await import(pathToFileURL(join(workDir, 'src/data/api.mjs')).href + q)
      const routesMod = await import(pathToFileURL(join(workDir, 'src/routes.mjs')).href + q)
      const apiTpl = await import(pathToFileURL(join(workDir, 'src/templates/api.mjs')).href + q)
      const sum = apiMod.buildApiSummary?.()
      const idx = apiMod.listPayload()
      const pub = idx.experiments.filter((e) => e.status === 'published')
      const pend = idx.not_published || []
      const expectedArms = pub.reduce((s, e) => s + (e.arms?.length || 0), 0)
      push(
        'export_buildApiSummary',
        typeof apiMod.buildApiSummary === 'function' &&
          sum?.api_version === apiMod.API_VERSION &&
          sum?.generated_from === 'ledgers' &&
          sum?.published_count === pub.length &&
          sum?.pending_count === pend.length &&
          sum?.total_arms === expectedArms &&
          sum?.verdict_counts &&
          typeof sum.verdict_counts === 'object',
        JSON.stringify(sum),
      )
      push('route_registered', Boolean(routesMod.routes['/api/summary.json']), String(routesMod.routes['/api/summary.json']))
      const distPath = join(workDir, 'dist/api/summary.json')
      const distJson = existsSync(distPath) ? JSON.parse(readFileSync(distPath, 'utf8')) : null
      push('dist_emitted', Boolean(distJson && distJson.published_count === pub.length), existsSync(distPath) ? 'ok' : 'missing')
      const html = apiTpl.renderApiIndex?.() || readFileSync(join(workDir, 'src/templates/api.mjs'), 'utf8')
      push('api_page_documented', html.includes('/api/summary.json'), html.includes('/api/summary.json') ? 'mentioned' : 'missing')
    } else if (taskId === 'task-radar-ring-summary') {
      const radarMod = await import(pathToFileURL(join(workDir, 'src/data/radar.mjs')).href + q)
      const routesMod = await import(pathToFileURL(join(workDir, 'src/routes.mjs')).href + q)
      const sum = radarMod.buildRadarSummary?.()
      const expectedAdopt = radarMod.RADAR_ITEMS.filter((i) => i.ring === 'adopt').map((i) => i.id).sort()
      push(
        'export_buildRadarSummary',
        typeof radarMod.buildRadarSummary === 'function' &&
          sum?.total_items === radarMod.RADAR_ITEMS.length &&
          sum?.updated === radarMod.RADAR_META.updatedAt &&
          JSON.stringify(sum?.house_defaults) === JSON.stringify(expectedAdopt) &&
          sum?.by_ring?.adopt === expectedAdopt.length &&
          sum?.by_domain &&
          Object.keys(sum.by_domain).length >= 3,
        JSON.stringify(sum),
      )
      push('route_registered', Boolean(routesMod.routes['/api/radar-summary.json']), String(routesMod.routes['/api/radar-summary.json']))
      const distPath = join(workDir, 'dist/api/radar-summary.json')
      const distJson = existsSync(distPath) ? JSON.parse(readFileSync(distPath, 'utf8')) : null
      push('dist_emitted', Boolean(distJson && distJson.total_items === radarMod.RADAR_ITEMS.length), existsSync(distPath) ? 'ok' : 'missing')
    } else if (taskId === 'task-worker-readiness') {
      const workerMod = await import(pathToFileURL(join(workDir, 'src/worker.mjs')).href + q)
      const routesMod = await import(pathToFileURL(join(workDir, 'src/routes.mjs')).href + q)
      const worker = workerMod.default
      const ctx = { waitUntil() {} }
      const envProd = { ENVIRONMENT: 'production', RELEASE: 'v0.13.0', SERVICE_NAME: 'research', ASSETS: { fetch: async () => new Response('ok') } }
      const envPrev = { ENVIRONMENT: 'preview', RELEASE: 'v0.13.0', SERVICE_NAME: 'research', ASSETS: { fetch: async () => new Response('ok') } }
      const rReady = await worker.fetch(new Request('https://research.mistystep.io/api/ready'), envProd, ctx)
      const jReady = await rReady.json().catch(() => null)
      push(
        'api_ready_contract',
        rReady.status === 200 &&
          jReady?.ok === true &&
          jReady?.ready === true &&
          typeof jReady?.telemetry_suppressed === 'boolean' &&
          /no-store/i.test(rReady.headers.get('cache-control') || ''),
        `${rReady.status} ${JSON.stringify(jReady)}`,
      )
      const rProdSt = await worker.fetch(new Request('https://research.mistystep.io/api/t/status'), envProd, ctx)
      const rPrevSt = await worker.fetch(new Request('https://preview.research.mistystep.io/api/t/status'), envPrev, ctx)
      const jPrevSt = await rPrevSt.json().catch(() => null)
      push(
        'telemetry_status_prod_404_and_prev_200',
        rProdSt.status === 404 && rPrevSt.status === 200 && jPrevSt?.ok === true && 'suppression_reason' in (jPrevSt || {}),
        `prod=${rProdSt.status} prev=${rPrevSt.status} ${JSON.stringify(jPrevSt)}`,
      )
      push('route_registered', Boolean(routesMod.routes['/api/ready']), String(routesMod.routes['/api/ready']))
    } else if (taskId === 'task-llms-verdicts-api') {
      const apiMod = await import(pathToFileURL(join(workDir, 'src/data/api.mjs')).href + q)
      const routesMod = await import(pathToFileURL(join(workDir, 'src/routes.mjs')).href + q)
      const radarMod = await import(pathToFileURL(join(workDir, 'src/data/radar.mjs')).href + q)
      const vmap = apiMod.buildVerdictsMap?.()
      const idx = apiMod.listPayload()
      const pub = idx.experiments.filter((e) => e.status === 'published')
      const pend = idx.not_published || []
      const first = pub[0]
      push(
        'export_buildVerdictsMap',
        typeof apiMod.buildVerdictsMap === 'function' &&
          vmap?.api_version === apiMod.API_VERSION &&
          vmap?.count === pub.length &&
          vmap?.by_slug?.[first.slug]?.verdict === first.verdict,
        `count=${vmap?.count} expected=${pub.length}`,
      )
      const llms = routesMod.generateLlmsTxt()
      const expectedLine = `Published experiments: ${pub.length} · Pending: ${pend.length} · Radar items: ${radarMod.RADAR_ITEMS.length}`
      push('llms_summary_line', llms.includes(expectedLine), llms.includes(expectedLine) ? 'found' : `missing "${expectedLine}"`)
      push('route_registered', Boolean(routesMod.routes['/api/verdicts.json']), String(routesMod.routes['/api/verdicts.json']))
      const distPath = join(workDir, 'dist/api/verdicts.json')
      const distJson = existsSync(distPath) ? JSON.parse(readFileSync(distPath, 'utf8')) : null
      push('dist_emitted', Boolean(distJson && distJson.count === pub.length), existsSync(distPath) ? 'ok' : 'missing')
    }
  } catch (err) {
    push('hidden_verifier_error', false, err.message)
  }

  return {
    passed: checks.every((c) => c.passed),
    checks_passed: checks.filter((c) => c.passed).length,
    checks_total: checks.length,
    checks,
  }
}

const allTrials = []
for (const arm of suite.arms) {
  for (const task of suite.tasks) {
    const id = `${arm.id}__${task.id}`
    const p = join(trialDir, `${id}.json`)
    const workDir = join('/tmp/wave2-trial-a-clones', id)
    if (!existsSync(p) || !existsSync(workDir)) continue
    const rec = JSON.parse(readFileSync(p, 'utf8'))
    rec.hidden_check = await runHiddenCheck(task.id, workDir)
    rec.rescored_verifier_fix = true
    writeFileSync(p, JSON.stringify(rec, null, 2) + '\n')
    allTrials.push(rec)
    const fails = rec.hidden_check.checks.filter((c) => !c.passed).map((c) => c.name)
    console.log(`RESCORED ${id.padEnd(48)} pass=${String(rec.hidden_check.passed).padEnd(5)} (${rec.hidden_check.checks_passed}/${rec.hidden_check.checks_total}) cost=$${rec.dollar_equiv_usd.toFixed(4)} fails=${JSON.stringify(fails)}`)
  }
}

const armSummaries = suite.arms.map((arm) => {
  const rows = allTrials.filter((r) => r.arm_id === arm.id)
  if (!rows.length) return { id: arm.id, label: arm.label, n_tasks: 0 }
  const passes = rows.filter((r) => r.hidden_check.passed).length
  const checksPassed = rows.reduce((s, r) => s + r.hidden_check.checks_passed, 0)
  const checksTotal = rows.reduce((s, r) => s + r.hidden_check.checks_total, 0)
  const ci = wilsonCi(passes, rows.length)
  return {
    id: arm.id,
    label: arm.label,
    complexity_rank: arm.complexity_rank,
    n_tasks: rows.length,
    first_try_passes: passes,
    pass_rate_pct: ci.rate,
    pass_ci_low: ci.low,
    pass_ci_high: ci.high,
    checks_passed: checksPassed,
    checks_total: checksTotal,
    check_rate_pct: Number(((checksPassed / checksTotal) * 100).toFixed(1)),
    mean_turns: Number(mean(rows.map((r) => r.total_turns)).toFixed(2)),
    mean_duration_sec: Number(mean(rows.map((r) => r.total_duration_sec)).toFixed(2)),
    mean_input_tokens: Math.round(mean(rows.map((r) => r.total_input_tokens))),
    mean_cache_read_tokens: Math.round(mean(rows.map((r) => r.total_cache_read_tokens))),
    mean_output_tokens: Math.round(mean(rows.map((r) => r.total_output_tokens))),
    mean_frontier_tokens: Math.round(mean(rows.map((r) => r.frontier_all_tokens))),
    mean_fast_tokens: Math.round(mean(rows.map((r) => r.fast_all_tokens))),
    mean_dollar_equiv_usd: Number(mean(rows.map((r) => r.dollar_equiv_usd)).toFixed(5)),
    mean_codegraph_ms: Number(mean(rows.map((r) => r.codegraph_ms)).toFixed(1)),
  }
})

const baseArm = armSummaries.find((a) => a.id === 'A0-baseline')
if (baseArm && baseArm.mean_dollar_equiv_usd > 0) {
  for (const a of armSummaries) {
    if (!a.n_tasks) continue
    a.cost_delta_vs_baseline_pct = Number((((a.mean_dollar_equiv_usd - baseArm.mean_dollar_equiv_usd) / baseArm.mean_dollar_equiv_usd) * 100).toFixed(1))
    a.frontier_tok_delta_pct = Number((((a.mean_frontier_tokens - baseArm.mean_frontier_tokens) / (baseArm.mean_frontier_tokens || 1)) * 100).toFixed(1))
    a.time_delta_vs_baseline_pct = Number((((a.mean_duration_sec - baseArm.mean_duration_sec) / (baseArm.mean_duration_sec || 1)) * 100).toFixed(1))
  }
}

const out = {
  schema: 'misty-step.wave2-trial-a-results/v1',
  suite_id: suite.suite_id,
  graded_at: new Date().toISOString(),
  verifier_note: 'Rescored untouched clones after fixing two hidden-verifier key typos (listPayload vs experimentsIndex, RADAR_META.updatedAt vs updated); kept strict suppressionReason(env, url) check intact.',
  frontier_model: suite.frontier_model,
  fast_model: suite.fast_model,
  paid_spend_usd: 0,
  n_completed: allTrials.length,
  arms: armSummaries,
  trials: allTrials,
}
writeFileSync(join(runsDir, 'results.json'), JSON.stringify(out, null, 2) + '\n')
console.log('=== RESCORED TRIAL A SUMMARY ===')
for (const a of armSummaries) {
  if (!a.n_tasks) continue
  console.log(
    `${a.id.padEnd(24)} pass=${a.first_try_passes}/${a.n_tasks} (${String(a.pass_rate_pct).padStart(5)}%) checks=${a.checks_passed}/${a.checks_total} ` +
      `cost=$${a.mean_dollar_equiv_usd.toFixed(4)} (${a.cost_delta_vs_baseline_pct >= 0 ? '+' : ''}${a.cost_delta_vs_baseline_pct}%) ` +
      `frontier_tok=${a.mean_frontier_tokens} (${a.frontier_tok_delta_pct >= 0 ? '+' : ''}${a.frontier_tok_delta_pct}%) time=${a.mean_duration_sec}s`,
  )
}
