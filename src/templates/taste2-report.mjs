/** Design-critic Stage 2 report. Every figure is read from the ledger, a copy of stage2_metrics.json. */
import { FINDINGS } from '../data/findings.mjs'
import { facts, renderReceiptAndRepro } from './experiments.mjs'
import { escapeHtml as esc, renderPage } from './layout.mjs'
import { chart, rawData } from './taste-report.mjs'

const list = (items) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`
const pct = (v) => (v * 100).toFixed(2) + '%'
const d4 = (v) => (v === undefined ? 'n/a' : v.toFixed(4))
const right = (r) => Math.round(r.acc * r.n_pairs)
const CHARTS = ['pairs', 'macro', 'ece_raw']
const INVALID = ['stage2_pk_late_3vis', 'stage2_pk_late_4way']
const OLD = 'stage0_dom'
const JOINT = 'stage2_triple_dom_joint'
const WEIGHTED = 'stage2_triple_dom_weighted'
const VISION = 'stage2_triple_vision'

/** A score table: `columns` are [heading, small heading, value(v), 'max' | 'min', format, small(v)]. */
function table(e, caption, rows, columns) {
  const best = columns.map(([, , get, pick]) => pick && Math[pick](...rows.map(([, v]) => get(v)).filter((n) => n !== undefined)))
  return `<table class="tc-scores"><caption>${esc(caption)}</caption>
    <thead><tr><td></td>${columns.map(([head, small]) => `<th scope="col">${head} <small>${small}</small></th>`).join('')}</tr></thead>
    <tbody>${rows
      .map(
        ([key, v]) => `<tr><th scope="row">${esc(e.taste_critic.variants[key][0])}</th>${columns
          .map(([, , get, , format, small], i) => `<td class="${best[i] !== undefined && get(v) === best[i] ? 'is-best' : ''}"><b>${format(get(v))}</b>${small ? `<small>${small(v)}</small>` : ''}</td>`)
          .join('')}</tr>`,
      )
      .join('')}</tbody></table>`
}

function scores(e, id) {
  const { variants } = e.taste_critic.benchmarks[id]
  const rows = Object.keys(e.taste_critic.variants).map((key) => [key, variants[key]])
  return table(e, `Benchmark ${id.toUpperCase()}, all ${rows.length} versions. Best in each column is in bold. Log-loss punishes being confidently wrong; the smaller figure under it is the Brier score. Simple averages have no corrected scores.`, rows, [
    ['All pairs', 'micro', (v) => v.pair_acc_micro, 'max', pct, (v) => `${v.n_correct}/${v.n_total}`],
    ['Round avg.', 'macro', (v) => v.pair_acc_macro_arena, 'max', pct],
    ['Log-loss', 'corrected', (v) => v.pair_log_loss_iso, 'min', d4, (v) => (v.brier_iso === undefined ? '' : d4(v.brier_iso))],
    ['Conf. error', 'raw ECE', (v) => v.ece_raw, 'min', d4],
  ])
}

function keepOrReject(e, id) {
  const b = e.taste_critic.benchmarks[id]
  const rows = Object.entries(b.pass_kill).filter(([key]) => !INVALID.includes(key)).sort((x, y) => y[1].roc_auc - x[1].roc_auc)
  return table(e, `Benchmark ${id.toUpperCase()}: ${b.designs} designs from ${b.rounds} rounds`, rows, [
    ['AUC', '0.5 = chance', (v) => v.roc_auc, 'max', d4],
    ['Accuracy', 'share right', (v) => v.acc, 'max', d4],
    ['F1', 'balance', (v) => v.f1, 'max', d4],
  ])
}

function confidence(e, id) {
  const { variants } = e.taste_critic.benchmarks[id]
  return table(e, `Benchmark ${id.toUpperCase()}: confidence error (ECE). Lower is better`, [VISION, JOINT, WEIGHTED, OLD].map((key) => [key, variants[key]]), [
    ['Raw', 'as trained', (v) => v.ece_raw, 'min', d4],
    ['Temperature', 'corrected', (v) => v.ece_temp, 'min', d4],
    ['Isotonic', 'corrected', (v) => v.ece_iso, 'min', d4],
  ])
}

function rounds(e) {
  const { variants } = e.taste_critic.benchmarks.a
  const keys = [OLD, JOINT, WEIGHTED]
  const names = Object.entries(variants[OLD].per_arena).sort((x, y) => y[1].n_pairs - x[1].n_pairs)
  const cell = (key, round, of) => {
    const n = right(variants[key].per_arena[round])
    const was = right(variants[OLD].per_arena[round])
    return `<td class="${n > was ? 'is-up' : n < was ? 'is-down' : ''}"><b>${n}/${of}</b></td>`
  }
  return `<table class="tc-scores tc-rounds"><caption>Winners picked in each round of Benchmark A. Blue is better than the earlier critic, red is worse</caption>
    <thead><tr><td></td>${keys.map((k) => `<th scope="col">${esc(e.taste_critic.variants[k][0]).replace(', ', ',<br>')}</th>`).join('')}</tr></thead>
    <tbody>${names.map(([round, { n_pairs: of }]) => `<tr><th scope="row">${esc(e.taste_critic.rounds[round])}</th>${keys.map((k) => cell(k, round, of)).join('')}</tr>`).join('')}</tbody></table>`
}

export function renderTaste2Report(e) {
  const { a, b } = e.taste_critic.benchmarks
  const [oldA, jointA, weightedA] = [OLD, JOINT, WEIGHTED].map((k) => a.variants[k])
  const [oldB, jointB, weightedB] = [OLD, JOINT, WEIGHTED].map((k) => b.variants[k])
  const added = oldB.per_arena.wave2_lean_arena
  const big = oldA.per_arena.wave1_track_a
  const outside = (v) => v.n_correct - right(v.per_arena.wave1_track_a)
  const others = a.pairs - big.n_pairs
  const average = b.variants.stage1_late_dom_dual_50_50
  const visionA = a.variants[VISION]
  const visionB = b.variants[VISION]
  return renderPage({
    title: e.title,
    description: e.takeaway,
    canonicalPath: `/experiments/${e.slug}`,
    stylesheet: ['/assets/council.css', '/assets/gpu-reports.css'],
    bodyHtml: `
    <article class="workbench cn tc">
      <h1>${esc(e.title)}</h1>
      <p class="cn-answer">${esc(e.takeaway)}</p>
      ${chart(e, 'b', CHARTS)}
      ${facts(e)}
      <p>Our taste critic looks at two designs and predicts which one won a past blind comparison. The earlier critic reads only page structure, the code behind a page. This test adds DINOv2-Large to the two image models from <a href="/experiments/taste-critic-stage1">our first test</a>.</p>

      <section aria-labelledby="bench-b"><h2 id="bench-b">Benchmark B: ${b.pairs} pairs from ${b.rounds} rounds</h2>
        <p>The best version got ${pct(weightedB.pair_acc_micro)} of pairs right (${weightedB.n_correct}/${b.pairs}). A close relative got ${pct(jointB.pair_acc_micro)} (${jointB.n_correct}/${b.pairs}) and the earlier critic ${pct(oldB.pair_acc_micro)} (${oldB.n_correct}/${b.pairs}). A plain average of page structure and only two image models got ${average.n_correct}, so the third model adds little here.</p>
        <div class="tc-warn"><h3>${added.n_pairs} of these pairs do not tell the versions apart</h3>
          <p>Every version scored ${added.n_pairs} out of ${added.n_pairs} on the round Benchmark B adds, with a log-loss of ${added.log_loss}. That is what a pure 50/50 guess scores, so they look like ties counted as right. Without them, the best version has ${weightedB.n_correct - added.n_pairs} of ${b.pairs - added.n_pairs} and the earlier critic ${oldB.n_correct - added.n_pairs}.</p></div>
        ${scores(e, 'b')}
      </section>

      <section aria-labelledby="bench-a"><h2 id="bench-a">Benchmark A: the original ${a.pairs} pairs</h2>
        <p>This is the test the earlier critic was first scored on: ${a.designs} designs from ${a.rounds} rounds. The two new versions got ${pct(jointA.pair_acc_micro)} (${jointA.n_correct}/${a.pairs}) and ${pct(weightedA.pair_acc_micro)} (${weightedA.n_correct}/${a.pairs}). The earlier critic got ${pct(oldA.pair_acc_micro)} (${oldA.n_correct}/${a.pairs}).</p>
        ${chart(e, 'a', CHARTS)}
        ${scores(e, 'a')}
      </section>

      <section aria-labelledby="rounds"><h2 id="rounds">Nearly all the gain is in one round</h2>
        <p>A round is one past design contest. Wave 1 is the largest, with ${big.n_pairs} of the ${a.pairs} pairs. There, the new versions got ${right(jointA.per_arena.wave1_track_a)} and ${right(weightedA.per_arena.wave1_track_a)} right against ${right(big)}. On the other ${others} pairs they got ${outside(jointA)} and ${outside(weightedA)}, against ${outside(oldA)}.</p>
        ${rounds(e)}
      </section>

      <section aria-labelledby="keep"><h2 id="keep">Keep or reject a single design</h2>
        <p>Here the critic sees one design and says whether it was kept. AUC is the chance that it ranks a kept design above a rejected one. Three image models plus page structure came first in both benchmarks. In Benchmark B the lead is tiny: OpenCLIP alone scored ${d4(b.pass_kill.openclip.roc_auc)}, against ${d4(b.pass_kill[JOINT].roc_auc)}.</p>
        <div class="tc-pair">${keepOrReject(e, 'b')}${keepOrReject(e, 'a')}</div>
        <div class="tc-warn"><h3>Two scores are invalid and left out above</h3>
          <p>The code that averages several critics for this test, <code>eval_pk_late_fusion</code>, has a known indexing bug. Do not use these numbers. They need a clean rerun.</p>
          <table class="tc-scores tc-invalid"><caption>Invalid results, shown only so the file can be checked</caption>
            <thead><tr><td></td>${['B', 'A'].map((id) => `<th scope="col">AUC <small>Bench. ${id}</small></th><th scope="col">Accuracy <small>Bench. ${id}</small></th>`).join('')}</tr></thead>
            <tbody>${INVALID.map((key) => `<tr><th scope="row"><code>${key}</code></th>${[b, a].map((x) => `<td><b>${d4(x.pass_kill[key].roc_auc)}</b></td><td><b>${d4(x.pass_kill[key].acc)}</b></td>`).join('')}</tr>`).join('')}</tbody></table></div>
      </section>

      <section aria-labelledby="sure"><h2 id="sure">Which critic knows how sure to be?</h2>
        <p>Three image models without page structure had the most honest confidence as trained: an error of ${d4(visionA.ece_raw)} in Benchmark A and ${d4(visionB.ece_raw)} in B. They also picked fewer winners (${visionB.n_correct}/${b.pairs} in B). The two versions that picked the most were far off, from ${d4(Math.min(weightedA.ece_raw, jointA.ece_raw, weightedB.ece_raw, jointB.ece_raw))} to ${d4(Math.max(weightedA.ece_raw, jointA.ece_raw, weightedB.ece_raw, jointB.ece_raw))}. Correcting confidence afterwards helped those two. Temperature correction made the image-only version worse.</p>
        <div class="tc-pair">${confidence(e, 'b')}${confidence(e, 'a')}</div>
      </section>

      <section aria-labelledby="limits"><h2 id="limits">What this does not show</h2>${list(FINDINGS[e.slug].limitations)}</section>
      ${renderReceiptAndRepro(e)}
      <details><summary>Controls and method</summary><h3>Controls</h3>${list(e.controls)}<h3>Method</h3>${list(e.method)}
        <h3>Names in the results file</h3><dl class="tc-names">${Object.entries(e.taste_critic.variants).map(([key, [label, about]]) => `<div><dt>${esc(key)}</dt><dd>${esc(label)}. ${esc(about)}.</dd></div>`).join('')}</dl></details>
      ${rawData(e)}
      <a class="return" href="/">All experiments</a>
    </article>`,
  })
}
