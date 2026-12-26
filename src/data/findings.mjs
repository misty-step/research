/**
 * The judgement a ledger's numbers cannot state by themselves: what was varied,
 * who won, and what the result does not show. One entry per ledger (tests enforce
 * it). Numbers come from the ledger, never from here.
 */
export const FINDINGS = {
  'open-harness-pilot': {
    varied: ['the tool loop and its release launch options'],
    better: { verified: 'higher', starts: 'lower' },
    winner: { arms: [], statement: 'Three loops tied on correctness. Neither challenger saved the required 20% per pass.' },
    limitations: ['Four selected tasks in one Boat. A local subscription adapter supplied decisions.', 'Goose failed before inference. The repaired launcher is a separate follow-up.'],
  },
  'scout-prompt-pilot': {
    varied: ['the instruction before the task'],
    better: { verified: 'higher', seconds: 'lower', simplicity: 'higher', elegance: 'higher', buggy: 'lower' },
    winner: { arms: [], statement: 'No prompt cleared both the paired win and time thresholds.' },
    limitations: ['Two tasks repeated twice. One ambiguous asset path accounts for the primary pass gap.', 'One model family generated and judged patches. No human calibration.'],
  },
  'taste-critic-stage2': {
    varied: ['which image models read the screenshots', 'whether page structure is used too', 'how the inputs are combined'],
    better: Object.fromEntries(['b', 'a'].flatMap((b) => [[`${b}_pairs`, 'higher'], [`${b}_micro`, 'higher'], [`${b}_macro`, 'higher'], [`${b}_ece_raw`, 'lower'], [`${b}_log_loss_iso`, 'lower'], [`${b}_brier_iso`, 'lower']])),
    winner: {
      arms: [],
      statement: 'No proven winner. Three image models plus page structure picked the most winners in both benchmarks, but nearly all the gain is in one round, Wave 1.',
    },
    limitations: [
      'We could not test whether the gains are luck. The results file has no pair-by-pair answers.',
      'The gain sits in one contest. Outside Wave 1, the new critics and the earlier one are within one pair of each other in Benchmark A.',
      'The 12 pairs Benchmark B adds do not tell the versions apart. All 14 scored 12 of 12 with a log-loss of 0.6931, which is what 50/50 guesses score.',
      'Benchmarks A and B use different test sets. Their scores must not be subtracted from each other.',
      'The file gives each version a fitting strength but not how it was chosen. If it was chosen on these same pairs, the scores are flattering.',
      'The two averaged keep-or-reject scores are invalid because of a known bug. They need a clean rerun.',
      'The results file names each version but does not describe its inputs. Our plain names follow those labels.',
    ],
  },
  'moku-katago-puzzles-v5': {
    varied: [],
    better: {},
    winner: { arms: [], statement: 'No comparison: this describes one puzzle bank.' },
    limitations: [
      'No person has rated these puzzles. Grades are KataGo-based labels, not proof of how hard a player finds them.',
      'Hard puzzles are still rare: 17 of 1,044 are graded 3d+.',
      'The third and fourth batches have no report of their own. The results file only counts what was carried in from them.',
      'KataGo both found and checked the answers. No second program or strong player confirmed them.',
      'The Colab spend of 6.29 compute units is a studio figure. The results file does not record it.',
      'A bank being ready does not mean players have it. The live Moku app had not upgraded when this was published.',
    ],
  },
  'moku-katago-puzzles-v2': {
    varied: [],
    better: {},
    winner: { arms: [], statement: 'No comparison: this describes one puzzle bank.' },
    limitations: [
      'The results file has no ratings from people. Grades are KataGo-based labels, not proof of how hard a player finds a puzzle.',
      'Grades cannot be compared with our first report. The same 221 puzzles carry different grades here, and the file does not say why.',
      'Hard puzzles are rare: 5 of 475 are graded 3d+, and 7 use a full 19×19 board.',
      'The smallest win-chance lead is slightly negative (−0.0167). The file does not say which puzzle it belongs to.',
      'The file does not say which puzzles each average covers.',
      'The file names no second program that checked KataGo’s answers.',
      'A third batch, aiming for 750 to 1,000 or more puzzles, was running separately when this was published and is not counted here.',
    ],
  },
  'taste-critic-stage1': {
    varied: ['what the critic looks at (page structure, screenshots or both)', 'how the two are combined'],
    better: Object.fromEntries(['a', 'b'].flatMap((b) => [[`${b}_pairs`, 'higher'], [`${b}_micro`, 'higher'], [`${b}_macro`, 'higher'], [`${b}_log_loss`, 'lower'], [`${b}_lever2_pairs`, 'higher'], [`${b}_lever2`, 'higher']])),
    winner: {
      arms: [],
      statement: 'No clear winner. In Benchmark A the best blends picked two more winners than the earlier critic, 79 against 77 of 93. The trained adapter did worst.',
    },
    limitations: [
      'The gaps are small. The results file has no pair-by-pair answers for each version, so we could not test whether they are luck.',
      'Benchmarks A and B use different test sets. Their scores must not be subtracted from each other.',
      'The 12 pairs Benchmark B adds do not tell the versions apart. All eight scored 12 of 12 with a log-loss of 0.6931, which is what 50/50 guesses score. They look like ties counted as right, but the results file has no pair-by-pair answers to confirm it.',
      'LEVER-2 has two pairs, so 50% to 100% is one more correct pick.',
      'Six of the eight versions were tuned on the same pairs they are scored on, which flatters them. The results file lists no tuning for the 50/50 blend or the trained adapter.',
      'The results file names each version but does not describe its inputs. Our plain names follow those labels.',
    ],
  },
  'moku-katago-puzzles': {
    varied: [],
    better: {},
    winner: { arms: [], statement: 'No comparison: this describes one puzzle bank.' },
    limitations: [
      'No person has rated these puzzles. Grades measure how long a computer searched, not how hard a player finds them.',
      'The bank is lopsided: 208 of 221 puzzles share the easiest grade, and 6 use a full 19×19 board.',
      'Many listed traps are not tempting. KataGo\u2019s first guess preferred a trap to the right move in only 20 puzzles.',
      'The rejects cover positions that had already passed a quick screen, so this is not a pass rate for ordinary positions.',
      'KataGo both found and approved the puzzles. No second program checked them.',
    ],
  },
  'overmind-intent-ergonomics': {
    varied: ['help given to the agent (none, a pointer in error replies, a two-file guide)', 'model (Opus 5.6, Sonnet 5.6, GPT-6.3 Astra)'],
    better: { handled: 'higher', wrong_start: 'lower', dead_ends: 'lower', seconds: 'lower' },
    winner: {
      arms: ['Full guide'],
      statement: 'The full guide: 60 of 60 requests handled, against 50 with no guide. It did not clearly improve written intents (30 of 36 clean against 27).',
    },
    limitations: [
      'Ten invented requests and six invented voice notes, two attempts per model.',
      'The web API was a local stand-in and nothing was built.',
      'The pointer\u2019s gain over no guide (57 against 50) could be chance.',
      'Gemini 4 was not tested. The pointer was not tested on writing.',
    ],
  },
  'audio-transcription-model-eval': {
    varied: ['transcription model', 'glossary of 20 studio terms (given or not)', 'Helium reasoning level'],
    better: { jargon_exact: 'higher', wer_overall: 'lower', latency_p95: 'lower', cost_per_hour: 'lower' },
    winner: {
      arms: ['Scribe + word list'],
      statement: 'Scribe v2 with the word list: ties Helium with the word list at 100% term accuracy, and is faster and cheaper.',
    },
    limitations: [
      'All 24 clips are synthetic speech from one text-to-speech model; no human recordings.',
      'Helium with the word list had lower word error than Scribe with it (0% against 0.38% normalized).',
      'google/gemini-transcribe-1 was unavailable and has no score.',
    ],
  },
  'claude-56-effort-and-pdf-eval': {
    varied: ['model (Opus 5.6 or Sonnet 5.6)', 'effort (low, medium, high)'],
    better: { complete_reports: 'higher', review_score: 'higher', list_price: 'lower' },
    units: { list_price: '$' },
    winner: {
      arms: ['Opus low'],
      statement: 'Opus 5.6 on low effort: higher effort cost more and did not score better. Sonnet 5.6 is cheaper but less reliable on policy files.',
    },
    limitations: [
      'Not tested on customers\u2019 renewal files: policy pairs are generated or public published forms.',
      'Review scores are two reviewers\u2019 opinions on 12 runs per setup; treat gaps under about half a point as a tie.',
      'Two of the six coding tasks are private and their code is withheld.',
    ],
  },
  'review-topology-bakeoff': {
    varied: ['review condition (fresh blind or simulated self-review)'],
    better: { blockers: 'higher', flagged: 'higher', false_blocks: 'lower', cost: 'lower' },
    winner: { arms: [], statement: 'No winner: 6 against 5 blocked bugs in 60 reviews each cannot separate the two.' },
    limitations: [
      '20 buggy pull requests against the 57 needed to detect a 15-point difference.',
      'Self-review was simulated, not done by the original author.',
    ],
  },
  'decision-model-bakeoff': {
    varied: ['decision model'],
    better: { cost: 'lower', median: 'lower', brier: 'lower', output: 'lower' },
    winner: {
      arms: ['Liquid'],
      statement: 'Liquid beats Gemini Decision 2 on text cost and prediction error. It is not best overall: Jev 1.16 has lower cost and error but generates output tokens.',
    },
    limitations: [
      'Liquid was slower than Gemini 2 on text (225 ms against 124 ms median).',
      'Each Jev version failed one request, so task coverage differs.',
    ],
  },
  'openrouter-value-bench': {
    varied: ['model'],
    better: { passes: 'higher', cost: 'lower', median: 'lower', tail: 'lower' },
    winner: {
      arms: ['DeepSeek'],
      statement: 'DeepSeek for value: 11 of 12 tasks at about 1/24 of Helium\u2019s billed cost. Helium passed all 12.',
    },
    limitations: ['Four tasks per category.', 'At list prices the cost gap is 7.2\u00d7, not 24\u00d7.'],
  },
  'maelstrom-system1-bot-eval': {
    varied: ['turn decision maker (Gemini Decision 2, Liquid, or the deterministic bot)'],
    better: { win_rate: 'higher', latency_p95: 'lower', blunders: 'lower', cost_per_game: 'lower' },
    winner: { arms: [], statement: 'No winner (HOLD): neither model met the latency bar, and both blundered more than the deterministic bot.' },
    limitations: [
      '36 games per arm; Gemini 2\u2019s win-rate interval crosses 50%.',
      'One fixed opponent; not wired into the live game.',
    ],
  },
  'async-drift-monitor': {
    varied: [],
    better: {},
    winner: { arms: [], statement: 'No comparison yet: observational baseline only.' },
    limitations: [
      'No build was assigned to monitoring or a control group.',
      'A failed long build does not mean it drifted.',
    ],
  },
  'wave1-go-prompt-sweep': {
    varied: ['prompt wrapper (716 B, 1.3 KB, 1.4 KB, 9.2 KB)', 'model (Sonnet 5.6, Opus 5.6, GPT-6.3 Astra, Gemini 4 Carbon)'],
    better: { composite: 'higher', coverage: 'higher', tests: 'higher' },
    winner: { arms: [], statement: 'No clear winner: corner means span 89.4 to 91.2 out of 100.' },
    limitations: [
      'One build per model and prompt.',
      'Automated pattern-based score with known misses; no human or blind model review.',
    ],
  },
  'real-icp-buyer-simulacra': {
    varied: ['product (PitchRail or Proviso)', 'buyer persona'],
    better: { bought: 'higher', understood: 'higher' },
    winner: { arms: [], statement: 'No winner: two products observed, no variant compared.' },
    limitations: [
      'Buyers are simulated. Reactions and price ceilings are a model\u2019s judgment, not customer data.',
      'No payment was made and there is no control group.',
      'The report does not name the model that played the buyers.',
    ],
  },
}

/** Studies known to exist by name whose results are not published. No numbers, on purpose. */
export const NOT_PUBLISHED = [
  {
    slug: 'wave1-visual-wide-aperture',
    title: 'Wave-1 Track A: visual wide-aperture prompt',
    status: 'not_published',
    reason: 'Pending: final unsealed results have not been published. No scores, arms or winner are given here.',
  },
  {
    slug: 'lever-blind-taste-test',
    title: 'LEVER-1..4 clean-room blind taste test',
    status: 'not_published',
    reason: 'Pending: final unsealed results and owner rulings have not been published. Treat the comparison as undecided.',
  },
]
