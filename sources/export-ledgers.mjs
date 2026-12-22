/**
 * Builds the Taste Critic and Go puzzle ledgers from the committed result files beside this script.
 * Run `node sources/export-ledgers.mjs` after changing either source; a test fails if a ledger drifts.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)))
const RESEARCH = 'https://github.com/misty-step/research/blob/2a95964'
const RESEARCH_2 = 'https://github.com/misty-step/research/blob/fa60400'
const MOKU = 'https://github.com/misty-step/moku/blob/240af0e05e98784098d9f36a5798ebd8dd0d265c'
const RESEARCH_5 = 'https://github.com/misty-step/research/blob/c0d64ec'
const MOKU_V5 = 'https://github.com/misty-step/moku/blob/bae443fbee'
const pct = (fraction) => Number((fraction * 100).toFixed(2))

const VARIANTS = {
  stage0_control: ['Earlier critic', 'The version we had before, without image models'],
  stage1a_vision_ens: ['Both image models', 'SigLIP 2 and OpenCLIP together'],
  stage1a_siglip2: ['SigLIP 2 only', 'One image model'],
  stage1a_openclip: ['OpenCLIP only', 'The other image model'],
  stage1b_late_fusion_50_50: ['50/50 blend', 'Averages the earlier critic with the image models'],
  stage1b_multimodal_joint: ['Joint model', 'One model trained on both kinds of input'],
  stage1b_multimodal_dom_heavy: ['Joint, page-heavy', 'The joint model, leaning on page structure'],
  stage1c_gpu_adapter: ['Trained adapter', 'A small network trained on the image features'],
}
const ROUNDS = {
  blitz_1_manaburn: 'Blitz 1',
  blitz_7_sound: 'Blitz 7',
  lever_1_overmind: 'LEVER-1',
  lever_2_manaburn: 'LEVER-2',
  lever_3_spellbook: 'LEVER-3',
  lever_4_supercortex: 'LEVER-4',
  report_craft: 'Report craft',
  spellbook_r3_pair: 'Spellbook round 3',
  wave1_track_a: 'Wave 1',
  wave2_lean_arena: 'Wave 2',
}

export function tasteCritic() {
  const src = read('taste-critic-stage1/stage1_metrics.json')
  const files = { a: src.benchmark_a_stage0_9arena, b: src.benchmark_b_expanded_10arena }
  const right = (round) => Math.round(round.acc * round.n_pairs)

  const benchmarks = Object.fromEntries(
    Object.entries(files).map(([id, b]) => [
      id,
      {
        name: b.name,
        rounds: b.n_arenas,
        designs: b.n_labeled_specimens,
        pairs: b.n_pairs,
        // Source numbers, verbatim, keyed by the names in the source file.
        variants: b.bradley_terry_loao,
      },
    ]),
  )
  const measures = (id) => {
    const { pairs } = benchmarks[id]
    const B = `Benchmark ${id.toUpperCase()}`
    return {
      [`${id}_pairs`]: { label: `${B}: winners picked, out of ${pairs} pairs`, short: 'Pairs', unit: '', digits: 0, style: 'bar', total: pairs },
      [`${id}_micro`]: { label: `${B}: share of all pairs right (micro)`, short: 'Micro', unit: '%', digits: 2, style: 'bar' },
      [`${id}_macro`]: { label: `${B}: average across rounds (macro)`, short: 'Round avg.', unit: '%', digits: 2, style: 'bar' },
      [`${id}_log_loss`]: { label: `${B}: log-loss, lower is better`, short: 'Log-loss', unit: '', digits: 4, style: 'bar' },
      [`${id}_lever2_pairs`]: { label: `${B}: LEVER-2, a two-pair round`, short: 'LEVER-2', unit: '', digits: 0, style: 'bar', total: 2 },
      [`${id}_lever2`]: { label: `${B}: LEVER-2 accuracy`, short: 'LEVER-2 %', unit: '%', digits: 1, style: 'bar' },
    }
  }
  const series = Object.entries(VARIANTS).map(([key, [label]]) => ({
    label,
    model: key,
    ...(key === 'stage0_control' ? { highlight: true } : {}),
    ...Object.fromEntries(
      Object.entries(files).flatMap(([id, b]) => {
        const v = b.bradley_terry_loao[key]
        const lever = v.per_arena.lever_2_manaburn
        return [
          [`${id}_pairs`, v.n_correct],
          [`${id}_micro`, pct(v.pair_acc_micro)],
          [`${id}_macro`, pct(v.pair_acc_macro_arena)],
          [`${id}_log_loss`, v.pair_log_loss],
          [`${id}_lever2_pairs`, right(lever)],
          [`${id}_lever2`, pct(lever.acc)],
        ]
      }),
    ),
    b_pairs_without_added: rightWithoutAdded(files.b.bradley_terry_loao[key], right),
  }))
  const r = src.receipt
  const c = r.capture_stats
  return {
    slug: 'taste-critic-stage1',
    title: 'Can image models predict which design wins?',
    date: '2026-12-22',
    hypothesis: 'Adding image models helps a critic pick the winner of past design comparisons more often.',
    verdict: 'Inconclusive',
    takeaway: 'Image features helped on some rounds and hurt on others. No version clearly beat the earlier critic.',
    sample_size: benchmarks.b.pairs,
    sample_unit: `design pairs, ${benchmarks.a.pairs} in Benchmark A`,
    controls: [
      'Every version was scored on the same pairs within each benchmark.',
      'Each round was predicted by a model that had not trained on that round.',
      'The earlier critic was refitted and scored the same way.',
    ],
    method: [
      'Each critic scores two designs and predicts which one won. The score is fitted with a Bradley-Terry model, which turns wins and losses into strengths.',
      `Benchmark A has ${benchmarks.a.designs} designs, ${benchmarks.a.rounds} rounds and ${benchmarks.a.pairs} pairs. Benchmark B adds one round of ${src.wave2_included_ids.length} designs and ${src.wave2_pairs_count} pairs.`,
      'Fitting strength was chosen by round average on the same pairs reported here, so scores are somewhat flattering. The adapter and the 50/50 blend list no such search.',
    ],
    metrics: { ...measures('a'), ...measures('b') },
    series,
    trials: [],
    summary: { receipt: r, added_round: { designs: src.wave2_included_ids.length, pairs: src.wave2_pairs_count } },
    taste_critic: { variants: VARIANTS, rounds: ROUNDS, benchmarks },
    receipt: {
      heading: 'The GPU run',
      facts: [
        { label: 'GPU', value: `${r.gpu_name}, ${r.vram_gb} GB memory (${r.peak_vram_allocated_gb} GB used at peak)` },
        { label: 'Number format', value: r.dtype.replace('torch.', ''), mono: true },
        { label: 'Total time', value: `${r.elapsed_sec} seconds, ${c.elapsed_sec.toFixed(1)} of them taking screenshots` },
        { label: 'Screenshots', value: `${c.live_fullres} desktop, ${c.mobile_live} mobile and ${c.wave2_live} from the added round. ${c.failed.length} failed.` },
        { label: 'SigLIP 2', value: r.siglip_model, mono: true, break_all: true },
        { label: 'OpenCLIP', value: r.openclip_model, mono: true, break_all: true },
      ],
    },
    artifact_links: ['/experiments/taste-critic-stage1.json', `${RESEARCH}/sources/taste-critic-stage1/stage1_metrics.json`],
  }
}

/** Pairs right in Benchmark B, leaving out the round it adds to Benchmark A. */
function rightWithoutAdded(variant, right) {
  return Object.entries(variant.per_arena)
    .filter(([round]) => round !== 'wave2_lean_arena')
    .reduce((sum, [, round]) => sum + right(round), 0)
}

