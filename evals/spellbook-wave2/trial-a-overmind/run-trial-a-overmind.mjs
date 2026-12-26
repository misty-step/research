#!/usr/bin/env node
/**
 * Trial A-Overmind Runner & Leakage-Free Hidden Verifier:
 * Replays 3 real historical multi-file Overmind Go commits (68ea52e, 58ad3c5, a99183b)
 * checked out at commit~1 (zero future history!), runs Hybrid CodeGraph strictly on commit~1,
 * and evaluates 5 arms including A2b (Tight Signature-Enriched Hybrid CodeGraph — Wave 2 hillclimb).
 */
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mean, wilsonCi } from '../../spellbook-compositional/lib/stats.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const CODEGRAPH_BIN = '/tmp/wave2-tools/codegraph-bin'
const suite = JSON.parse(readFileSync(join(HERE, 'suite.json'), 'utf8'))
const CONCURRENCY = Number(process.argv[2] || 3)
const FILTER = process.argv[3] || ''

const runsDir = join(HERE, 'runs')
const trialDir = join(runsDir, 'trials')
mkdirSync(trialDir, { recursive: true })

function calcCostUsd(usage, tier) {
  if (!usage) return 0
  const p = suite.pricing_per_1m_usd[tier]
  return Number(
    (
      ((usage.input_tokens || 0) / 1e6) * p.input +
      ((usage.cache_read_tokens || 0) / 1e6) * p.cache_read +
      ((usage.output_tokens || 0) / 1e6) * p.output
    ).toFixed(6),
  )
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

function createLeakageFreeClone(commit, workDir) {
  rmSync(workDir, { recursive: true, force: true })
  mkdirSync(workDir, { recursive: true })
  // Checkout strictly commit~1 with zero future git history!
  execFileSync('bash', ['-c', `git -C "${suite.overmind_repo}" archive "${commit}~1" | tar -x -C "${workDir}"`], { stdio: 'pipe' })
  execFileSync('git', ['init', '-q'], { cwd: workDir })
  execFileSync('git', ['config', 'user.email', 'eval@mistystep.io'], { cwd: workDir })
  execFileSync('git', ['config', 'user.name', 'Eval Runner'], { cwd: workDir })
  execFileSync('git', ['add', '-A'], { cwd: workDir })
  execFileSync('git', ['commit', '-q', '-m', `base before ${commit}`], { cwd: workDir })
}

/**
 * Extracts tight Go func/type/const signatures with exact line numbers from up to 5 files (0 LLM tokens).
 */
function buildTightSignatureBrief(workDir, cg, seeds, testPkg, testRun) {
  const seedList = seeds.split(',').map((s) => s.trim()).filter(Boolean)
  const topFiles = [...new Set([...seedList, ...(cg.ranked || []).map((r) => r.path)])]
    .filter((f) => f.endsWith('.go') && !f.endsWith('_test.go'))
    .slice(0, 5)
  const lines = [
    `TIGHT CODEGRAPH SIGNATURES (<=5 files, 0 LLM tokens, ${cg.query_ms}ms query):`,
    `TARGETED TEST: go test ${testPkg} -run '${testRun}'`,
  ]
  for (const rel of topFiles) {
    const abs = join(workDir, rel)
    if (!existsSync(abs)) continue
    const srcLines = readFileSync(abs, 'utf8').split('\n')
    const sigs = []
    srcLines.forEach((ln, idx) => {
      if (/^(func |type |const [A-Za-z]|var [A-Za-z])/.test(ln)) {
        sigs.push(`L${idx + 1}: ${ln.replace(/\s*\{.*$/, '').trim()}`)
      }
    })
    lines.push(`\nFILE ${rel} (${srcLines.length} lines):`)
    lines.push(...sigs.slice(0, 18))
  }
  return lines.join('\n')
}

function runHiddenOvermindTests(task, workDir) {
  // Overlay ONLY the real hidden _test.go files from the real commit AFTER the agent finishes
  for (const rel of task.hidden_test_files) {
    const content = execFileSync('git', ['-C', suite.overmind_repo, 'show', `${task.commit}:${rel}`], { encoding: 'utf8' })
    writeFileSync(join(workDir, rel), content, 'utf8')
  }
  const pkgs = task.test_pkg.split(/\s+/).filter(Boolean)
  try {
    const out = execFileSync('go', ['test', '-count=1', ...pkgs, '-run', task.test_run], {
      cwd: workDir,
      encoding: 'utf8',
      timeout: 60000,
    })
    return { passed: true, output: out.trim().slice(-400) }
  } catch (e) {
    return { passed: false, output: ((e.stdout || '') + '\n' + (e.stderr || e.message)).trim().slice(-500) }
  }
}

async function runTrial(arm, task) {
  const id = `${arm.id}__${task.id}`
  const outPath = join(trialDir, `${id}.json`)
  if (existsSync(outPath)) {
    const cached = JSON.parse(readFileSync(outPath, 'utf8'))
    if (cached.completed) {
      console.log(`CACHED ${id}: pass=${cached.hidden_check.passed} cost=$${cached.dollar_equiv_usd}`)
      return cached
    }
  }

  const workDir = join('/tmp/wave2-overmind-clones', id)
  createLeakageFreeClone(task.commit, workDir)

  const phases = []
  let codegraphMs = 0
  let codegraphBriefBytes = 0

  if (arm.id === 'A0-baseline') {
    const p = await runAgy(suite.frontier_model, task.brief, workDir, 150)
    phases.push({ phase: 'frontier_cold', tier: 'frontier', model: suite.frontier_model, ...p })
  } else if (arm.id === 'A1-cheap-llm-preindex') {
    const mapPrompt = [
      'You are performing a fast, read-only pre-edit indexing pass on the Overmind Go repo.',
      'Do NOT edit any files. Inspect the exact files mentioned and output a concise (<350 words) map listing exact file paths, line numbers, function signatures, callers, and the minimal `go test` command.',
      '',
      'TASK TO MAP:',
      task.brief,
    ].join('\n')
    const p1 = await runAgy(suite.fast_model, mapPrompt, workDir, 75)
    phases.push({ phase: 'cheap_preindex', tier: 'fast', model: suite.fast_model, ...p1 })

    const editPrompt = [
      'A fast indexing pass already mapped the relevant Go files & line anchors:',
      '--- PRE-INDEX MAP ---',
      p1.response.slice(0, 3500),
      '--- END MAP ---',
      '',
      'Implement the fix cleanly and verify with targeted go test:',
      task.brief,
    ].join('\n')
    const p2 = await runAgy(suite.frontier_model, editPrompt, workDir, 150)
    phases.push({ phase: 'frontier_edit', tier: 'frontier', model: suite.frontier_model, ...p2 })
  } else if (arm.id === 'A2-raw-codegraph') {
    const t0 = Date.now()
    const cg = JSON.parse(execFileSync(CODEGRAPH_BIN, ['-root', workDir, '-mode', 'impact', '-seeds', task.codegraph_seeds, '-limit', '10'], { encoding: 'utf8' }))
    codegraphMs = Date.now() - t0
    const brief = [
      cg.compact_brief.trim(),
      `DIRECT_CALLERS: ${(cg.direct_callers || []).slice(0, 6).map((x) => x.path).join(', ')}`,
      `DIRECT_DEPS: ${(cg.direct_deps || []).slice(0, 6).map((x) => x.path).join(', ')}`,
    ].join('\n')
    codegraphBriefBytes = Buffer.byteLength(brief, 'utf8')
    const editPrompt = [
      `Deterministic Hybrid CodeGraph pre-map (${codegraphMs}ms, 0 LLM tokens):`,
      '--- CODEGRAPH IMPACT ---',
      brief,
      '--- END CODEGRAPH ---',
      '',
      task.brief,
    ].join('\n')
    const p = await runAgy(suite.frontier_model, editPrompt, workDir, 150)
    phases.push({ phase: 'frontier_raw_codegraph', tier: 'frontier', model: suite.frontier_model, ...p })
  } else if (arm.id === 'A2b-tight-sig-codegraph') {
    const t0 = Date.now()
    const cg = JSON.parse(execFileSync(CODEGRAPH_BIN, ['-root', workDir, '-mode', 'impact', '-seeds', task.codegraph_seeds, '-limit', '5'], { encoding: 'utf8' }))
    const brief = buildTightSignatureBrief(workDir, cg, task.codegraph_seeds, task.test_pkg, task.test_run)
    codegraphMs = Date.now() - t0
    codegraphBriefBytes = Buffer.byteLength(brief, 'utf8')
    const editPrompt = [
      `Tight Signature-Enriched Hybrid CodeGraph (${codegraphMs}ms, 0 LLM tokens). Jump straight to the listed line numbers and targeted test — avoid extra repo-wide scans:`,
      '--- TIGHT CODEGRAPH SIGNATURES ---',
      brief,
      '--- END CODEGRAPH ---',
      '',
      task.brief,
    ].join('\n')
    const p = await runAgy(suite.frontier_model, editPrompt, workDir, 150)
    phases.push({ phase: 'frontier_tight_sig_codegraph', tier: 'frontier', model: suite.frontier_model, ...p })
  } else if (arm.id === 'A3-stencil-prewalk') {
    const p1Prompt = [
      'STENCIL PREWALK PHASE 1 (Frontier First-Edit):',
      `Inspect only what is needed and implement ONLY the core first edit in \`${task.first_edit_file}\` for the task below. Stop right after editing that file and print a brief (<150 words) handoff checklist for the fast executor.`,
      '',
      'FULL TASK:',
      task.brief,
    ].join('\n')
    const p1 = await runAgy(suite.frontier_model, p1Prompt, workDir, 100)
    phases.push({ phase: 'frontier_first_edit', tier: 'frontier', model: suite.frontier_model, ...p1 })

    const warmDiff = execFileSync('git', ['diff'], { cwd: workDir, encoding: 'utf8' }).slice(0, 4500)
    const p2Prompt = [
      'STENCIL PREWALK PHASE 2 (Fast Executor Handoff):',
      'The frontier architect already made the core first edit below. Finish any remaining edits and run the targeted `go test` command.',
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

  const filesTouched = execFileSync('git', ['diff', '--name-only'], { cwd: workDir, encoding: 'utf8' }).trim().split('\n').filter(Boolean)
  const hidden = runHiddenOvermindTests(task, workDir)

  const frontierTokens = phases.filter((p) => p.tier === 'frontier').reduce((s, p) => s + (p.usage.input_tokens || 0) + (p.usage.cache_read_tokens || 0) + (p.usage.output_tokens || 0), 0)
  const fastTokens = phases.filter((p) => p.tier === 'fast').reduce((s, p) => s + (p.usage.input_tokens || 0) + (p.usage.cache_read_tokens || 0) + (p.usage.output_tokens || 0), 0)
  const totalDuration = Number(phases.reduce((s, p) => s + (p.duration_seconds || 0), 0).toFixed(2))
  const dollarEquiv = Number(phases.reduce((s, p) => s + calcCostUsd(p.usage, p.tier), 0).toFixed(5))

  const rec = {
    id,
    arm_id: arm.id,
    task_id: task.id,
    commit: task.commit,
    completed: true,
    codegraph_ms: codegraphMs,
    codegraph_brief_bytes: codegraphBriefBytes,
    total_duration_sec: totalDuration,
    frontier_all_tokens: frontierTokens,
    fast_all_tokens: fastTokens,
    dollar_equiv_usd: dollarEquiv,
    files_touched: filesTouched,
    hidden_check: hidden,
    phases: phases.map(({ response, ...rest }) => ({ ...rest, response_preview: response.slice(0, 200) })),
  }
  writeFileSync(outPath, JSON.stringify(rec, null, 2) + '\n')
  console.log(`OM DONE ${id.padEnd(48)} pass=${String(hidden.passed).padEnd(5)} cost=$${dollarEquiv.toFixed(4)} ftok=${frontierTokens} time=${totalDuration}s`)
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
    mean_duration_sec: Number(mean(rows.map((r) => r.total_duration_sec)).toFixed(2)),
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

writeFileSync(
  join(runsDir, 'results.json'),
  JSON.stringify({
    schema: 'misty-step.wave2-trial-a-overmind-results/v1',
    suite_id: suite.suite_id,
    graded_at: new Date().toISOString(),
    repo: 'misty-step/overmind (58ad3c5cc07e, 764 files, 5,390 symbols)',
    frontier_model: suite.frontier_model,
    fast_model: suite.fast_model,
    paid_spend_usd: 0,
    n_completed: allTrials.length,
    arms: armSummaries,
    trials: allTrials,
  }, null, 2) + '\n',
)
console.log('=== TRIAL A-OVERMIND SUMMARY ===')
for (const a of armSummaries) {
  if (!a.n_tasks) continue
  console.log(
    `${a.id.padEnd(26)} pass=${a.first_try_passes}/${a.n_tasks} (${String(a.pass_rate_pct).padStart(5)}%) ` +
      `cost=$${a.mean_dollar_equiv_usd.toFixed(4)} (${a.cost_delta_vs_baseline_pct >= 0 ? '+' : ''}${a.cost_delta_vs_baseline_pct}%) ` +
      `ftok=${a.mean_frontier_tokens} (${a.frontier_tok_delta_pct >= 0 ? '+' : ''}${a.frontier_tok_delta_pct}%) time=${a.mean_duration_sec}s`,
  )
}
