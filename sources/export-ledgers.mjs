/**
 * Builds the Taste Critic and Go puzzle ledgers from the committed result files beside this script.
 * Run `node sources/export-ledgers.mjs` after changing either source; a test fails if a ledger drifts.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)))
const RESEARCH = 'https://github.com/misty-step/research/blob/2a95964'
const MOKU = 'https://github.com/misty-step/moku/blob/240af0e05e98784098d9f36a5798ebd8dd0d265c'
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
      [`${id}_macro`]: { label: `${B}: average across rounds, each round counted equally (macro)`, short: 'Round avg.', unit: '%', digits: 2, style: 'bar' },
      [`${id}_log_loss`]: { label: `${B}: log-loss. Lower is better; always guessing 50/50 scores 0.693`, short: 'Log-loss', unit: '', digits: 4, style: 'bar' },
      [`${id}_lever2_pairs`]: { label: `${B}: LEVER-2, a round with only two pairs`, short: 'LEVER-2', unit: '', digits: 0, style: 'bar', total: 2 },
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
    sample_unit: 'design pairs',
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

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  for (const ledger of [tasteCritic(), goPuzzles()])
    writeFileSync(new URL(`../src/data/ledgers/${ledger.slug}.json`, import.meta.url), JSON.stringify(ledger, null, 2) + '\n')
