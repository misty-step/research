import { readFileSync, writeFileSync } from 'node:fs'
const labels = {
  pi: 'Pi',
  prime: 'Prime Agent',
  overmind: 'Overmind',
  goose: 'Goose',
  Bare: 'Bare',
  Cue: 'Short cue',
  Memo: 'Scout memo',
  recovery: 'Goose repair',
}
const trials = (name) => JSON.parse(readFileSync(new URL(name + '.json', import.meta.url)))
const metric = (label, unit = '', digits = 0) => ({ label, unit, digits, style: 'bar' })
const sum = (rows, get) => rows.reduce((n, r) => n + get(r), 0)
const round = (n) => +n.toFixed(2)
export function series(rows, arms) {
  return arms.map((arm) => {
    const rr = rows.filter((r) => r.arm === arm)
    if (rr.length !== 4) throw Error(arm)
    const seconds = round(sum(rr, (r) => r.seconds)),
      verified = sum(rr, (r) => +r.passed)
    return {
      label: labels[arm],
      verified,
      seconds,
      actions: sum(rr, (r) => r.tools),
      input: sum(rr, (r) => r.tokens.input_tokens),
      output: sum(rr, (r) => r.tokens.output_tokens),
      cached: sum(rr, (r) => r.tokens.cached_input_tokens),
      ...(rr[0].grade.simplicity !== undefined
        ? {
            simplicity: sum(rr, (r) => r.grade.simplicity) / 4,
            elegance: sum(rr, (r) => r.grade.elegance) / 4,
            buggy: 4 - verified,
            turns: sum(rr, (r) => r.user_turns),
          }
        : {
            starts: rr.filter((r) => !r.started).length,
            decisions: sum(rr, (r) => r.decisions),
            denied: sum(rr, (r) => r.denied),
            ...(verified ? { seconds_per_pass: round(seconds / verified) } : {}),
          }),
    }
  })
}
for (const a of [true, false]) {
  const rows = trials(a ? 'a' : 'b'),
    slug = a ? 'open-harness-pilot' : 'scout-prompt-pilot'
  const data = {
    slug,
    title: a ? 'Which agent harnesses finish the job?' : 'Should agents scout before coding?',
    date: '2026-12-26',
    hypothesis: a
      ? 'An open harness loses at least one completion to startup or tool friction.'
      : 'A written comparison of designs prevents bugs but takes longer.',
    verdict: a ? 'HOLD' : 'Inconclusive',
    takeaway: a
      ? 'Three harnesses passed all four tasks. Goose rejected the launch options before reaching the model.'
      : 'Both prompts passed four tasks. Bare passed three. The written memo took 26% longer than bare.',
    sample_size: rows.length,
    sample_unit: a ? 'harness attempts' : 'coding attempts',
    controls: [
      'GPT-6.3 Astra on subscription at low effort. Fresh source slices, no future history. One attempt per cell, 180 seconds maximum.',
      a
        ? 'Four tasks per harness. Six decisions maximum, including the final response. Separate Linux namespaces in one Boat.'
        : 'Two repetitions per task and prompt. Same Codex CLI, no web search. The cue and memo supplement the same brief.',
    ],
    method: a
      ? [
          'One HTTPS fix, one audio header change, one scoring investigation and one review. We checked patches against hidden tests and sent anonymous answers to a separate GPT-6.3 Astra session.',
          'A local adapter translated subscription responses to tool calls. Timings include a fresh Codex process for each decision. Native uses the released Go loop with a local transport. This does not measure live DeepSeek or separate machines.',
          'The Boat base image lacks Goose. After installation, Goose 1.64.0 rejected --instructions with --text. Pin the binary and change internal/runner/open_harness.go to use --system with --text.',
          'Neither Pi nor Prime cleared the 20% time saving needed for a larger test. Four extra Goose runs with a corrected flag are separate in the combined report.',
        ]
      : [
          'We replayed Spellbook skill validation and the Research API boundary. Hidden behavior checks decided correctness. A separate GPT-6.3 Astra session saw shuffled anonymous patches and scored simplicity and elegance from 0 to 2.',
          'The memo won three paired comparisons and lost one. It exceeded the 25% time allowance. The cue tied on both parser runs and split the API runs.',
          'A follow-up check for a dotted URL found a memo defect. There are only two distinct tasks. No human calibrated the design ratings.',
        ],
    metrics: {
      verified: { label: 'Verified outcomes', style: 'dots', digits: 0, unit: '', total: 4 },
      seconds: metric('Total elapsed time', 's', 2),
      actions: metric('Tool actions'),
      ...(a
        ? { starts: metric('Failed starts'), decisions: metric('Model decisions') }
        : {
            simplicity: metric('Mean simplicity out of two', '', 2),
            elegance: metric('Mean elegance out of two', '', 2),
            buggy: metric('Patches failing a check'),
          }),
    },
    series: series(rows, a ? ['overmind', 'pi', 'prime', 'goose'] : ['Bare', 'Cue', 'Memo']),
    artifact_links: [
      '/experiments/' + slug + '.json',
      '/artifacts/agent-pilots/report.html',
      '/artifacts/agent-pilots/PLAN.md',
    ],
    trials: rows.map(({ artifact, ...r }) => r),
  }
  writeFileSync(
    new URL('../../src/data/ledgers/' + slug + '.json', import.meta.url),
    JSON.stringify(data, null, 2) + '\n',
  )
}