export function goPuzzles() {
  const stats = read('moku-katago-puzzles/moku_stats.json')
  const example = read('moku-katago-puzzles/example-puzzle.json')
  const { best_losing, ambiguous_gap_lt_25 } = stats.reject_stats
  const visits = example.gate.hv_visits
  return {
    slug: 'moku-katago-puzzles',
    title: `${stats.count} Go puzzles checked by KataGo`,
    date: '2026-12-22',
    hypothesis: 'KataGo, a strong open-source Go program, can build a puzzle bank where one move is clearly best.',
    verdict: 'Baseline only',
    takeaway: `KataGo approved ${stats.count} puzzles with one clearly best move. By search effort, ${stats.by_rank_tier['10k']} got the easiest grade.`,
    sample_size: stats.count,
    sample_unit: 'puzzles',
    controls: [
      'One KataGo version and one network checked every puzzle.',
      'Every puzzle passed the same three win-chance limits.',
    ],
    method: [
      'Most positions come from KataGo playing itself. Positions were pre-screened for a big swing between the best two moves before the check counted here.',
      `KataGo searched each position ${visits['9x9']} times on 9×9 and 13×13 boards, and ${visits['19x19']} times on 19×19.`,
      'To stay, a puzzle needed a best move with at least a 50% win chance, 25 points clear of the second-best move and 35 points better than passing.',
      'Each listed trap had to cost at least 20 points of win chance.',
      'Grades come from how much search KataGo needed to settle on the answer: 4 looks is 10k, 16 is 5k, 64 is 1k and more is 3d+.',
      'Themes come from simple board rules. For example, “life and death” means the answer sits within three lines of the edge and no earlier rule matched.',
      'The data file calls the two reject reasons best_losing and ambiguous_gap_lt_25.',
    ],
    metrics: {
      puzzles: { label: 'Puzzles by grade, easiest first', short: 'Puzzles', unit: '', digits: 0, style: 'units', total: stats.count },
    },
    series: ['10k', '5k', '1k', '3d+'].map((rank) => ({ label: rank, puzzles: stats.by_rank_tier[rank] })),
    trials: [],
    summary: stats,
    puzzle_bank: { checked: stats.count + best_losing + ambiguous_gap_lt_25, example },
    receipt: {
      heading: 'The GPU run',
      facts: [
        { label: 'Total time', value: `${stats.elapsed_sec.toLocaleString('en-US')} seconds` },
        { label: 'KataGo build', value: stats.katago_binary, mono: true, break_all: true },
        { label: 'Network', value: stats.model, mono: true, break_all: true },
      ],
    },
    artifact_links: [
      '/experiments/moku-katago-puzzles.json',
      `${RESEARCH}/sources/moku-katago-puzzles/moku_stats.json`,
      `${MOKU}/data/puzzles/moku_verified_puzzles.json`,
      `${MOKU}/scripts/generate_moku_puzzles_katago.py`,
    ],
  }
}

