/** Second Go puzzle bank. Counts and averages come from the ledger's `summary`, a copy of moku_stats_v2.json. */
import { FINDINGS } from '../data/findings.mjs'
import { facts, graphic, renderReceiptAndRepro } from './experiments.mjs'
import { escapeHtml as esc, renderPage } from './layout.mjs'
import { SIZES, SOURCES, THEMES, bars } from './puzzle-report.mjs'
import { rawData } from './taste-report.mjs'

const list = (items) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`
const CHECKS = { winrate: ['By win chance', 'winrate'], score_lead: ['By score', 'score lead'] }
const REJECTS = {
  ambiguous_or_losing: ['Too close, or already losing', ''],
  too_few_moves: ['Too few moves', ''],
  lt_2_verified_traps: ['Fewer than two checked traps', ''],
}

export function renderPuzzle2Report(e) {
  const s = e.summary
  const { older_puzzles: older, first_report_grades: before } = e.puzzle_bank
  const rejected = Object.values(s.reject_stats).reduce((a, b) => a + b, 0)
  const split = (caption, keys, name, old, added, all) => `<table class="tc-scores"><caption>${caption}</caption>
    <thead><tr><td></td><th scope="col">First bank</th><th scope="col">New</th><th scope="col">Total</th></tr></thead>
    <tbody>${keys.map((k) => `<tr><th scope="row">${name(k)}</th><td><b>${old[k]}</b></td><td><b>${added[k]}</b></td><td><b>${all[k]}</b></td></tr>`).join('')}
    <tr><th scope="row">All</th><td><b>${s.v1_imported_count}</b></td><td><b>${s.v2_new_count}</b></td><td><b>${s.total_count}</b></td></tr></tbody></table>`
  return renderPage({
    title: e.title,
    description: e.takeaway,
    canonicalPath: `/experiments/${e.slug}`,
    stylesheet: ['/assets/council.css', '/assets/gpu-reports.css'],
    bodyHtml: `
    <article class="workbench cn pz">
      <h1>${esc(e.title)}</h1>
      <p class="cn-answer">${esc(e.takeaway)}</p>
      <section class="evidence" aria-label="Puzzles by grade">${graphic(e, 'puzzles')}</section>
      ${facts(e)}
      <p class="pz-note">A bigger bank is out: <a href="/experiments/moku-katago-puzzles-v5">1,044 Go puzzles</a>.</p>
      <p class="pz-note">In Go, “k” grades count down as players improve, so 25k is a beginner and 1k is strong. “d” grades are for experts. KataGo is a strong open-source Go program.</p>

      <section aria-labelledby="new"><h2 id="new">${s.v2_new_count} new puzzles joined ${s.v1_imported_count} from the first bank</h2>
        <div class="tc-pair">
          ${split('By grade', e.series.map((r) => r.label), (k) => k, older.by_rank_tier, s.by_rank_tier_v2_new, s.by_rank_tier)}
          ${split('By board size', ['9', '13', '19'], (k) => SIZES[k][0], older.by_board_size, s.by_board_size_v2_new, s.by_board_size)}
        </div>
        <p class="pz-after"><b>The old puzzles have new grades.</b> <a href="/experiments/moku-katago-puzzles">Our first report</a> put ${before['10k']} of the same ${s.v1_imported_count} puzzles at 10k. This file puts ${older.by_rank_tier['10k']} there and ${older.by_rank_tier['25k'] + older.by_rank_tier['15k']} in two easier grades. It does not say what changed, so do not compare grades between the two reports.</p>
      </section>

      <section aria-labelledby="quality"><h2 id="quality">Did the puzzles pass their checks?</h2>
        <dl class="tc-tiles">
          <div><dt>Broke a check</dt><dd><b>${s.gate_violations}</b><small>of ${s.total_count} puzzles</small></dd></div>
          <div><dt>New puzzles with fewer than two traps</dt><dd><b>${s.v2_new_lt2_traps}</b><small>of ${s.v2_new_count}. A trap is a wrong move KataGo checked.</small></dd></div>
          <div><dt>Traps per puzzle</dt><dd><b>${s.avg_traps_per_puzzle}</b><small>on average, ${s.avg_traps_v2_new} in the new ones</small></dd></div>
        </dl>
        <div class="pz-grid pz-after">
          ${bars('How the right move proved itself', s.by_gate_type, CHECKS, s.total_count)}
          ${bars(`Why ${rejected} positions were rejected`, s.reject_stats, REJECTS, rejected)}
        </div>
        <p class="pz-after">The right move led by ${s.winrate_gap_avg} in win chance on average, where 1 is a certain win. The average lead on score was ${s.score_lead_gap_avg} points.</p>
        <div class="tc-warn pz-after"><h3>The smallest lead is slightly negative</h3>
          <p>The smallest win-chance lead in the file is ${String(s.winrate_gap_min).replace('-', '−')}. The file also shows ${s.by_gate_type.score_lead} puzzles that passed on score instead of win chance. It does not say which puzzle has the negative lead.</p></div>
      </section>

      <section aria-labelledby="inside"><h2 id="inside">What is in the bank</h2>
        <div class="pz-grid">
          ${bars('Theme', s.by_tactical_tag, THEMES, s.total_count)}
          ${bars('Where it came from', s.by_source, SOURCES, s.total_count)}
        </div>
      </section>

      <section aria-labelledby="limits"><h2 id="limits">What this does not show</h2>${list(FINDINGS[e.slug].limitations)}</section>
      ${renderReceiptAndRepro(e)}
      <details><summary>Controls and method</summary><h3>Controls</h3>${list(e.controls)}<h3>Method</h3>${list(e.method)}</details>
      ${rawData(e)}
      <a class="return" href="/">All experiments</a>
    </article>`,
  })
}
