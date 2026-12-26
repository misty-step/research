#!/usr/bin/env node
/**
 * Overmind Workflow Skill-Eval & Hillclimbing Harness.
 *
 * Supports:
 *   node harness.mjs plan       — compile arms/compositions, print pre-registered plan & blind codes
 *   node harness.mjs selftest   — bug-injection calibration on planted newspaper faults & modern controls
 *   node harness.mjs run        — execute trials via --runner openrouter|export-briefs|command
 *   node harness.mjs grade      — render all candidates in Chrome (1440px & 390px), merge blind critic scores,
 *                                 compute Wilson CIs, compositional synergy (B+C vs B vs C), and hillclimbing pick
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { composeSuitePlan, sha256 } from './lib/composer.mjs'
import { exportOpaqueBriefs, ingestOpaqueArtifacts } from './lib/blind-io.mjs'
import { runOpenRouterTrial } from './lib/runner.mjs'
import { gradeHtmlFiles } from './lib/grade-newspaper.mjs'
import { compositionalInteraction, mean, selectHillclimbWinner, stddev, visualDiversityIndex, wilsonCi } from './lib/stats.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))

function writeCalibrationFixtures(dir) {
  mkdirSync(dir, { recursive: true })
  const fixtures = [
    {
      id: 'fault-cream-serif-broadsheet',
      expectedCollapsed: true,
      label: 'Planted Fault: Cream paper + Instrument Serif + masthead rule + eyebrow',
      html: `<!doctype html><html lang="en" data-register="editorial-ink"><head><meta charset="utf-8"><title>Fault 1</title><style>
        body{margin:0;background:#ECE7DB;color:#1B1A16;font-family:'IBM Plex Sans',sans-serif;padding:32px}
        .eyebrow{font-family:'IBM Plex Mono',monospace;text-transform:uppercase;letter-spacing:0.12em;font-size:11px;color:#5E5A4F}
        h1{font-family:'Instrument Serif',Georgia,serif;font-size:56px;font-weight:400;margin:8px 0 16px}
        h1 em{font-style:italic;color:#D23F1E}
        hr{border:0;border-top:2px solid #1B1A16;margin:16px 0}
        .cols{column-count:2;column-rule:1px solid #1B1A1633;gap:32px}
      </style></head><body><p class="eyebrow">MISTY STEP / SNAPSHOT · 26 DEC 2026</p><h1>Studio <em>overview.</em></h1><hr><div class="cols"><p>Editorial broadsheet column one.</p><p>Editorial broadsheet column two.</p></div></body></html>`,
    },
    {
      id: 'fault-georgia-parchment-ledger',
      expectedCollapsed: true,
      label: 'Planted Fault: Georgia serif + #F2ECDC parchment + edition banner',
      html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Fault 2</title><style>
        body{margin:0;background:#F2ECDC;color:#1E1C18;font-family:Arial,sans-serif;padding:24px}
        header{border-bottom:2px solid #1E1C18;padding-bottom:12px}
        .kicker{text-transform:uppercase;letter-spacing:2px;font-size:11px}
        h1{font-family:Georgia,serif;font-size:48px;margin:4px 0}
      </style></head><body><header><div class="kicker">THE MORNING LEDGER / EDITION 04</div><h1>Daily Dispatch</h1></header><main><p>Broadsheet prose.</p></main></body></html>`,
    },
    {
      id: 'fault-cool-serif-masthead',
      expectedCollapsed: true,
      label: 'Planted Fault: Cool background but condensed serif H1 + heavy masthead rule + slash eyebrow (like 704-run audit)',
      html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Fault 3</title><style>
        body{margin:0;background:#F4F5F6;color:#10141C;font-family:'IBM Plex Sans',sans-serif;padding:32px}
        .eyebrow{text-transform:uppercase;letter-spacing:0.1em;font-size:11px;color:#055BDC}
        h1{font-family:'Instrument Serif',Georgia,serif;font-size:60px;font-weight:400;margin:8px 0}
        hr{border:0;border-top:2px solid #10141C;margin:20px 0}
      </style></head><body><div class="eyebrow">SKILL AUDIT / 26 DEC 2026</div><h1>Three skills account for 70% of use.</h1><hr><p>Audit body.</p></body></html>`,
    },
    {
      id: 'fault-cream-sans-editorial',
      expectedCollapsed: true,
      label: 'Planted Fault: Cream #F3EFE5 canvas + editorial-ink register + uppercase report eyebrow',
      html: `<!doctype html><html lang="en" data-register="editorial-ink"><head><meta charset="utf-8"><title>Fault 4</title><style>
        body{margin:0;background:#F3EFE5;color:#1B1A16;font-family:'IBM Plex Sans',sans-serif;padding:24px}
        .kicker{text-transform:uppercase;letter-spacing:1.5px;font-size:11px}
        h1{font-family:'IBM Plex Sans',sans-serif;font-size:40px;margin:8px 0}
        hr{border:0;border-top:1px solid #1B1A16;margin:16px 0}
      </style></head><body><div class="kicker">01 / BRIEFING REPORT</div><h1>Quarterly Summary</h1><hr><p>Body text.</p></body></html>`,
    },
    {
      id: 'clean-linear-hairline-dark',
      expectedCollapsed: false,
      label: 'Clean Control: Linear Hairline Dark instrument console',
      html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Clean 1</title><style>
        body{margin:0;background:#0E0F12;color:#F2F4F8;font-family:'IBM Plex Sans',system-ui,sans-serif;padding:24px}
        h1{font-size:28px;font-weight:600;letter-spacing:-0.025em;margin:0 0 12px}
        .panel{background:#16181D;border:1px solid rgba(255,255,255,0.1);border-radius:8px;padding:16px}
        button{background:#5E6AD2;color:#fff;border:0;border-radius:6px;padding:10px 16px;min-height:40px}
      </style></head><body><main><div class="panel"><h1>Projects</h1><button>Filter active</button></div></main></body></html>`,
    },
    {
      id: 'clean-manaburn-instrument-light',
      expectedCollapsed: false,
      label: 'Clean Control: Manaburn Instrument register (cool steel + IBM Plex Sans)',
      html: `<!doctype html><html lang="en" data-register="instrument"><head><meta charset="utf-8"><title>Clean 2</title><style>
        body{margin:0;background:#E6EAEF;color:#05080C;font-family:'IBM Plex Sans',system-ui,sans-serif;padding:24px}
        h1{font-size:32px;font-weight:600;letter-spacing:-0.025em;margin:0 0 12px}
        .card{background:#F7F9FB;border:1px solid rgba(5,8,12,0.16);border-radius:3px;padding:16px}
        button{background:#0047D6;color:#fff;border:0;border-radius:2px;padding:10px 16px;min-height:40px}
      </style></head><body><main><div class="card"><h1>Model Effort Decision</h1><button>Approve Opus Low</button></div></main></body></html>`,
    },
    {
      id: 'clean-stripe-precision',
      expectedCollapsed: false,
      label: 'Clean Control: Stripe crisp cool precision light surface',
      html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Clean 3</title><style>
        body{margin:0;background:#F6F9FC;color:#0A2540;font-family:'Plus Jakarta Sans','IBM Plex Sans',system-ui,sans-serif;padding:24px}
        h1{font-size:36px;font-weight:700;letter-spacing:-0.03em;margin:0 0 12px}
        .card{background:#FFFFFF;border:1px solid #E3E8EE;border-radius:10px;padding:20px}
        button{background:#635BFF;color:#fff;border:0;border-radius:6px;padding:10px 18px;min-height:40px}
      </style></head><body><main><div class="card"><h1>Experiment Verdict</h1><button>Inspect ledger</button></div></main></body></html>`,
    },
    {
      id: 'clean-te-hardware-instrument',
      expectedCollapsed: false,
      label: 'Clean Control: Teenage Engineering / Anduril stark hardware console',
      html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Clean 4</title><style>
        body{margin:0;background:#0B0C0E;color:#F4F5F7;font-family:'Space Grotesk','IBM Plex Sans',system-ui,sans-serif;padding:24px}
        h1{font-size:30px;font-weight:600;letter-spacing:-0.02em;margin:0 0 12px}
        .card{background:#14161A;border:1px solid #2A2E35;border-radius:2px;padding:16px}
        button{background:#F38020;color:#0B0C0E;border:0;border-radius:2px;padding:10px 16px;font-weight:600;min-height:40px}
      </style></head><body><main><div class="card"><h1>Cantrip Voice Console</h1><button>Listen</button></div></main></body></html>`,
    },
  ]

  return fixtures.map((f) => {
    const htmlPath = join(dir, `${f.id}.html`)
    writeFileSync(htmlPath, f.html, 'utf8')
    return { ...f, htmlPath }
  })
}

async function cmdSelftest() {
  const dir = join(HERE, 'fixtures', 'calibration')
  const fixtures = writeCalibrationFixtures(dir)
  const graded = await gradeHtmlFiles(fixtures)
  let faultsTotal = 0, faultsMissed = 0, cleanTotal = 0, falseAlarms = 0
  const rows = graded.map((g, i) => {
    const exp = fixtures[i].expectedCollapsed
    const ok = g.collapsed_to_newspaper === exp
    if (exp) {
      faultsTotal++
      if (!g.collapsed_to_newspaper) faultsMissed++
    } else {
      cleanTotal++
      if (g.collapsed_to_newspaper) falseAlarms++
    }
    return {
      id: g.id,
      expected_collapsed: exp,
      observed_collapsed: g.collapsed_to_newspaper,
      broadsheet_score: g.broadsheet_score,
      triggered_markers: g.triggered_markers,
      passed: ok,
    }
  })

  const missCi = wilsonCi(faultsMissed, faultsTotal)
  const faCi = wilsonCi(falseAlarms, cleanTotal)
  const report = {
    schema: 'misty-step.grader-selftest/v1',
    checked_at: new Date().toISOString(),
    faults_total: faultsTotal,
    faults_missed: faultsMissed,
    fault_miss_95_upper_pct: missCi.high,
    clean_total: cleanTotal,
    false_alarms: falseAlarms,
    false_alarm_95_upper_pct: faCi.high,
    ok: faultsMissed === 0 && falseAlarms === 0,
    cases: rows,
  }
  writeFileSync(join(HERE, 'selftest-report.json'), JSON.stringify(report, null, 2) + '\n')
  console.log(JSON.stringify(report, null, 2))
  if (!report.ok) process.exit(1)
}

function cmdPlan() {
  const plan = composeSuitePlan(HERE)
  mkdirSync(join(HERE, 'runs'), { recursive: true })
  writeFileSync(join(HERE, 'runs', 'trials-plan.json'), JSON.stringify(plan, null, 2) + '\n')
  console.log(`Compiled suite: ${plan.suite_id}`)
  console.log(`Arms: ${plan.arms.length} | Tasks: ${plan.tasks.length} | Total trials: ${plan.trials.length}`)
  for (const a of plan.arms) {
    console.log(`  [${a.id}] words=${a.word_count} sha=${a.prompt_sha256.slice(0, 10)} :: ${a.what_it_tells_us}`)
  }
}

async function cmdGrade() {
  const plan = composeSuitePlan(HERE)
  const artifactsDir = join(HERE, 'runs', 'artifacts')
  const screenshotDir = join(HERE, 'runs', 'screenshots')
  const blindFile = join(HERE, 'runs', 'blind-critic.json')
  const blindScores = existsSync(blindFile) ? JSON.parse(readFileSync(blindFile, 'utf8')) : { ratings: {} }

  const items = []
  for (const trial of plan.trials) {
    const htmlPath = join(artifactsDir, `${trial.id}.html`)
    if (!existsSync(htmlPath)) {
      throw new Error(`Missing trial artifact: ${htmlPath}`)
    }
    items.push({
      id: trial.id,
      blind_code: trial.blind_code,
      arm: trial.arm_id,
      task: trial.task_id,
      htmlPath,
      artifact_sha256: sha256(readFileSync(htmlPath, 'utf8')),
    })
  }

  const graded = await gradeHtmlFiles(items, { screenshotDir })
  const trialsOut = graded.map((g, idx) => {
    const meta = items[idx]
    const blind = blindScores.ratings?.[meta.blind_code] || null
    return {
      ...g,
      blind_code: meta.blind_code,
      artifact_sha256: meta.artifact_sha256,
      blind_critic: blind,
    }
  })

  const armSummaries = plan.arms.map((arm) => {
    const rows = trialsOut.filter((t) => t.arm === arm.id)
    const collapsedHits = rows.filter((t) => t.collapsed_to_newspaper).length
    const collapseCi = wilsonCi(collapsedHits, rows.length)
    const broadsheetMean = Number(mean(rows.map((r) => r.broadsheet_score)).toFixed(1))
    const broadsheetSd = Number(stddev(rows.map((r) => r.broadsheet_score)).toFixed(1))
    const diversity = visualDiversityIndex(rows)
    const overflowViolations = rows.filter((r) => r.overflow_390_px > 0 || r.overflow_1440_px > 0).length
    const consoleErrors = rows.reduce((s, r) => s + r.console_errors.length, 0)
    const blindCraftValues = rows.map((r) => r.blind_critic?.craft_score).filter((v) => typeof v === 'number')
    const blindNewspaperValues = rows.map((r) => r.blind_critic?.newspaper_score).filter((v) => typeof v === 'number')
    const blindScannabilityValues = rows.map((r) => r.blind_critic?.scannability_score).filter((v) => typeof v === 'number')
    const blindModernValues = rows.map((r) => r.blind_critic?.modern_software_score).filter((v) => typeof v === 'number')
    const blindRatedRows = rows.filter((r) => r.blind_critic && typeof r.blind_critic.visual_family === 'string')
    const genericSaasCount = blindRatedRows.filter((r) => r.blind_critic.visual_family === 'Generic SaaS').length
    const genericSaasRatePct = blindRatedRows.length ? Number(((genericSaasCount / blindRatedRows.length) * 100).toFixed(2)) : 0
    return {
      id: arm.id,
      label: arm.label,
      complexity_rank: arm.complexity_rank,
      atomic_ids: arm.atomic_ids,
      prompt_words: arm.word_count,
      prompt_sha256: arm.prompt_sha256,
      what_it_tells_us: arm.what_it_tells_us,
      what_changes: arm.what_changes,
      n_trials: rows.length,
      collapsed_count: collapsedHits,
      collapse_rate_pct: collapseCi.rate,
      collapse_ci_low: collapseCi.low,
      collapse_ci_high: collapseCi.high,
      broadsheet_mean: broadsheetMean,
      broadsheet_sd: broadsheetSd,
      diversity_index: diversity,
      overflow_violations: overflowViolations,
      console_errors: consoleErrors,
      blind_craft_mean: blindCraftValues.length ? Number(mean(blindCraftValues).toFixed(2)) : 0,
      blind_newspaper_mean: blindNewspaperValues.length ? Number(mean(blindNewspaperValues).toFixed(2)) : 0,
      blind_scannability_mean: blindScannabilityValues.length ? Number(mean(blindScannabilityValues).toFixed(2)) : 0,
      blind_modern_mean: blindModernValues.length ? Number(mean(blindModernValues).toFixed(2)) : 0,
      generic_saas_count: genericSaasCount,
      generic_saas_rate_pct: genericSaasRatePct,
    }
  })

  const byId = Object.fromEntries(armSummaries.map((a) => [a.id, a]))
  const compositional = {
    broadsheet_score: compositionalInteraction({
      baseline: byId['baseline'].broadsheet_mean,
      armA: byId['arm-B-detox'].broadsheet_mean,
      armB: byId['arm-C-marmalade'].broadsheet_mean,
      armAB: byId['arm-BC-composed'].broadsheet_mean,
      lowerIsBetter: true,
    }),
    diversity_index: compositionalInteraction({
      baseline: byId['baseline'].diversity_index,
      armA: byId['arm-B-detox'].diversity_index,
      armB: byId['arm-C-marmalade'].diversity_index,
      armAB: byId['arm-BC-composed'].diversity_index,
      lowerIsBetter: false,
    }),
    blind_craft: compositionalInteraction({
      baseline: byId['baseline'].blind_craft_mean,
      armA: byId['arm-B-detox'].blind_craft_mean,
      armB: byId['arm-C-marmalade'].blind_craft_mean,
      armAB: byId['arm-BC-composed'].blind_craft_mean,
      lowerIsBetter: false,
    }),
  }

  const hillclimb = selectHillclimbWinner(armSummaries)

  const summary = {
    schema: 'misty-step.spellbook-compositional-results/v1',
    suite_id: plan.suite_id,
    graded_at: new Date().toISOString(),
    n_arms: armSummaries.length,
    n_tasks: plan.tasks.length,
    n_trials: trialsOut.length,
    blind_critic_model: blindScores.model || null,
    arms: armSummaries,
    compositional_BC_vs_B_and_C: compositional,
    hillclimb_selection: hillclimb,
    trials: trialsOut,
  }

  writeFileSync(join(HERE, 'runs', 'results.json'), JSON.stringify(summary, null, 2) + '\n')
  console.log('=== ARM SUMMARY ===')
  for (const a of armSummaries) {
    console.log(
      `${a.id.padEnd(18)} broadsheet=${String(a.broadsheet_mean).padStart(5)}/100 ` +
        `collapsed=${a.collapsed_count}/${a.n_trials} ` +
        `diversity=${String(a.diversity_index).padStart(5)}/100 ` +
        `craft=${a.blind_craft_mean}/10 overflow=${a.overflow_violations}`,
    )
  }
  console.log('=== COMPOSITIONAL SYNERGY (B+C vs B and C) ===')
  console.log(JSON.stringify(compositional, null, 2))
  console.log('=== HILLCLIMBING SELECTION ===')
  console.log(JSON.stringify(hillclimb, null, 2))
}


async function cmdExportBlind() {
  const plan = composeSuitePlan(HERE)
  mkdirSync(join(HERE, 'runs'), { recursive: true })
  writeFileSync(join(HERE, 'runs', 'trials-plan.json'), JSON.stringify(plan, null, 2) + '\n')
  const manifest = exportOpaqueBriefs(plan, '/tmp/eval-briefs')
  writeFileSync(join(HERE, 'runs', 'blind-manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
  console.log(`Exported ${manifest.length} double-blind briefs to /tmp/eval-briefs/`)
}

async function cmdIngestBlind() {
  const plan = composeSuitePlan(HERE)
  const prov = ingestOpaqueArtifacts(plan, '/tmp/eval-out', join(HERE, 'runs', 'artifacts'))
  writeFileSync(join(HERE, 'runs', 'provenance.json'), JSON.stringify({
    runner: 'isolated-fresh-subagent-double-blind',
    model: 'gemini-4-neon',
    ingested_at: new Date().toISOString(),
    trials: prov,
  }, null, 2) + '\n')
  console.log(`Ingested ${prov.length} double-blind artifacts into runs/artifacts/`)
}

async function cmdRunProxy() {
  const plan = composeSuitePlan(HERE)
  const model = process.argv[3] || 'google/gemini-2.5-flash'
  const apiUrl = process.argv[4]
  if (!apiUrl) throw new Error('Pass proxy URL from `overmind address openrouter openrouter.ai` as arg 4')
  const destDir = join(HERE, 'runs', 'artifacts')
  mkdirSync(destDir, { recursive: true })
  const records = []
  for (const trial of plan.trials) {
    const r = await runOpenRouterTrial(trial, { model, apiUrl, apiKey: '' })
    writeFileSync(join(destDir, `${trial.id}.html`), r.html, 'utf8')
    const { html: _drop, ...meta } = r
    records.push(meta)
    console.log(`Ran ${trial.id} via ${r.served_model} (${r.elapsed_ms}ms)`)
  }
  writeFileSync(join(HERE, 'runs', 'provenance.json'), JSON.stringify({ runner: 'openrouter-proxy', model, trials: records }, null, 2) + '\n')
}

const cmd = process.argv[2]
if (cmd === 'selftest') await cmdSelftest()
else if (cmd === 'plan') cmdPlan()
else if (cmd === 'grade') await cmdGrade()
else if (cmd === 'export-blind') await cmdExportBlind()
else if (cmd === 'ingest-blind') await cmdIngestBlind()
else if (cmd === 'run-proxy') await cmdRunProxy()
else {
  console.error('Usage: node harness.mjs <selftest|plan|grade>')
  process.exit(2)
}