// Every version in the Stage 2 file. `chart: true` rows are drawn; the simple averages appear in the tables.
const VARIANTS_2 = {
  stage2_triple_dom_weighted: ['3+page, weighted', 'Three image models and page structure, with the inputs weighted', true],
  stage2_triple_dom_joint: ['3 models + page', 'One model trained on three image models and page structure', true],
  stage0_dom: ['Earlier critic', 'Page structure only, no image models', true],
  dinov2_cls: ['DINOv2, summary', 'DINOv2-Large alone, one summary per screenshot', true],
  dinov2_cls_patch: ['DINOv2, patches', 'DINOv2-Large alone, the summary plus small image patches', true],
  openclip: ['OpenCLIP only', 'One image model', true],
  stage2_triple_vision: ['3 image models', 'DINOv2-Large, SigLIP 2 and OpenCLIP, no page structure', true],
  stage1_dual_vision: ['2 image models', 'SigLIP 2 and OpenCLIP, the pair from our first test', true],
  siglip2: ['SigLIP 2 only', 'One image model', true],
  stage1_late_dom_dual_50_50: ['Average: page, 2 models', 'Half the earlier critic, half the two image models'],
  stage2_late_4way_dom15_logit: ['Average: page counts more', 'Four critics averaged, one of them counting 1.5 times'],
  stage2_late_dom_triple_50_50: ['Average: page, 3 models', 'Half the earlier critic, half the three image models'],
  stage2_late_4way_prob: ['Average of four', 'Four critics averaged equally, by probability'],
  stage2_late_4way_logit: ['Average of four, logit', 'Four critics averaged equally, by log-odds'],
}

