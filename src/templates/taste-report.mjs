/** Design-critic report. Two benchmarks, never mixed; every figure is read from the ledger. */
import { FINDINGS } from '../data/findings.mjs'
import { facts, graphic, renderReceiptAndRepro } from './experiments.mjs'
import { escapeHtml as esc, renderPage } from './layout.mjs'

const list = (items) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`
const p2 = (v) => v.toFixed(2) + '%'
const COIN_FLIP = Math.log(2)

export function chart(e, id, measures = ['pairs', 'macro', 'log_loss', 'lever2_pairs']) {
  const keys = measures.map((k) => `${id}_${k}`)
  return `<section class="evidence" aria-label="Benchmark ${id.toUpperCase()} chart">
    ${keys.map((key, i) => graphic(e, key, i)).join('')}
    <div class="switch" role="group" aria-label="Compare measures in Benchmark ${id.toUpperCase()}">
    ${keys.map((key, i) => `<button aria-controls="${e.slug}-${key}" aria-pressed="${!i}">${esc(e.metrics[key].short)}</button>`).join('')}
    </div>
  </section>`
}

function scores(e, id) {
  const { pairs } = e.taste_critic.benchmarks[id]
  const best = (key, pick) => pick(...e.series.map((r) => r[key]))
  const cell = (r, key, text, pick, small = '') =>
    `<td class="${r[key] === best(key, pick) ? 'is-best' : ''}"><b>${text}</b>${small ? `<small>${small}</small>` : ''}</td>`
  return `<table class="tc-scores"><caption>Benchmark ${id.toUpperCase()}, all ${e.series.length} versions. Best in each column is in bold. Log-loss punishes being confidently wrong, so lower is better.</caption>
    <thead><tr><td></td><th scope="col">All pairs <small>micro</small></th><th scope="col">Round avg. <small>macro</small></th><th scope="col">Log-loss <small>low wins</small></th><th scope="col">LEVER-2 <small>2 pairs</small></th></tr></thead>
    <tbody>${e.series
      .map(
        (r) => `<tr><th scope="row">${esc(r.label)}</th>
        ${cell(r, `${id}_micro`, p2(r[`${id}_micro`]), Math.max, `${r[`${id}_pairs`]}/${pairs}`)}
        ${cell(r, `${id}_macro`, p2(r[`${id}_macro`]), Math.max)}
        ${cell(r, `${id}_log_loss`, r[`${id}_log_loss`].toFixed(4), Math.min)}
        ${cell(r, `${id}_lever2`, r[`${id}_lever2`].toFixed(0) + '%', Math.max, `${r[`${id}_lever2_pairs`]}/2`)}</tr>`,
      )
      .join('')}</tbody></table>`
}

/** Benchmark A, round by round: where the image models gained and lost against the earlier critic. */
function rounds(e) {
  const { variants } = e.taste_critic.benchmarks.a
  const right = (r) => Math.round(r.acc * r.n_pairs)
  const before = variants.stage0_control.per_arena
  const after = variants.stage1a_vision_ens.per_arena
  const rows = Object.keys(before)
    .map((key) => ({ key, of: before[key].n_pairs, was: right(before[key]), now: right(after[key]) }))
    .sort((x, y) => Math.abs(y.now - y.was) - Math.abs(x.now - x.was) || y.of - x.of)
  const change = (d) => (d ? `${d > 0 ? '+' : '−'}${Math.abs(d)}` : 'Same')
  return {
    rows,
    html: `<table class="tc-scores tc-rounds"><caption>Winners picked in each round of Benchmark A, by the earlier critic and by both image models together</caption>
    <thead><tr><td></td><th scope="col">Earlier critic</th><th scope="col">Image models</th><th scope="col">Change</th></tr></thead>
    <tbody>${rows
      .map((r) => `<tr><th scope="row">${esc(e.taste_critic.rounds[r.key])}</th><td><b>${r.was}/${r.of}</b></td><td><b>${r.now}/${r.of}</b></td><td class="${r.now > r.was ? 'is-up' : r.now < r.was ? 'is-down' : ''}"><b>${change(r.now - r.was)}</b></td></tr>`)
      .join('')}</tbody></table>`,
  }
}

export function renderTasteReport(e) {
  const url = `/experiments/${e.slug}`
  const { a, b } = e.taste_critic.benchmarks
  const row = (key) => e.series.find((r) => r.model === key)
  const old = row('stage0_control')
  const images = row('stage1a_vision_ens')
  const blend = row('stage1b_late_fusion_50_50')
  const adapter = row('stage1c_gpu_adapter')
  const { rows, html } = rounds(e)
  const gained = rows.filter((r) => r.now > r.was)
  const lost = rows.filter((r) => r.now < r.was)
  const total = (rs) => rs.reduce((n, r) => n + Math.abs(r.now - r.was), 0)
  const names = (rs) => rs.map((r) => e.taste_critic.rounds[r.key]).join(' and ')
  const added = e.summary.added_round
  return renderPage({
    title: e.title,
    description: e.takeaway,
    canonicalPath: url,
    stylesheet: ['/assets/council.css', '/assets/gpu-reports.css'],
    bodyHtml: `
    <article class="workbench cn tc">
      <h1>${esc(e.title)}</h1>
      <p class="cn-answer">${esc(e.takeaway)}</p>
      <p>Our taste critic looks at two designs and predicts which one won a past blind comparison. We tried seven new versions that use image models to read screenshots.</p>
      ${facts(e)}

      <section aria-labelledby="bench-a"><h2 id="bench-a">Benchmark A: ${a.pairs} pairs from ${a.rounds} rounds</h2>
        <p>A round is one earlier design contest, such as LEVER-2. The best blends picked ${blend.a_pairs} winners. The earlier critic picked ${old.a_pairs}. A gap of ${blend.a_pairs - old.a_pairs} pairs is too small to call a win.</p>
        ${chart(e, 'a')}
        ${scores(e, 'a')}
      </section>

      <section aria-labelledby="rounds"><h2 id="rounds">Image models did better on small rounds, worse on the big one</h2>
        <p>Count every round equally and the two image models together lead by ${(images.a_macro - old.a_macro).toFixed(2)} points (${p2(images.a_macro)} against ${p2(old.a_macro)}). That lead rests on ${total(gained)} extra pairs, in ${names(gained)}. In ${names(lost)}, the largest round, they got ${total(lost)} fewer right.</p>
        ${html}
        <p><b>LEVER-2 went from ${old.a_lever2}% to ${images.a_lever2}% only for the three image-only versions.</b> That is one pair becoming two. Every version that mixed in the earlier critic’s inputs stayed at ${blend.a_lever2}%, and so did the trained adapter.</p>
      </section>

      <section aria-labelledby="failed"><h2 id="failed">What failed: the trained adapter</h2>
        <p>Training a small network on the image features made the critic worse. It came last on pairs right, round average and log-loss in both benchmarks. The likely cause is overfitting: it learned its training rounds too closely to judge a new one.</p>
        <dl class="tc-tiles">
          <div><dt>Pairs right, Benchmark A</dt><dd><b>${adapter.a_pairs}/${a.pairs}</b><small>Earlier critic: ${old.a_pairs}/${a.pairs}</small></dd></div>
          <div><dt>Round average, Benchmark A</dt><dd><b>${p2(adapter.a_macro)}</b><small>Earlier critic: ${p2(old.a_macro)}</small></dd></div>
          <div><dt>Log-loss, Benchmark A</dt><dd><b>${adapter.a_log_loss.toFixed(4)}</b><small>Always guessing 50/50: ${COIN_FLIP.toFixed(4)}. Lower is better.</small></dd></div>
        </dl>
      </section>

      <section aria-labelledby="bench-b"><h2 id="bench-b">Benchmark B: a different test with ${b.pairs} pairs</h2>
        <p>Benchmark B adds one round of ${added.designs} designs and ${added.pairs} pairs, then refits every version. Compare versions within B only. A score here is not progress on Benchmark A.</p>
        <div class="tc-warn"><h3>The ${added.pairs} added pairs do not tell the versions apart</h3>
          <p>Every version, even the failed adapter, scored ${added.pairs} out of ${added.pairs} on them with a log-loss of ${b.variants.stage1c_gpu_adapter.per_arena.wave2_lean_arena.log_loss}. That is the log-loss of a pure 50/50 guess. So these look like ties that were counted as right, though the results file has no pair-by-pair answers to confirm it. On the other ${a.pairs} pairs, the 50/50 blend got ${blend.b_pairs_without_added} right and the earlier critic ${old.b_pairs_without_added}.</p></div>
        ${chart(e, 'b')}
        ${scores(e, 'b')}
      </section>

      <section aria-labelledby="limits"><h2 id="limits">What this does not show</h2>${list(FINDINGS[e.slug].limitations)}
        <p class="pz-after">We have since added a third image model. <a href="/experiments/taste-critic-stage2">See the next test</a>.</p></section>
      ${renderReceiptAndRepro(e)}
      <details><summary>Controls and method</summary><h3>Controls</h3>${list(e.controls)}<h3>Method</h3>${list(e.method)}
        <h3>Names in the results file</h3><dl class="tc-names">${Object.entries(e.taste_critic.variants).map(([key, [label, about]]) => `<div><dt>${esc(key)}</dt><dd>${esc(label)}. ${esc(about)}.</dd></div>`).join('')}</dl></details>
      ${rawData(e)}
      <a class="return" href="/">All experiments</a>
    </article>`,
  })
}

/** The ledger to download or copy, and the committed files behind it. */
export function rawData(e) {
  const json = `/experiments/${e.slug}.json`
  return `<details><summary>Data and code</summary>
    <div class="actions"><a download href="${json}">Download JSON</a><button data-copy aria-live="polite">Copy JSON</button><a href="${json}">View JSON</a><a href="/api/experiments/${e.slug}">API record</a></div>
    <div class="artifact-links">${e.artifact_links.slice(1).map((l) => `<a class="artifact-link" href="${esc(l)}">${esc(l.split('/').pop())}</a>`).join('')}</div>
    <pre id="raw-ledger-json" tabindex="0" aria-label="Experiment JSON">${esc(JSON.stringify(e, null, 2))}</pre>
  </details>`
}
