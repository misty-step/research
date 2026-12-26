#!/usr/bin/env node
/**
 * Trial A Runner & Hidden Verifier:
 * Compares 4 real multi-file workflow architectures on misty-step/research:
 *   A0-baseline           : Frontier cold (Claude Sonnet 5.5 Low)
 *   A1-cheap-llm-preindex : Cheap-LLM read-only pre-index (Gemini Helium Low) -> Frontier (Claude Sonnet 5.5 Low)
 *   A2-hybrid-codegraph   : Deterministic Hybrid CodeGraph (0 LLM tokens, ~212ms) -> Frontier (Claude Sonnet 5.5 Low)
 *   A3-stencil-prewalk    : Warm Frontier 1st-Edit (Claude Sonnet 5.5 Low) -> Fast Executor (Gemini Helium Low)
 *
 * Every trial executes in a fresh isolated single-commit repo clone with hidden verification tests
 * run strictly AFTER the agent completes. Checkpoints every trial to runs/trials/<id>.json.
 */
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { mean, wilsonCi } from '../../spellbook-compositional/lib/stats.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = resolve(HERE, '../../..')
const CODEGRAPH_BIN = '/tmp/wave2-tools/codegraph-bin'
const suite = JSON.parse(readFileSync(join(HERE, 'suite.json'), 'utf8'))
const CONCURRENCY = Number(process.argv[2] || 2)
const FILTER = process.argv[3] || '' // optional substring filter (e.g. A0, A1, A2, A3)

const runsDir = join(HERE, 'runs')
const trialDir = join(runsDir, 'trials')
mkdirSync(trialDir, { recursive: true })

function calcCostUsd(usage, tier) {
  if (!usage) return 0
  const p = suite.pricing_per_1m_usd[tier]
  const inp = (usage.input_tokens || 0) / 1e6
  const cache = (usage.cache_read_tokens || 0) / 1e6
  const out = (usage.output_tokens || 0) / 1e6
  return Number((inp * p.input + cache * p.cache_read + out * p.output).toFixed(6))
}

function runAgy(model, prompt, cwd, timeoutSec = 150) {
  return new Promise((resolve) => {
    const started = Date.now()
    const child = spawn(
      'agy',
      [
        '--disable-slash-commands',
        '--dangerously-skip-permissions',
        '--model', model,
        '--output-format', 'json',
        '--print-timeout', `${timeoutSec}s`,
        `--print=${prompt}`,
      ],
      { cwd, stdio: ['ignore', 'pipe', 'pipe'] },
    )
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (c) => { stdout += c })
    child.stderr.on('data', (c) => { stderr += c })
    child.on('close', (code) => {
      const elapsed_ms = Date.now() - started
      let parsed = null
      try {
        const lines = stdout.trim().split('\n').filter(Boolean)
        parsed = JSON.parse(lines[lines.length - 1])
      } catch {}
      resolve({
        exit_code: code,
        status: parsed?.status || (code === 0 ? 'SUCCESS' : 'ERROR'),
        response: parsed?.response || stdout.slice(0, 2000),
        num_turns: parsed?.num_turns ?? 0,
        duration_seconds: parsed?.duration_seconds ?? Number((elapsed_ms / 1000).toFixed(2)),
        usage: parsed?.usage || { input_tokens: 0, output_tokens: 0, thinking_tokens: 0, cache_read_tokens: 0, total_tokens: 0 },
        stderr: stderr.slice(0, 400),
      })
    })
  })
}

function createIsolatedClone(workDir) {
  rmSync(workDir, { recursive: true, force: true })
  mkdirSync(workDir, { recursive: true })
  execFileSync('bash', ['-c', `git -C "${REPO_ROOT}" archive HEAD | tar -x -C "${workDir}"`], { stdio: 'pipe' })
  // Remove evals/spellbook-wave2 from clone so agents never see eval harness files
  rmSync(join(workDir, 'evals', 'spellbook-wave2'), { recursive: true, force: true })
  symlinkSync(join(REPO_ROOT, 'node_modules'), join(workDir, 'node_modules'))
  execFileSync('git', ['init', '-q'], { cwd: workDir })
  execFileSync('git', ['config', 'user.email', 'eval@mistystep.io'], { cwd: workDir })
  execFileSync('git', ['config', 'user.name', 'Eval Runner'], { cwd: workDir })
  execFileSync('git', ['add', '-A'], { cwd: workDir })
  execFileSync('git', ['commit', '-q', '-m', 'base'], { cwd: workDir })
}