export function tasteCritic2() {
  const src = read('taste-critic-stage2/stage2_metrics.json')
  const files = { b: src.benchmark_b_expanded_10arena, a: src.benchmark_a_stage0_9arena }
  const added = files.b.bradley_terry_loao.stage0_dom.per_arena.wave2_lean_arena.n_pairs
  const benchmarks = Object.fromEntries(
    Object.entries(files).map(([id, b]) => [
      id,
      // Source numbers, verbatim, keyed by the names in the source file.
      { name: b.name, rounds: b.n_arenas, designs: b.n_labeled_specimens, pairs: b.n_pairs, variants: b.bradley_terry_loao, pass_kill: b.pass_kill_loao },
    ]),
  )
  const measures = (id) => {
    const { pairs } = benchmarks[id]
    const B = `Benchmark ${id.toUpperCase()}`
    return {
      [`${id}_pairs`]: { label: `${B}: winners picked, out of ${pairs} pairs`, short: 'Pairs', unit: '', digits: 0, style: 'bar', total: pairs },
      [`${id}_micro`]: { label: `${B}: share of all pairs right (micro)`, short: 'Micro', unit: '%', digits: 2, style: 'bar' },
      [`${id}_macro`]: { label: `${B}: average across rounds (macro)`, short: 'Round avg.', unit: '%', digits: 2, style: 'bar' },
      [`${id}_ece_raw`]: { label: `${B}: confidence error before correction (raw ECE), lower is better`, short: 'Confidence error', unit: '', digits: 4, style: 'bar' },
      [`${id}_log_loss_iso`]: { label: `${B}: log-loss after isotonic correction, lower is better`, short: 'Log-loss', unit: '', digits: 4, style: 'bar' },
      [`${id}_brier_iso`]: { label: `${B}: Brier score after isotonic correction, lower is better`, short: 'Brier', unit: '', digits: 4, style: 'bar' },
    }
  }
  const series = Object.entries(VARIANTS_2)
    .filter(([, [, , chart]]) => chart)
    .map(([key, [label]]) => ({
      label,
      model: key,
      ...(key.startsWith('stage2_triple_dom') ? { highlight: true } : {}),
      ...Object.fromEntries(
        Object.entries(files).flatMap(([id, b]) => {
          const v = b.bradley_terry_loao[key]
          return [
            [`${id}_pairs`, v.n_correct],
            [`${id}_micro`, pct(v.pair_acc_micro)],
            [`${id}_macro`, pct(v.pair_acc_macro_arena)],
            [`${id}_ece_raw`, v.ece_raw],
            [`${id}_log_loss_iso`, v.pair_log_loss_iso],
            [`${id}_brier_iso`, v.brier_iso],
          ]
        }),
      ),
    }))
  const best = files.b.bradley_terry_loao.stage2_triple_dom_weighted.n_correct
  const r = src.receipt
  return {
    slug: 'taste-critic-stage2',
    title: 'Does a third image model make a better design critic?',
    date: '2026-12-22',
    hypothesis: 'Adding DINOv2-Large to our two image models and page structure helps the critic pick more past winners.',
    verdict: 'Inconclusive',
    takeaway: `Three image models plus page structure picked ${best} of ${files.b.n_pairs} winners. The earlier critic picked ${files.b.bradley_terry_loao.stage0_dom.n_correct}.`,
    sample_size: files.b.n_pairs,
    sample_unit: `design pairs, ${files.a.n_pairs} in Benchmark A`,
    controls: [
      'Every version was scored on the same pairs within each benchmark.',
      'Each round was predicted by a model that had not trained on that round.',
      'The earlier critic was refitted and scored the same way.',
    ],
    method: [
      'Each critic scores two designs and predicts which one won. The score is fitted with a Bradley-Terry model, which turns wins and losses into strengths.',
      `Benchmark A has ${files.a.n_labeled_specimens} designs, ${files.a.n_arenas} rounds and ${files.a.n_pairs} pairs. Benchmark B adds one round of ${files.b.n_labeled_specimens - files.a.n_labeled_specimens} designs and ${added} pairs.`,
      'A second test asks each critic whether a single design was kept or rejected. It covers every design in the benchmark.',
      'Confidence error is expected calibration error (ECE): the gap between how sure a critic says it is and how often it is right.',
      'Temperature and isotonic correction adjust stated confidence after training. The file does not say which pairs they were fitted on.',
    ],
    metrics: { ...measures('b'), ...measures('a') },
    series,
    trials: [],
    summary: { receipt: r },
    taste_critic: { variants: Object.fromEntries(Object.entries(VARIANTS_2).map(([k, [label, about]]) => [k, [label, about]])), rounds: ROUNDS, benchmarks },
    receipt: {
      heading: 'The GPU run',
      facts: [
        { label: 'GPU', value: `${r.gpu_name}, ${r.vram_gb} GB memory (${r.peak_vram_gb} GB used at peak)` },
        { label: 'Number format', value: r.dtype.replace('torch.', ''), mono: true },
        { label: 'Total time', value: `${r.elapsed_sec} seconds, ${r.capture_stats.elapsed_sec} of them taking screenshots` },
        { label: 'Screenshots', value: `${r.capture_stats.live_fullres} full-size live captures. ${r.capture_stats.thumb_fallback} thumbnails used instead, ${r.capture_stats.failed.length} failed.` },
        ...['DINOv2-Large', 'SigLIP 2', 'OpenCLIP'].map((label, i) => ({ label, value: r.backbones[i], mono: true, break_all: true })),
      ],
    },
    artifact_links: ['/experiments/taste-critic-stage2.json', `${RESEARCH_2}/sources/taste-critic-stage2/stage2_metrics.json`],
  }
}

