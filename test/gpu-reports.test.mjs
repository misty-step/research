import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { goPuzzles, goPuzzles2, goPuzzles5, tasteCritic, tasteCritic2 } from '../sources/export-ledgers.mjs'
import { detailPayloads, listPayload } from '../src/data/api.mjs'
import { experiments } from '../src/data/experiments.mjs'
import { renderExperiment } from '../src/templates/experiments.mjs'

const json = (p) => JSON.parse(readFileSync(new URL('../' + p, import.meta.url)))
const metrics = json('sources/taste-critic-stage1/stage1_metrics.json')
const stats = json('sources/moku-katago-puzzles/moku_stats.json')
const find = (slug) => experiments.find((e) => e.slug === slug)
const text = (slug) => renderExperiment(find(slug)).replace(/<pre[\s\S]*?<\/pre>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const benchmarks = { a: metrics.benchmark_a_stage0_9arena, b: metrics.benchmark_b_expanded_10arena }

test('committed ledgers are exactly what the exporter builds from the sources', () => {
  assert.deepEqual(find('taste-critic-stage1'), JSON.parse(JSON.stringify(tasteCritic())))
  assert.deepEqual(find('moku-katago-puzzles'), JSON.parse(JSON.stringify(goPuzzles())))
})

test('the API carries every critic score from the source file', () => {
  const arms = listPayload().experiments.find((e) => e.slug === 'taste-critic-stage1').arms
  for (const [id, b] of Object.entries(benchmarks)) {
    assert.deepEqual(arms.map((a) => a.model).sort(), Object.keys(b.bradley_terry_loao).sort())
    for (const arm of arms) {
      const v = b.bradley_terry_loao[arm.model]
      const near = (key, want) => assert.ok(Math.abs(arm.metrics[`${id}_${key}`] - want) < 1e-9, `${arm.model} ${id}_${key}`)
      near('pairs', v.n_correct)
      near('micro', v.pair_acc_micro * 100)
      near('macro', v.pair_acc_macro_arena * 100)
      near('log_loss', v.pair_log_loss)
      near('lever2', v.per_arena.lever_2_manaburn.acc * 100)
    }
  }
  assert.deepEqual(detailPayloads()['taste-critic-stage1'].details.benchmarks.b.variants, benchmarks.b.bradley_terry_loao)
})

test('what the critic report says about the scores is true of the source file', () => {
  const page = text('taste-critic-stage1')
  for (const [id, b] of Object.entries(benchmarks)) {
    const all = Object.values(b.bradley_terry_loao)
    const adapter = b.bradley_terry_loao.stage1c_gpu_adapter
    assert.ok(all.every((v) => v === adapter || (v.n_correct > adapter.n_correct && v.pair_acc_macro_arena > adapter.pair_acc_macro_arena && v.pair_log_loss < adapter.pair_log_loss)), `${id}: adapter is last`)
    const perfect = Object.entries(b.bradley_terry_loao).filter(([, v]) => v.per_arena.lever_2_manaburn.acc === 1).map(([k]) => k)
    assert.deepEqual(perfect.sort(), ['stage1a_openclip', 'stage1a_siglip2', 'stage1a_vision_ens'])
    assert.deepEqual(Object.keys(b.bradley_terry_loao).filter((k) => !b.bradley_terry_loao[k].grid).sort(), ['stage1b_late_fusion_50_50', 'stage1c_gpu_adapter'], 'six of eight list a tuning search')
    // "Tuned on the same pairs": the chosen strength is the best round average in the search.
    for (const v of all) if (v.grid) assert.equal(v.pair_acc_macro_arena, Math.max(...v.grid.map((g) => g.pair_acc_macro_arena)))
    for (const v of all) {
      assert.ok(page.includes((v.pair_acc_micro * 100).toFixed(2) + '%') && page.includes((v.pair_acc_macro_arena * 100).toFixed(2) + '%') && page.includes(v.pair_log_loss.toFixed(4)))
    }
  }
  // All eight versions: every added pair right, at the log-loss of a 50/50 guess.
  for (const v of Object.values(benchmarks.b.bradley_terry_loao)) {
    assert.equal(v.per_arena.wave2_lean_arena.acc, 1)
    assert.equal(v.per_arena.wave2_lean_arena.log_loss, Number(Math.LN2.toFixed(4)))
  }
  assert.match(page, /lead by 5\.98 points \(82\.15% against 76\.17%\)\. That lead rests on 2 extra pairs, in Blitz 1 and LEVER-2\. In Wave 1, the largest round, they got 5 fewer right/)
  assert.match(page, /50\/50 blend got 82 right and the earlier critic 79/)
})

test('the Go report and API match the stats file, and the example is a legal position', () => {
  const e = find('moku-katago-puzzles')
  const record = listPayload().experiments.find((r) => r.slug === e.slug)
  assert.deepEqual(record.summary, stats)
  assert.deepEqual(record.arms.map((a) => [a.label, a.metrics.puzzles]), [['10k', 208], ['5k', 9], ['1k', 2], ['3d+', 2]])
  for (const group of ['by_board_size', 'by_rank_tier', 'by_tactical_tag', 'by_source'])
    assert.equal(Object.values(stats[group]).reduce((a, b) => a + b, 0), stats.count, group)
  const page = text(e.slug)
  for (const n of ['54.06', '84.73', '2.89', '338 positions checked, 117 thrown out', '1,603.7 seconds']) assert.ok(page.includes(n), n)
  const { puzzle: p } = e.puzzle_bank.example
  const stones = p.initial_stones.map(([, move]) => move)
  assert.equal(new Set(stones).size, stones.length)
  for (const move of [p.solution_move, ...p.traps.map((t) => t.move)]) assert.ok(!stones.includes(move), move)
  assert.ok(p.traps[0].policy > p.solution_policy && p.traps[0].fooled_low_visit_at, 'the quick look preferred the first trap')
})

const metrics2 = json('sources/taste-critic-stage2/stage2_metrics.json')
const stats2 = json('sources/moku-katago-puzzles-v2/moku_stats_v2.json')
const stage2 = { a: metrics2.benchmark_a_stage0_9arena, b: metrics2.benchmark_b_expanded_10arena }

test('the second pair of ledgers is exactly what the exporter builds, with source tables verbatim', () => {
  assert.deepEqual(find('taste-critic-stage2'), JSON.parse(JSON.stringify(tasteCritic2())))
  assert.deepEqual(find('moku-katago-puzzles-v2'), JSON.parse(JSON.stringify(goPuzzles2())))
  const { benchmarks: b } = detailPayloads()['taste-critic-stage2'].details
  for (const id of ['a', 'b']) {
    assert.deepEqual(b[id].variants, stage2[id].bradley_terry_loao)
    assert.deepEqual(b[id].pass_kill, stage2[id].pass_kill_loao)
  }
  assert.deepEqual(listPayload().experiments.find((e) => e.slug === 'moku-katago-puzzles-v2').summary, stats2)
})

test('the Stage 2 report shows every score, and its claims hold in the source file', () => {
  const page = text('taste-critic-stage2')
  for (const b of Object.values(stage2)) {
    for (const v of Object.values(b.bradley_terry_loao)) {
      assert.ok(page.includes(`${(v.pair_acc_micro * 100).toFixed(2)}% ${v.n_correct}/${v.n_total}`))
      assert.ok(page.includes((v.pair_acc_macro_arena * 100).toFixed(2) + '%') && page.includes(v.ece_raw.toFixed(4)))
      if (v.brier_iso) assert.ok(page.includes(`${v.pair_log_loss_iso.toFixed(4)} ${v.brier_iso.toFixed(4)}`))
    }
    for (const v of Object.values(b.pass_kill_loao)) assert.ok(page.includes(v.roc_auc.toFixed(4)) && page.includes(v.acc.toFixed(4)))
    const valid = Object.entries(b.pass_kill_loao).filter(([k]) => !k.startsWith('stage2_pk_late')).map(([, v]) => v.roc_auc)
    assert.equal(b.pass_kill_loao.stage2_triple_dom_joint.roc_auc, Math.max(...valid))
    const raw = Object.values(b.bradley_terry_loao).map((v) => v.ece_raw)
    assert.equal(b.bradley_terry_loao.stage2_triple_vision.ece_raw, Math.min(...raw))
    assert.ok(b.bradley_terry_loao.stage2_triple_vision.ece_temp > b.bradley_terry_loao.stage2_triple_vision.ece_raw)
    for (const k of ['joint', 'weighted']) {
      const v = b.bradley_terry_loao['stage2_triple_dom_' + k]
      assert.ok(v.ece_temp < v.ece_raw && v.ece_iso < v.ece_raw)
    }
  }
  for (const v of Object.values(stage2.b.bradley_terry_loao)) {
    assert.equal(v.per_arena.wave2_lean_arena.acc, 1)
    assert.equal(v.per_arena.wave2_lean_arena.log_loss, Number(Math.LN2.toFixed(4)))
  }
  assert.match(page, /best version has 84 of 93 and the earlier critic 79/)
  assert.match(page, /got 57 and 58 right against 52\. On the other 35 pairs they got 26 and 24, against 25/)
  assert.match(page, /eval_pk_late_fusion , has a known indexing bug/)
})

test('the second Go report matches its stats file and says what it cannot explain', () => {
  for (const g of ['by_board_size', 'by_rank_tier', 'by_tactical_tag', 'by_source', 'by_gate_type'])
    assert.equal(Object.values(stats2[g]).reduce((a, b) => a + b, 0), stats2.total_count, g)
  const page = text('moku-katago-puzzles-v2')
  const e = find('moku-katago-puzzles-v2')
  assert.deepEqual(e.series.map((r) => [r.label, r.puzzles]), [['25k', 115], ['15k', 136], ['10k', 138], ['5k', 57], ['1k', 24], ['3d+', 5]])
  assert.deepEqual(e.puzzle_bank.older_puzzles.by_board_size, stats.by_board_size)
  for (const n of ['0.4899', '6.97', '2.92', '2.94', '−0.0167', '1,218.8 seconds', '7.839', stats2.katago_binary, stats2.model]) assert.ok(page.includes(n), n)
  for (const n of [...Object.values(stats2.by_tactical_tag), ...Object.values(stats2.reject_stats), 444, 31]) assert.ok(page.includes(` ${n} `), String(n))
  assert.match(page, /208 of the same 221 puzzles at 10k\. This file puts 45 there and 153 in two easier grades/)
  assert.match(page, /was running separately when this was published and is not counted here/)
})

test('the fifth-batch report matches its stats file and keeps 1,044 and 1,061 apart', () => {
  const s = json('sources/moku-katago-puzzles-v5/moku_stats_v5.json')
  const e = find('moku-katago-puzzles-v5')
  assert.deepEqual(e, JSON.parse(JSON.stringify(goPuzzles5())))
  assert.deepEqual(listPayload().experiments.find((r) => r.slug === e.slug).summary, s)
  for (const g of ['by_board_size', 'by_rank_tier', 'by_tactical_tag', 'by_gate_type'])
    assert.equal(Object.values(s[g]).reduce((a, b) => a + b, 0), s.total_count, g)
  assert.equal(s.v4_imported_count + s.v5_new_count, s.total_count)
  for (const [size, grades] of Object.entries(s.rank_x_board_size))
    assert.equal(Object.values(grades).reduce((a, b) => a + b, 0), s.by_board_size[size])
  assert.deepEqual(e.series.map((r) => r.puzzles), [221, 475, 1044])
  assert.equal(e.puzzle_bank.total_with_beginner, 1061)
  const page = text(e.slug)
  assert.match(page, /1,044 passed KataGo’s strict checks \+ 17 easier beginner puzzles, checked separately = 1,061/)
  for (const n of ['Not in the live app yet', '6.29', '1,087.1 seconds', '136.0', '0.3461', '8.9', '2.94', '−0.017']) assert.ok(page.includes(n), n)
  for (const n of [...Object.values(s.by_tactical_tag), ...Object.values(s.by_rank_tier), ...Object.values(s.by_board_size), 53, 55]) assert.ok(page.includes(` ${n} `), String(n))
})