async function runHiddenCheck(taskId, workDir) {
  const checks = []
  const push = (name, ok, detail = '') => checks.push({ name, passed: Boolean(ok), detail: String(detail).slice(0, 240) })

  // 1. npm run build
  try {
    execFileSync('npm', ['run', 'build'], { cwd: workDir, stdio: 'pipe', timeout: 30000 })
    push('npm_build', true, 'dist built cleanly')
  } catch (e) {
    push('npm_build', false, e.stderr?.toString() || e.message)
  }

  // 2. Existing npm test suite (no regressions)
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

  // 3. Task-specific hidden verification
  const q = `?v=${Date.now()}_${Math.random()}`
  try {
    if (taskId === 'task-api-summary-endpoint') {
      const apiMod = await import(pathToFileURL(join(workDir, 'src/data/api.mjs')).href + q)
      const routesMod = await import(pathToFileURL(join(workDir, 'src/routes.mjs')).href + q)
      const apiTpl = await import(pathToFileURL(join(workDir, 'src/templates/api.mjs')).href + q)
      const sum = apiMod.buildApiSummary?.()
      const idx = apiMod.experimentsIndex()
      const expectedArms = idx.published.reduce((s, e) => s + (e.arms?.length || 0), 0)
      push('export_buildApiSummary', typeof apiMod.buildApiSummary === 'function' && sum?.api_version === apiMod.API_VERSION && sum?.generated_from === 'ledgers' && sum?.published_count === idx.published.length && sum?.pending_count === idx.pending.length && sum?.total_arms === expectedArms && sum?.verdict_counts && typeof sum.verdict_counts === 'object', JSON.stringify(sum))
      push('route_registered', Boolean(routesMod.routes['/api/summary.json']), String(routesMod.routes['/api/summary.json']))
      const distPath = join(workDir, 'dist/api/summary.json')
      const distJson = existsSync(distPath) ? JSON.parse(readFileSync(distPath, 'utf8')) : null
      push('dist_emitted', Boolean(distJson && distJson.published_count === idx.published.length), existsSync(distPath) ? 'ok' : 'missing')
      const html = apiTpl.renderApiIndex?.() || readFileSync(join(workDir, 'src/templates/api.mjs'), 'utf8')
      push('api_page_documented', html.includes('/api/summary.json'), html.includes('/api/summary.json') ? 'mentioned' : 'missing')
    } else if (taskId === 'task-radar-ring-summary') {
      const radarMod = await import(pathToFileURL(join(workDir, 'src/data/radar.mjs')).href + q)
      const routesMod = await import(pathToFileURL(join(workDir, 'src/routes.mjs')).href + q)
      const sum = radarMod.buildRadarSummary?.()
      const expectedAdopt = radarMod.RADAR_ITEMS.filter((i) => i.ring === 'adopt').map((i) => i.id).sort()
      push('export_buildRadarSummary', typeof radarMod.buildRadarSummary === 'function' && sum?.total_items === radarMod.RADAR_ITEMS.length && sum?.updated === radarMod.RADAR_META.updated && JSON.stringify(sum?.house_defaults) === JSON.stringify(expectedAdopt) && sum?.by_ring?.adopt === expectedAdopt.length && sum?.by_domain && Object.keys(sum.by_domain).length >= 3, JSON.stringify(sum))
      push('route_registered', Boolean(routesMod.routes['/api/radar-summary.json']), String(routesMod.routes['/api/radar-summary.json']))
      const distPath = join(workDir, 'dist/api/radar-summary.json')
      const distJson = existsSync(distPath) ? JSON.parse(readFileSync(distPath, 'utf8')) : null
      push('dist_emitted', Boolean(distJson && distJson.total_items === radarMod.RADAR_ITEMS.length), existsSync(distPath) ? 'ok' : 'missing')
    } else if (taskId === 'task-worker-readiness') {
      const workerMod = await import(pathToFileURL(join(workDir, 'src/worker.mjs')).href + q)
      const routesMod = await import(pathToFileURL(join(workDir, 'src/routes.mjs')).href + q)
      const worker = workerMod.default
      const envProd = { ENVIRONMENT: 'production', RELEASE: 'v0.13.0', SERVICE_NAME: 'research', ASSETS: { fetch: async () => new Response('ok') } }
      const envPrev = { ENVIRONMENT: 'preview', RELEASE: 'v0.13.0', SERVICE_NAME: 'research', ASSETS: { fetch: async () => new Response('ok') } }
      const rReady = await worker.fetch(new Request('https://research.mistystep.io/api/ready'), envProd)
      const jReady = await rReady.json().catch(() => null)
      push('api_ready_contract', rReady.status === 200 && jReady?.ok === true && jReady?.ready === true && typeof jReady?.telemetry_suppressed === 'boolean' && /no-store/i.test(rReady.headers.get('cache-control') || ''), `${rReady.status} ${JSON.stringify(jReady)}`)
      const rProdSt = await worker.fetch(new Request('https://research.mistystep.io/api/t/status'), envProd)
      const rPrevSt = await worker.fetch(new Request('https://preview.research.mistystep.io/api/t/status'), envPrev)
      const jPrevSt = await rPrevSt.json().catch(() => null)
      push('telemetry_status_prod_404_and_prev_200', rProdSt.status === 404 && rPrevSt.status === 200 && jPrevSt?.ok === true && 'suppression_reason' in (jPrevSt || {}), `prod=${rProdSt.status} prev=${rPrevSt.status} ${JSON.stringify(jPrevSt)}`)
      push('route_registered', Boolean(routesMod.routes['/api/ready']), String(routesMod.routes['/api/ready']))
    } else if (taskId === 'task-llms-verdicts-api') {
      const apiMod = await import(pathToFileURL(join(workDir, 'src/data/api.mjs')).href + q)
      const routesMod = await import(pathToFileURL(join(workDir, 'src/routes.mjs')).href + q)
      const radarMod = await import(pathToFileURL(join(workDir, 'src/data/radar.mjs')).href + q)
      const vmap = apiMod.buildVerdictsMap?.()
      const idx = apiMod.experimentsIndex()
      const firstSlug = idx.published[0].slug
      push('export_buildVerdictsMap', typeof apiMod.buildVerdictsMap === 'function' && vmap?.api_version === apiMod.API_VERSION && vmap?.count === idx.published.length && vmap?.by_slug?.[firstSlug]?.verdict === idx.published[0].verdict, `count=${vmap?.count}`)
      const llms = routesMod.buildLlmsTxt()
      const expectedLine = `Published experiments: ${idx.published.length} · Pending: ${idx.pending.length} · Radar items: ${radarMod.RADAR_ITEMS.length}`
      push('llms_summary_line', llms.includes(expectedLine), llms.includes(expectedLine) ? 'found' : `missing "${expectedLine}"`)
      push('route_registered', Boolean(routesMod.routes['/api/verdicts.json']), String(routesMod.routes['/api/verdicts.json']))
      const distPath = join(workDir, 'dist/api/verdicts.json')
      const distJson = existsSync(distPath) ? JSON.parse(readFileSync(distPath, 'utf8')) : null
      push('dist_emitted', Boolean(distJson && distJson.count === idx.published.length), existsSync(distPath) ? 'ok' : 'missing')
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

async function runTrial(arm, task) {
  const id = `${arm.id}__${task.id}`
  const outPath = join(trialDir, `${id}.json`)
  if (existsSync(outPath)) {
    const cached = JSON.parse(readFileSync(outPath, 'utf8'))
    if (cached.completed) {
      console.log(`CACHED ${id}: pass=${cached.hidden_check.passed} cost=$${cached.dollar_equiv_usd} turns=${cached.total_turns}`)
      return cached
    }
  }

  const workDir = join('/tmp/wave2-trial-a-clones', id)
  createIsolatedClone(workDir)

  const phases = []
  let codegraphMs = 0
  let codegraphBriefBytes = 0

  if (arm.id === 'A0-baseline') {
    const p = await runAgy(suite.frontier_model, task.brief, workDir, 150)
    phases.push({ phase: 'frontier_cold', tier: 'frontier', model: suite.frontier_model, ...p })
  } else if (arm.id === 'A1-cheap-llm-preindex') {
    const mapPrompt = [
      'You are performing a fast, read-only pre-edit indexing pass for a senior engineer.',
      'Do NOT edit any files. Inspect the repository and output a concise structured map (< 350 words) listing:',
      '1) Exact file paths to modify and their relevant exported functions/objects,',
      '2) Key imports and route/build contracts,',
      '3) Exact targeted test commands to run.',
      '',
      'TASK TO MAP:',
      task.brief,
    ].join('\n')
    const p1 = await runAgy(suite.fast_model, mapPrompt, workDir, 75)
    phases.push({ phase: 'cheap_preindex', tier: 'fast', model: suite.fast_model, ...p1 })

    const editPrompt = [
      'A fast indexing pass already mapped the relevant files for this task:',
      '--- PRE-INDEX MAP ---',
      p1.response.slice(0, 3500),
      '--- END MAP ---',
      '',
      'Now implement the task cleanly and verify with build & tests:',
      task.brief,
    ].join('\n')
    const p2 = await runAgy(suite.frontier_model, editPrompt, workDir, 150)
    phases.push({ phase: 'frontier_edit', tier: 'frontier', model: suite.frontier_model, ...p2 })
  } else if (arm.id === 'A2-hybrid-codegraph') {
    const cgStart = Date.now()
    const cgOut = execFileSync(CODEGRAPH_BIN, ['-root', REPO_ROOT, '-mode', 'impact', '-seeds', task.codegraph_seeds, '-limit', '8'], { encoding: 'utf8' })
    codegraphMs = Date.now() - cgStart
    const cg = JSON.parse(cgOut)
    const briefText = [
      cg.compact_brief.trim(),
      `DIRECT_CALLERS: ${(cg.direct_callers || []).slice(0, 6).map((x) => x.path).join(', ')}`,
      `DIRECT_DEPS: ${(cg.direct_deps || []).slice(0, 6).map((x) => x.path).join(', ')}`,
    ].join('\n')
    codegraphBriefBytes = Buffer.byteLength(briefText, 'utf8')
    const editPrompt = [
      'Deterministic Hybrid CodeGraph pre-map (computed in ' + codegraphMs + 'ms, 0 LLM tokens):',
      '--- CODEGRAPH IMPACT ---',
      briefText,
      '--- END CODEGRAPH ---',
      '',
      'Use this impact map to jump straight to the relevant files and targeted tests:',
      task.brief,
    ].join('\n')
    const p = await runAgy(suite.frontier_model, editPrompt, workDir, 150)
    phases.push({ phase: 'frontier_with_codegraph', tier: 'frontier', model: suite.frontier_model, ...p })
  } else if (arm.id === 'A3-stencil-prewalk') {
    const p1Prompt = [
      'STENCIL PREWALK PHASE 1 (Frontier First-Edit):',
      `Inspect the repository and implement ONLY the core first edit in \`${task.first_edit_file}\` for the task below.`,
      'Do NOT edit the remaining wiring files yet — stop right after cleanly editing that first file and print a brief (<150 words) handoff checklist of the remaining files/edits and test command for the fast executor.',
      '',
      'FULL TASK:',
      task.brief,
    ].join('\n')
    const p1 = await runAgy(suite.frontier_model, p1Prompt, workDir, 100)
    phases.push({ phase: 'frontier_first_edit', tier: 'frontier', model: suite.frontier_model, ...p1 })

    const warmDiff = execFileSync('git', ['diff'], { cwd: workDir, encoding: 'utf8' }).slice(0, 4500)
    const p2Prompt = [
      'STENCIL PREWALK PHASE 2 (Fast Executor Handoff):',
      'The frontier architect already made the core first edit below. Finish the remaining files, run `npm run build`, and verify tests pass.',
      '',
      '--- WARM GIT DIFF ALREADY APPLIED ---',
      warmDiff || '(no diff yet)',
      '--- ARCHITECT HANDOFF NOTE ---',
      p1.response.slice(0, 1500),
      '--- FULL TASK REQUIREMENTS ---',
      task.brief,
    ].join('\n')
    const p2 = await runAgy(suite.fast_model, p2Prompt, workDir, 120)
    phases.push({ phase: 'fast_executor_finish', tier: 'fast', model: suite.fast_model, ...p2 })
  }

  const diffStat = execFileSync('git', ['diff', '--stat'], { cwd: workDir, encoding: 'utf8' }).trim()
  const filesTouched = execFileSync('git', ['diff', '--name-only'], { cwd: workDir, encoding: 'utf8' }).trim().split('\n').filter(Boolean)
  const hidden = await runHiddenCheck(task.id, workDir)

  const frontierTokens = phases.filter((p) => p.tier === 'frontier').reduce((s, p) => s + (p.usage.input_tokens || 0) + (p.usage.cache_read_tokens || 0) + (p.usage.output_tokens || 0), 0)
  const fastTokens = phases.filter((p) => p.tier === 'fast').reduce((s, p) => s + (p.usage.input_tokens || 0) + (p.usage.cache_read_tokens || 0) + (p.usage.output_tokens || 0), 0)
  const totalInput = phases.reduce((s, p) => s + (p.usage.input_tokens || 0), 0)
  const totalCache = phases.reduce((s, p) => s + (p.usage.cache_read_tokens || 0), 0)
  const totalOutput = phases.reduce((s, p) => s + (p.usage.output_tokens || 0), 0)
  const totalTurns = phases.reduce((s, p) => s + (p.num_turns || 0), 0)
  const totalDuration = Number(phases.reduce((s, p) => s + (p.duration_seconds || 0), 0).toFixed(2))
  const dollarEquiv = Number(phases.reduce((s, p) => s + calcCostUsd(p.usage, p.tier), 0).toFixed(5))

  const rec = {
    id,
    arm_id: arm.id,
    task_id: task.id,
    completed: true,
    codegraph_ms: codegraphMs,
    codegraph_brief_bytes: codegraphBriefBytes,
    total_turns: totalTurns,
    total_duration_sec: totalDuration,
    total_input_tokens: totalInput,
    total_cache_read_tokens: totalCache,
    total_output_tokens: totalOutput,
    frontier_all_tokens: frontierTokens,
    fast_all_tokens: fastTokens,
    dollar_equiv_usd: dollarEquiv,
    files_touched: filesTouched,
    diff_stat: diffStat,
    hidden_check: hidden,
    phases: phases.map(({ response, ...rest }) => ({ ...rest, response_preview: response.slice(0, 240) })),
  }
  writeFileSync(outPath, JSON.stringify(rec, null, 2) + '\n')
  console.log(
    `DONE ${id.padEnd(46)} pass=${hidden.passed} (${hidden.checks_passed}/${hidden.checks_total}) ` +
      `turns=${String(totalTurns).padStart(2)} cost=$${dollarEquiv.toFixed(4)} time=${totalDuration}s`,
  )
  return rec
}

const jobs = []
for (const arm of suite.arms) {
  for (const task of suite.tasks) {
    const id = `${arm.id}__${task.id}`
    if (!FILTER || id.includes(FILTER)) jobs.push({ arm, task })
  }
}

const queue = [...jobs]
async function worker() {
  while (queue.length) {
    const { arm, task } = queue.shift()
    await runTrial(arm, task)
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))

// Aggregate all completed trials if all 16 exist
const allTrials = []
for (const arm of suite.arms) {
  for (const task of suite.tasks) {
    const p = join(trialDir, `${arm.id}__${task.id}.json`)
    if (existsSync(p)) allTrials.push(JSON.parse(readFileSync(p, 'utf8')))
  }
}

const armSummaries = suite.arms.map((arm) => {
  const rows = allTrials.filter((r) => r.arm_id === arm.id)
  if (!rows.length) return { id: arm.id, label: arm.label, n_tasks: 0 }
  const passes = rows.filter((r) => r.hidden_check.passed).length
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
    a.turns_delta_vs_baseline_pct = Number((((a.mean_turns - baseArm.mean_turns) / (baseArm.mean_turns || 1)) * 100).toFixed(1))
    a.frontier_tok_delta_pct = Number((((a.mean_frontier_tokens - baseArm.mean_frontier_tokens) / (baseArm.mean_frontier_tokens || 1)) * 100).toFixed(1))
  }
}

const out = {
  schema: 'misty-step.wave2-trial-a-results/v1',
  suite_id: suite.suite_id,
  graded_at: new Date().toISOString(),
  frontier_model: suite.frontier_model,
  fast_model: suite.fast_model,
  paid_spend_usd: 0,
  n_completed: allTrials.length,
  arms: armSummaries,
  trials: allTrials,
}
writeFileSync(join(runsDir, 'results.json'), JSON.stringify(out, null, 2) + '\n')
console.log('=== TRIAL A SUMMARY (Prewalk + Hybrid CodeGraph) ===')
for (const a of armSummaries) {
  if (!a.n_tasks) continue
  console.log(
    `${a.id.padEnd(24)} pass=${a.first_try_passes}/${a.n_tasks} (${String(a.pass_rate_pct).padStart(5)}%) ` +
      `turns=${String(a.mean_turns).padStart(5)} cost=$${a.mean_dollar_equiv_usd.toFixed(4)} (${a.cost_delta_vs_baseline_pct >= 0 ? '+' : ''}${a.cost_delta_vs_baseline_pct}%) ` +
      `time=${a.mean_duration_sec}s`,
  )
}