export function goPuzzles2() {
  const stats = read('moku-katago-puzzles-v2/moku_stats_v2.json')
  const grades = ['25k', '15k', '10k', '5k', '1k', '3d+']
  const older = (all, added) => Object.fromEntries(Object.entries(all).map(([k, n]) => [k, n - (added[k] || 0)]))
  return {
    slug: 'moku-katago-puzzles-v2',
    title: `${stats.total_count} Go puzzles, from beginner to expert grades`,
    date: '2026-12-22',
    hypothesis: 'KataGo can more than double our puzzle bank and spread it across more grades without breaking its own checks.',
    verdict: 'Baseline only',
    takeaway: `The bank grew from ${stats.v1_imported_count} to ${stats.total_count} puzzles across six grades, with ${stats.gate_violations} breaking the file’s own checks.`,
    sample_size: stats.total_count,
    sample_unit: 'puzzles',
    controls: ['One KataGo version and one network are named for the whole bank.', 'The same checks are reported for old and new puzzles.'],
    method: [
      `The bank holds ${stats.v1_imported_count} puzzles from our first bank and ${stats.v2_new_count} new ones.`,
      'Each puzzle passed one of two checks: the right move led on win chance, or it led on expected points.',
      'A trap is a wrong move that KataGo checked. Every new puzzle has at least two.',
      'Counts for older puzzles are the total minus the new ones. The file gives both.',
      'The file does not define the grades, the themes or the limits used by each check.',
    ],
    metrics: { puzzles: { label: 'Puzzles by grade, easiest first', short: 'Puzzles', unit: '', digits: 0, style: 'bar' } },
    series: grades.map((g) => ({ label: g, puzzles: stats.by_rank_tier[g], new_puzzles: stats.by_rank_tier_v2_new[g] })),
    trials: [],
    summary: stats,
    puzzle_bank: {
      older_puzzles: {
        by_rank_tier: older(stats.by_rank_tier, stats.by_rank_tier_v2_new),
        by_board_size: older(stats.by_board_size, stats.by_board_size_v2_new),
      },
      first_report_grades: read('moku-katago-puzzles/moku_stats.json').by_rank_tier,
    },
    receipt: {
      heading: 'The GPU run',
      facts: [
        { label: 'GPU', value: stats.gpu_info },
        { label: 'Total time', value: `${stats.elapsed_sec.toLocaleString('en-US')} seconds` },
        { label: 'Speed test on 9×9', value: `${stats.smoke_200v_9x9_sec} seconds` },
        { label: 'KataGo build', value: stats.katago_binary, mono: true, break_all: true },
        { label: 'Network', value: stats.model, mono: true, break_all: true },
      ],
    },
    artifact_links: ['/experiments/moku-katago-puzzles-v2.json', `${RESEARCH_2}/sources/moku-katago-puzzles-v2/moku_stats_v2.json`],
  }
}

