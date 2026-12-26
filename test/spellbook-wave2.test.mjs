import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { selectHillclimbWinner } from '../evals/spellbook-compositional/lib/stats.mjs'

const W2 = join(process.cwd(), 'evals', 'spellbook-wave2')
const readJson = (rel) => JSON.parse(readFileSync(join(W2, rel), 'utf8'))

test('Fix 0: Generic SaaS penalty flips Wave 1 ranking so Marmalade beats Ban-Only', () => {
  const rescore = readJson('results/wave1-generic-saas-fix.json')
  assert.equal(rescore.v1_naive_winner, 'arm-A-ban-only')
  assert.equal(rescore.v2_generic_saas_only_winner, 'arm-C-marmalade')
  assert.equal(rescore.v2_full_winner, 'arm-C-marmalade')

  // Recompute directly from stats.mjs to guarantee formula parity
  const recomputed = selectHillclimbWinner(rescore.arms, { genericSaasPenaltyWeight: 0.30, unslopPenaltyWeight: 0 })
  assert.equal(recomputed.winner, 'arm-C-marmalade')
  const marm = recomputed.rankings.find((r) => r.id === 'arm-C-marmalade')
  const ban = recomputed.rankings.find((r) => r.id === 'arm-A-ban-only')
  assert.ok(marm.composite - ban.composite > 16, 'Marmalade should lead Ban-Only by >16 pts')
})

test('Trial A: 16 live multi-file runs completed with Stencil Prewalk & Helium Pre-Index cost reductions', () => {
  const a = readJson('trial-a-prewalk-codegraph/runs/results.json')
  assert.equal(a.n_completed, 16)
  assert.equal(a.trials.length, 16)
  const byId = Object.fromEntries(a.arms.map((x) => [x.id, x]))
  assert.equal(byId['A3-stencil-prewalk'].first_try_passes, 3)
  assert.ok(byId['A3-stencil-prewalk'].cost_delta_vs_baseline_pct < -35)
  assert.ok(byId['A1-cheap-llm-preindex'].cost_delta_vs_baseline_pct < -20)
  assert.ok(byId['A2-hybrid-codegraph'].cost_delta_vs_baseline_pct > 0)
})

test('Trial B: 16 isolated builds + 26 Decision-2 vision calls + blind critic pick Marmalade + Unslop #1', () => {
  const b = readJson('trial-b-unslop-marmalade/runs/results.json')
  const d2 = readJson('trial-b-unslop-marmalade/runs/decision2-vision.json')
  assert.equal(b.n_trials, 16)
  assert.equal(b.hillclimb_v2.winner, 'B3-marmalade-unslop')
  const byId = Object.fromEntries(b.arms.map((x) => [x.id, x]))
  assert.equal(byId['B3-marmalade-unslop'].unslop_defect_score, 0)
  assert.equal(byId['B2-unslop-only'].unslop_defect_score, 0)
  assert.ok(byId['B1-marmalade-only'].unslop_defect_score > 30)
  assert.ok(byId['B3-marmalade-unslop'].diversity_index > 60)
  assert.equal(d2.total_image_calls, 26)
  assert.equal(d2.all_zero_output_tokens, true)
  assert.ok(d2.total_cost_usd < 0.05)
  assert.equal(d2.calibration_newspaper.correct, 10)
})

test('Trial C: 32 runs across 2 models prove rare safeguards hit 100% trap catch and cut tokens', () => {
  const neon = readJson('trial-c-critique-safeguards/runs/results.json')
  const hel = readJson('trial-c-critique-safeguards/runs-helium/results.json')
  assert.equal(neon.trials.length, 16)
  assert.equal(hel.trials.length, 16)
  for (const res of [neon, hel]) {
    const byId = Object.fromEntries(res.arms.map((x) => [x.id, x]))
    assert.equal(byId['C2-safeguard-only'].traps_caught, 16)
    assert.equal(byId['C3-composed'].traps_caught, 16)
    assert.equal(byId['C0-baseline'].traps_caught, 15)
    assert.equal(byId['C1-oneliner-only'].traps_caught, 15)
    assert.ok(byId['C2-safeguard-only'].output_token_overhead_pct < -15)
    assert.ok(byId['C1-oneliner-only'].output_token_overhead_pct > 0)
  }
})

test('Wave 2 verdicts & standalone report pass zero-newspaper, 0px overflow, 0-defect self-lint', () => {
  const v = readJson('verdicts.json')
  const lint = readJson('results/report-self-lint.json')
  assert.equal(v.total_live_runs, 79)
  assert.equal(v.ranked_verdicts.length, 8)
  assert.equal(lint.matrix.length, 4)
  for (const m of lint.matrix) {
    assert.equal(m.metrics.broadsheetScore, 0, `${m.id} broadsheet`)
    assert.equal(m.metrics.overflowPx, 0, `${m.id} overflow`)
    assert.equal(m.metrics.errors, 0, `${m.id} DOM errors`)
    assert.equal(m.metrics.warnings, 0, `${m.id} DOM warnings`)
    assert.equal(m.consoleErrors.length, 0, `${m.id} console errors`)
  }
})

test('Trial A-Overmind: 15 live Go runs on 764-file Overmind confirm Stencil Prewalk (-59.6%) & A2b hillclimb (-13.8%)', () => {
  const om = readJson('trial-a-overmind/runs/results.json')
  assert.equal(om.n_completed, 15)
  assert.equal(om.trials.length, 15)
  const byId = Object.fromEntries(om.arms.map((x) => [x.id, x]))
  assert.ok(byId['A3-stencil-prewalk'].cost_delta_vs_baseline_pct < -50)
  assert.ok(byId['A2b-tight-sig-codegraph'].cost_delta_vs_baseline_pct < -10)
  assert.ok(byId['A2b-tight-sig-codegraph'].mean_dollar_equiv_usd < byId['A2-raw-codegraph'].mean_dollar_equiv_usd)
})
