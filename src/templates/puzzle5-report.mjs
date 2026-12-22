/** Fifth-batch Go puzzle bank report. Counts come from the ledger's `summary`, a copy of moku_stats_v5.json. */
import { FINDINGS } from '../data/findings.mjs'
import { facts, graphic, renderReceiptAndRepro } from './experiments.mjs'
import { escapeHtml as esc, renderPage } from './layout.mjs'
import { SIZES, THEMES, bars } from './puzzle-report.mjs'
import { rawData } from './taste-report.mjs'

const list = (items) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`
const count = (v) => v.toLocaleString('en-US')
const SIZE_KEYS = ['9', '13', '19']
const GRADES = ['25k', '15k', '10k', '5k', '1k', '3d+']
const GRADE_NAMES = Object.fromEntries(GRADES.map((g, i) => [g, [g, i === 0 ? 'beginner' : i === 5 ? 'expert' : '']]))
const CHECKS = { winrate: ['By win chance', ''], score_lead: ['By score', ''] }

function table(caption, columns, rows) {
  return `<table class="tc-scores"><caption>${caption}</caption>
    <thead><tr><td></td>${columns.map((c) => `<th scope="col">${c}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(([name, cells]) => `<tr><th scope="row">${name}</th>${cells.map((v) => `<td><b>${typeof v === 'number' ? count(v) : v}</b></td>`).join('')}</tr>`).join('')}</tbody></table>`
}

export function renderPuzzle5Report(e) {
  const s = e.summary
  const b = e.puzzle_bank
  const [first, second, now] = b.history
  const size = (k) => SIZES[k][0]
  return renderPage({
    title: e.title,
    description: e.takeaway,
    canonicalPath: `/experiments/${e.slug}`,
    stylesheet: ['/assets/council.css', '/assets/gpu-reports.css'],
    bodyHtml: `
    <article class="workbench cn pz">
      <h1>${esc(e.title)}</h1>
      <p class="cn-answer">${esc(e.takeaway)}</p>
      <section class="evidence" aria-label="Bank growth">${graphic(e, 'puzzles')}</section>
      <p class="pz-sum"><b>${count(now.puzzles)}</b> passed KataGo’s strict checks <span>+ <b>${b.beginner_puzzles}</b> easier beginner puzzles, checked separately</span> <span>= <b>${count(b.total_with_beginner)}</b> in the planned Moku bank</span></p>
      ${facts(e)}
      <p class="pz-note">Go grades run from 25k (beginner) down to 1k (strong), then “d” grades (expert). KataGo is a strong open-source Go program.</p>

      <section class="tc-warn pz-after" aria-labelledby="live"><h2 id="live">Not in the live app yet</h2>
        <p>On 22 December 2026, <a href="https://moku.mistystep.io">Moku</a> ${esc(b.live_app.version)} still served the first ${b.live_app.checked_puzzles} checked puzzles and the ${b.beginner_puzzles} beginner ones. The move to ${count(b.total_with_beginner)} waits for its next release. The first attempt failed before any code changed.</p></section>

      <section aria-labelledby="size"><h2 id="size">Large boards went from ${first.by_board_size['19']} to ${now.by_board_size['19']}</h2>
        <div class="pz-grid">
          ${bars(`Board size, all ${count(now.puzzles)}`, s.by_board_size, SIZES, now.puzzles, SIZE_KEYS)}
          ${table('Board size in each report', ['First', 'Second', 'Fifth batch', 'Of which new'], SIZE_KEYS.map((k) => [size(k), [first.by_board_size[k] ?? 0, second.by_board_size[k] ?? 0, now.by_board_size[k], s.by_board_size_v5_new[k] ?? 0]]))}
        </div>
      </section>

      <section aria-labelledby="grades"><h2 id="grades">The grade ladder, 25k to 3d+</h2>
        <div class="pz-grid">
          ${bars(`Grade, all ${count(now.puzzles)}`, s.by_rank_tier, GRADE_NAMES, now.puzzles, GRADES)}
          ${table('Grade by report', ['Second', 'Fifth batch', 'Of which new'], GRADES.map((g) => [g, [second.by_rank_tier[g], now.by_rank_tier[g], s.by_rank_tier_v5_new[g]]]))}
        </div>
        <p class="pz-note">The <a href="/experiments/moku-katago-puzzles">first report</a> graded on a different scale, so its grades are left out here.</p>
        <div class="pz-after">${table('Grade on each board size', SIZE_KEYS.map(size), GRADES.map((g) => [g, SIZE_KEYS.map((k) => s.rank_x_board_size[k][g])]))}</div>
      </section>

      <section aria-labelledby="quality"><h2 id="quality">Did the puzzles pass their checks?</h2>
        <dl class="tc-tiles">
          <div><dt>Broke a check</dt><dd><b>${s.gate_violations}</b><small>of ${count(s.total_count)} puzzles</small></dd></div>
          <div><dt>New puzzles with fewer than two traps</dt><dd><b>${s.v5_new_lt2_traps}</b><small>of ${s.v5_new_count}. A trap is a tempting wrong move KataGo checked.</small></dd></div>
          <div><dt>Traps per puzzle</dt><dd><b>${s.avg_traps_per_puzzle}</b><small>on average, ${s.avg_traps_v5_new} in the new ones</small></dd></div>
        </dl>
        <p class="pz-after"><b>Older puzzles face looser rules.</b> “${s.gate_violations} broke a check” lets the oldest puzzles have one trap. We recounted the published bank: all pass the best-move and passing checks, and all but one pass the trap checks. That one, from the first batch, has a single trap.</p>
        <div class="pz-grid pz-after">
          ${bars('How the right move proved itself', s.by_gate_type, CHECKS, s.total_count)}
          <div class="pz-gaps">
            <p>Average lead in win chance: <b>${s.winrate_gap_avg}</b>, where 1 is a certain win.</p>
            <p>Average lead on score: <b>${s.score_lead_gap_avg}</b> points, across all puzzles.</p>
            <p class="pz-note">Puzzles proved by score can have almost no lead in win chance. The smallest in the file is ${String(s.winrate_gap_min).replace('-', '−')}.</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="inside"><h2 id="inside">What kind of problems</h2>
        ${bars('Theme', s.by_tactical_tag, THEMES, s.total_count)}
      </section>

      <section aria-labelledby="limits"><h2 id="limits">What this does not show</h2>${list(FINDINGS[e.slug].limitations)}</section>
      ${renderReceiptAndRepro(e)}
      <details><summary>Controls and method</summary><h3>Controls</h3>${list(e.controls)}<h3>Method</h3>${list(e.method)}</details>
      ${rawData(e)}
      <a class="return" href="/">All experiments</a>
    </article>`,
  })
}
