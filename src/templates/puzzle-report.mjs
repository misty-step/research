/** Go puzzle bank report. Counts and averages come from the ledger's `summary`, a copy of moku_stats.json. */
import { FINDINGS } from '../data/findings.mjs'
import { facts, graphic, renderReceiptAndRepro } from './experiments.mjs'
import { escapeHtml as esc, renderPage } from './layout.mjs'
import { rawData } from './taste-report.mjs'

const list = (items) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`
const LETTERS = 'ABCDEFGHJKLMNOPQRST'
const win = (v) => Math.round(v * 100) + '%'
const points = (v) => (v * 100).toFixed(2)

export const THEMES = {
  'life-and-death': ['Life and death', 'save or kill a group'],
  semeai: ['Capturing race', 'semeai'],
  tesuji: ['Clever local move', 'tesuji'],
  'atari-capture': ['Direct capture', 'atari'],
  'ladder-net': ['Ladder or net', 'chase or trap stones'],
  endgame: ['Endgame', 'final points'],
  ko: ['Ko', 'repeated capture'],
}
export const SOURCES = {
  selfplay_9x9: ['KataGo self-play', '9×9'],
  selfplay_13x13: ['KataGo self-play', '13×13'],
  selfplay_19x19: ['KataGo self-play', '19×19'],
  'template:corner_net_geta': ['Classic pattern', 'corner net'],
  'template:connect_under_monkey': ['Classic pattern', 'connect underneath'],
}
const GRADES = { '10k': ['10k', '4 looks'], '5k': ['5k', '16 looks'], '1k': ['1k', '64 looks'], '3d+': ['3d+', 'more than 64 looks'] }
export const SIZES = { 9: ['9×9', 'small'], 13: ['13×13', 'medium'], 19: ['19×19', 'full size'] }

export function bars(title, counts, names, total, order) {
  // Grades run easiest to hardest; everything else runs largest to smallest.
  const rows = order ? order.map((k) => [k, counts[k]]) : names === GRADES ? Object.keys(GRADES).map((k) => [k, counts[k]]) : Object.entries(counts).sort((x, y) => y[1] - x[1])
  return `<figure class="pz-bars"><figcaption>${esc(title)}</figcaption>
    <dl>${rows
      .map(([key, n]) => {
        const [name, note] = names[key]
        return `<div><dt>${esc(name)} ${note ? `<small>${esc(note)}</small>` : ''}</dt><dd><span class="track" aria-hidden="true"><i style="width:${(n / total) * 100}%"></i></span><b>${n}</b></dd></div>`
      })
      .join('')}</dl></figure>`
}

/** A real position from the bank: the right move and its traps, drawn at 1 unit per intersection. */
function board({ board_size: n, initial_stones, solution_move, traps }) {
  const at = (move) => ({ x: LETTERS.indexOf(move[0]) + 1, y: n + 1 - Number(move.slice(1)) })
  const lines = Array.from({ length: n }, (_, i) => `M1 ${i + 1}H${n}M${i + 1} 1V${n}`).join('')
  const mark = (move, text, tone) => {
    const { x, y } = at(move)
    return `<g class="${tone}"><circle cx="${x}" cy="${y}" r=".44"/><text x="${x}" y="${y}" dy=".19">${text}</text></g>`
  }
  return `<svg class="pz-board" viewBox="0.3 0.3 ${n + 0.4} ${n + 0.4}" role="img" aria-label="A 9 by 9 Go board with Black to play. The right move is ${solution_move}. The traps are ${traps.map((t) => t.move).join(', ')}.">
    <path d="${lines}"/>
    ${initial_stones.map(([color, move]) => { const { x, y } = at(move); return `<circle class="is-${color === 'B' ? 'black' : 'white'}" cx="${x}" cy="${y}" r=".46"/>` }).join('')}
    ${mark(solution_move, '✓', 'is-answer')}
    ${traps.map((t, i) => mark(t.move, 'ABC'[i], 'is-trap')).join('')}
  </svg>`
}

export function renderPuzzleReport(e) {
  const s = e.summary
  const { checked, example } = e.puzzle_bank
  const { puzzle: p, puzzles_where_quick_guess_preferred_a_trap: tempting } = example
  const drop = s.reject_stats
  const funnel = [
    ['Kept', s.count, 'Passed every limit', 'is-kept'],
    ['Too close to call', drop.ambiguous_gap_lt_25, 'Second-best move was within 25 points', 'is-close'],
    ['Already losing', drop.best_losing, 'Even the best move won less than half the time', 'is-losing'],
  ]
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
      <p class="pz-note">A bigger bank is out: <a href="/experiments/moku-katago-puzzles-v5">1,044 Go puzzles</a>. The step between was <a href="/experiments/moku-katago-puzzles-v2">475</a>.</p>
      <p class="pz-note">In Go, “k” grades are for learners and “d” grades are for experts. A 10k puzzle is easier than a 1k one.</p>

      <section aria-labelledby="example"><h2 id="example">One puzzle from the bank</h2>
        <div class="pz-example">
          ${board(p)}
          <div>
            <p>Black to play, and ${esc(p.solution_move)} is the right move. At first glance KataGo itself preferred ${esc(p.traps[0].move)}, then searched further and changed its mind.</p>
            <table class="tc-scores"><caption>Black’s chance of winning after each move</caption>
              <tbody><tr class="is-answer"><th scope="row"><i>✓</i>${esc(p.solution_move)}, the right move</th><td><b>${win(p.winrate_best)}</b></td></tr>
              ${p.traps.map((t, i) => `<tr class="is-trap"><th scope="row"><i>${'ABC'[i]}</i>${esc(t.move)}, a trap</th><td><b>${win(t.winrate)}</b></td></tr>`).join('')}</tbody></table>
            <p class="pz-note">We picked a tricky one. In only ${tempting} of ${s.count} puzzles did KataGo’s first guess prefer a trap to the right move.</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="quality"><h2 id="quality">How clear are the answers?</h2>
        <dl class="tc-tiles">
          <div><dt>Lead over the second-best move</dt><dd><b>${points(s.avg_winrate_gap)}</b><small>points of win chance, on average</small></dd></div>
          <div><dt>Lead over passing</dt><dd><b>${points(s.avg_winrate_lead_vs_pass)}</b><small>points of win chance, on average</small></dd></div>
          <div><dt>Traps per puzzle</dt><dd><b>${s.avg_traps_per_puzzle}</b><small>wrong moves with a worked-out punishment</small></dd></div>
        </dl>
      </section>

      <section aria-labelledby="funnel"><h2 id="funnel">${checked} positions checked, ${checked - s.count} thrown out</h2>
        <div class="pz-funnel" aria-hidden="true">${funnel.map(([, n, , tone]) => `<i class="${tone}" style="flex:${n}"></i>`).join('')}</div>
        <dl class="pz-funnel-key">${funnel.map(([name, n, why, tone]) => `<div class="${tone}"><dt><i aria-hidden="true"></i>${name}</dt><dd><b>${n}</b> ${why}</dd></div>`).join('')}</dl>
      </section>

      <section aria-labelledby="inside"><h2 id="inside">What is in the bank</h2>
        <div class="pz-grid">
          ${bars('Theme', s.by_tactical_tag, THEMES, s.count)}
          ${bars('Where it came from', s.by_source, SOURCES, s.count)}
          ${bars('Board size', s.by_board_size, SIZES, s.count)}
          ${bars('Grade, by how much search KataGo needed', s.by_rank_tier, GRADES, s.count)}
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