export function goPuzzles5() {
  const stats = read('moku-katago-puzzles-v5/moku_stats_v5.json')
  const context = read('moku-katago-puzzles-v5/context.json')
  const v1 = read('moku-katago-puzzles/moku_stats.json')
  const v2 = read('moku-katago-puzzles-v2/moku_stats_v2.json')
  const n = (x) => x.toLocaleString('en-US')
  const total = stats.total_count
  const all = total + context.beginner_puzzles
  return {
    slug: 'moku-katago-puzzles-v5',
    title: `${n(total)} checked Go puzzles, from 25k to 3d+`,
    date: '2026-12-22',
    hypothesis: 'KataGo can grow our puzzle bank past 1,000, with more large boards and hard grades, without breaking its checks.',
    verdict: 'Baseline only',
    takeaway: `KataGo checked ${n(total)} puzzles, ${n(all)} with beginner ones. Moku’s live app hasn’t upgraded yet.`,
    sample_size: total,
    sample_unit: 'puzzles',
    controls: [
      'One KataGo version and one network are named for the run.',
      `The file counts puzzles that break its own checks: ${stats.gate_violations}.`,
    ],
    method: [
      `The bank holds ${stats.v4_imported_count} puzzles carried in from the fourth batch and ${stats.v5_new_count} new ones from the fifth.`,
      'A puzzle passes if the right move is 25 points of win chance ahead of the next, or 6 points of score ahead on 13×13 and 8 on 19×19. It must also beat passing by a wide margin.',
      'A trap is a tempting wrong move that KataGo checked and refuted. Puzzles from the third batch on need two or more, each costing at least 20 points of win chance or a large score loss.',
      'Grades follow how few searches KataGo needed and how strongly its first guess pointed at the answer. They are not ratings from players.',
      `The ${context.beginner_puzzles} beginner puzzles were made for Moku ${context.live_app.version} and checked separately. They are not held to these rules.`,
      `The first attempt to move the live app to this bank (Overmind run ${context.live_app.failed_run}) failed before it created a code branch.`,
    ],
    metrics: { puzzles: { label: 'KataGo-checked puzzles in each published report', short: 'Puzzles', unit: '', digits: 0, style: 'bar' } },
    series: [
      { label: 'First report', puzzles: v1.count },
      { label: 'Second report', puzzles: v2.total_count },
      { label: 'Fifth batch', puzzles: total, highlight: true },
    ],
    trials: [],
    summary: stats,
    puzzle_bank: {
      beginner_puzzles: context.beginner_puzzles,
      total_with_beginner: all,
      live_app: context.live_app,
      colab_compute_units: context.colab_compute_units,
      history: [v1, v2, stats].map((s, i) => ({
        report: ['moku-katago-puzzles', 'moku-katago-puzzles-v2', 'moku-katago-puzzles-v5'][i],
        puzzles: s.count ?? s.total_count,
        by_board_size: s.by_board_size,
        by_rank_tier: s.by_rank_tier,
      })),
    },
    receipt: {
      heading: 'The GPU run and its cost',
      facts: [
        { label: 'GPU', value: stats.gpu_info },
        { label: 'Fifth batch time', value: `${n(stats.elapsed_sec)} seconds` },
        { label: 'Speed', value: `${stats.distinct_visits_per_sec.toFixed(1)} distinct search visits per second` },
        { label: 'Engine error restarts', value: String(stats.engine_error_restarts) },
        { label: 'Colab compute units, batches 1–5', value: `${context.colab_compute_units} (reported by the studio; the results file has no spend figure)` },
        { label: 'KataGo build', value: stats.katago_binary, mono: true, break_all: true },
        { label: 'Network', value: stats.model, mono: true, break_all: true },
      ],
    },
    reproduction: {
      heading: 'Recount the checks',
      note: 'Downloads the published bank and applies the generator’s rules to every puzzle. Run from a copy of this repository.',
      commands: [
        'gh api "repos/misty-step/moku/contents/data/puzzles/moku_verified_puzzles.json?ref=bae443fbee" -H "Accept: application/vnd.github.raw" > bank.json',
        'python3 sources/moku-katago-puzzles-v5/recount.py bank.json',
      ],
    },
    artifact_links: [
      '/experiments/moku-katago-puzzles-v5.json',
      `${RESEARCH_5}/sources/moku-katago-puzzles-v5/moku_stats_v5.json`,
      `${MOKU_V5}/data/puzzles/moku_verified_puzzles.json`,
      `${MOKU_V5}/scripts/generate_moku_puzzles_katago.py`,
    ],
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  for (const ledger of [tasteCritic(), goPuzzles(), tasteCritic2(), goPuzzles2(), goPuzzles5()])
    writeFileSync(new URL(`../src/data/ledgers/${ledger.slug}.json`, import.meta.url), JSON.stringify(ledger, null, 2) + '\n')
