/**
 * Visual-first report for a model × thinking-effort sweep. Every number is read from the
 * ledger, which export-ledger.py builds from the recorded runs.
 */

import { fold, list, table } from './audio-report.mjs'
import { facts, renderReceiptAndRepro, renderSynthesis } from './experiments.mjs'
import { escapeHtml as esc, renderPage } from './layout.mjs'

const EFFORTS = ['low', 'medium', 'high']
const money = (v, d = 2) => '$' + v.toFixed(d)
const int = (v) => Math.round(v).toLocaleString('en-US')
const secs = (v) => (v >= 100 ? `${(v / 60).toFixed(1)} min` : `${Math.round(v)} s`)
const fam = (arm) => (arm.model.includes('opus') ? 'opus' : 'sonnet')
const cap = (s) => s[0].toUpperCase() + s.slice(1)
const name = (arm) => `${cap(fam(arm))} ${arm.effort}`
const label = (id) => cap(id.replace('-', ' '))

const tiles = (items) =>
  `<dl class="ar-tiles">${items
    .map((t) => `<div class="ar-tile ${t.tone || ''}"><dt>${esc(t.label)}</dt><dd><b>${esc(t.value)}</b><small>${esc(t.note)}</small></dd></div>`)
    .join('')}</dl>`

/** Two connected low → medium → high lines, one per model. */
function curve({ id, title, sub, arms, x, y, xDomain, yDomain, xTicks, yTicks, xLabel, yLabel, xFmt, yFmt, describe, note, first }) {
  const px = (v) => ((v - xDomain[0]) / (xDomain[1] - xDomain[0])) * 100
  const py = (v) => 100 - ((v - yDomain[0]) / (yDomain[1] - yDomain[0])) * 100
  const active = arms.find((a) => a.arm === first)
  const attrs = (a) =>
    `type="button" data-inspect-row data-inspect-key="${a.arm}" data-inspect-text="${esc(describe(a))}" aria-pressed="${a === active}"`
  const line = (f) =>
    arms
      .filter((a) => fam(a) === f)
      .map((a, i) => `${i ? 'L' : 'M'}${px(x(a)).toFixed(2)} ${py(y(a)).toFixed(2)}`)
      .join(' ')
  return `<figure class="ar-figure" id="${id}" data-inspect>
    <figcaption><b>${esc(title)}</b><span>${esc(sub)}</span></figcaption>
    <div class="ar-scatter-wrap">
      <div class="ar-scatter">
        <span class="ar-ylabel" aria-hidden="true">${esc(yLabel)}</span>
        <div class="ar-plot">
          ${yTicks.map((t) => `<span class="ar-ygrid" style="top:${py(t)}%" aria-hidden="true"><i>${esc(yFmt(t))}</i></span>`).join('')}
          ${xTicks.map((t) => `<span class="ar-xtick" style="left:${px(t)}%" aria-hidden="true">${esc(xFmt(t))}</span>`).join('')}
          <svg class="ar-front" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${['opus', 'sonnet'].map((f) => `<path class="ef-line ef-${f}" d="${line(f)}" vector-effect="non-scaling-stroke"/>`).join('')}</svg>
          ${arms
            .map(
              (a) =>
                `<button ${attrs(a)} class="ar-point ef-mark ef-at-${a.effort} ef-${fam(a)}${a === active ? ' is-active' : ''}" style="left:${px(x(a))}%;top:${py(y(a))}%" aria-label="${esc(describe(a))}"><span>${a.effort[0].toUpperCase()}</span></button>`,
            )
            .join('')}
        </div>
        <span class="ar-xlabel" aria-hidden="true">${esc(xLabel)}</span>
      </div>
      <ol class="ar-keys">${arms
        .map(
          (a) =>
            `<li><button ${attrs(a)} class="ar-key${a === active ? ' is-active' : ''}"><i class="ef-mark ef-${fam(a)}" aria-hidden="true">${a.effort[0].toUpperCase()}</i><span>${esc(name(a))}</span><b>${esc(yFmt(y(a), true))}</b><b>${esc(xFmt(x(a), true))}</b></button></li>`,
        )
        .join('')}</ol>
    </div>
    <p class="ar-readout" data-chart-readout aria-live="polite">${esc(describe(active))}</p>
    <p class="ar-note">${esc(note)}</p>
  </figure>`
}

/** One mark per run, so a rare bad report cannot hide in an average. */
const state = (t) => (t.found < t.planted ? 'short' : t.valid_json ? 'clean' : 'broken')

function reliability(s) {
  const rows = s.arms
    .map((a) => {
      const runs = s.pdf_trials.filter((t) => t.arm === a.arm)
      const count = (k) => runs.filter((t) => state(t) === k).length
      const problems = [count('broken') && `${count('broken')} broken`, count('short') && `${count('short')} short`].filter(Boolean).join(', ')
      return `<li><span class="ar-row-name"><i class="ef-dot ef-${fam(a)}" aria-hidden="true"></i>${esc(name(a))}</span>
        <span class="ef-runs" role="img" aria-label="${esc(`${name(a)}: ${count('clean')} of ${runs.length} reports complete and usable${problems ? `; ${problems}` : ''}`)}">${runs
          .map((t) => `<i class="ef-${fam(a)} is-${state(t)}"></i>`)
          .join('')}</span>
        <span class="ar-row-val"><b>${count('clean')}/${runs.length}</b>${problems ? `<small>${esc(problems)}</small>` : ''}</span></li>`
    })
    .join('')
  return `<figure class="ar-figure" id="policies">
    <figcaption><b>Policy comparisons: can you use the report as it arrives?</b><span>One mark per run.</span></figcaption>
    <ul class="ar-rows ef-run-rows">${rows}</ul>
    <ul class="ar-legend"><li><i class="ef-key is-clean"></i>Complete</li><li><i class="ef-key is-broken"></i>Complete, but the data file was malformed</li><li><i class="ef-key is-short"></i>Stopped after 1 of 16 changes, with no warning</li></ul>
    <p class="ar-note">${esc(s.reliability_note)}</p>
  </figure>`
}

function matrix(s) {
  const cell = (task, a) => {
    const t = s.code_trials.filter((x) => x.task === task.id && x.arm === a.arm)
    const passed = t.filter((x) => x.pass_first).length
    const v = t.flatMap((x) => Object.values(x.review))
    const mean = v.length ? v.reduce((p, c) => p + c, 0) / v.length : 0
    const ok = passed === t.length
    return `<td class="${ok ? 'is-hit' : 'is-miss'}" style="--miss:${ok ? 0 : 100}%;--q:${Math.round(((mean - 1) / 4) * 100)}%"><b>${mean.toFixed(1)}</b><small>${passed}/${t.length} pass</small></td>`
  }
  return `<figure class="ar-figure" id="tasks">
    <figcaption><b>Coding, task by task</b><span>Blind review score out of 5, and how many first attempts passed the hidden tests.</span></figcaption>
    <table class="ar-matrix ef-matrix">
      <thead><tr><th scope="col">Real change</th>${s.arms.map((a) => `<th scope="col"><span class="ef-${fam(a)}-text">${cap(fam(a))}</span><span>${a.effort === 'medium' ? 'med' : a.effort}</span></th>`).join('')}</tr></thead>
      <tbody>${s.tasks.map((t) => `<tr><th scope="row">${esc(t.short)}<small>${esc(t.lang)}</small></th>${s.arms.map((a) => cell(t, a)).join('')}</tr>`).join('')}</tbody>
      <tfoot><tr><th scope="row">Average</th>${s.arms.map((a) => `<td>${a.code.review_mean.toFixed(1)}</td>`).join('')}</tr></tfoot>
    </table>
    <p class="ar-note">Darker means a higher score. Reviewers saw shuffled, unlabeled code. The change people actually merged scored ${s.review_controls['merged-fix'].mean.toFixed(1)} on the same scale; a copy with a planted bug scored ${s.review_controls['known-bad'].mean.toFixed(1)}. ${esc(s.matrix_note)}</p>
  </figure>`
}

function speed(s) {
  const max = Math.max(...s.arms.map((a) => a.code.model_sec_p50))
  const pmax = Math.max(...s.arms.map((a) => a.pdf.wall_sec_p50))
  const rows = (get, m) =>
    s.arms
      .map(
        (a) => `<li><span class="ar-row-name">${esc(name(a))}</span><span class="ar-bar" aria-hidden="true"><i class="ef-bar ef-${fam(a)}" style="width:${(get(a) / m) * 100}%"></i></span><span class="ar-row-val"><b>${esc(secs(get(a)))}</b></span></li>`,
      )
      .join('')
  return `<figure class="ar-figure" id="speed">
    <figcaption><b>Waiting time</b><span>Typical run. Shorter is faster.</span></figcaption>
    <div class="ef-two"><div><h3>One coding task (model time)</h3><ul class="ar-rows">${rows((a) => a.code.model_sec_p50, max)}</ul></div>
    <div><h3>One policy pair</h3><ul class="ar-rows">${rows((a) => a.pdf.wall_sec_p50, pmax)}</ul></div></div>
    <p class="ar-note">Coding time counts the model only. Running each project’s own tests on a shared machine added minutes that say nothing about the model; the full wall-clock times are in the record.</p>
  </figure>`
}

function planUse(s) {
  const pct = (v) => (v[0] === v[1] ? `${v[0].toFixed(1)}%` : `${v[0].toFixed(1)}–${v[1].toFixed(1)}%`)
  return `<section class="ar-figure" id="plan" aria-labelledby="plan-h">
    <h2 id="plan-h">How much of a plan does it use?</h2>
    <p class="ar-lead">An estimate of the weekly Claude Max limit used by 100 jobs. Anthropic shows only one whole-number percentage for the account, so this cannot be measured per setup.</p>
    ${table(
      'Estimated share of the weekly limit, and typical tokens per job',
      ['Setup', '100 coding tasks', '100 policy pairs', 'Coding tokens in / out', 'Policy tokens in / out'],
      s.arms.map((a) => [name(a), pct(a.plan.per_100_coding_pct), pct(a.plan.per_100_policies_pct), `${int(a.code.input_tokens_p50)} / ${int(a.code.output_tokens_p50)}`, `${int(a.plan.policy_input_tokens_p50)} / ${int(a.pdf.output_tokens_p50)}`]),
    )}
    <p class="ar-note">All our runs together moved the limit by ${s.plan_use.points_moved} points. We split that by list price. The range shows re-read text counted at the cached rate and in full.</p>
  </section>`
}

function served(s) {
  const rows = new Map()
  for (const r of s.served) {
    const key = [r.requested, r.effort, r.served].join()
    const row = rows.get(key) || { ...r, code: 0, pdf: 0, 'pdf-format-check': 0 }
    row[r.kind] += r.responses
    rows.set(key, row)
  }
  return table(
    'Model asked for against the model that answered',
    ['Asked for', 'Answered by', 'Coding', 'Policies', 'Format follow-up', 'Match'],
    [...rows.values()].sort((a, b) => a.requested.localeCompare(b.requested) || EFFORTS.indexOf(a.effort) - EFFORTS.indexOf(b.effort)).map((r) => [`${r.requested} (${r.effort})`, r.served, int(r.code), int(r.pdf), int(r['pdf-format-check']), r.requested === r.served ? 'Yes' : 'NO']),
  )
}

function codingTables(s) {
  const t = (x) => s.tasks.find((k) => k.id === x).short
  return `${table(
    'Coding totals',
    ['Setup', 'Runs', 'Passed first try', 'Passed after one repair', 'Review mean', 'GPT reviewer', 'Gemini reviewer', 'Scored 4 or more', 'Model time', 'Wall clock', 'Tool calls', 'Model turns', 'Tokens in', 'Tokens out', 'of which thinking', 'Lines changed', 'List price', 'Without cached rate'],
    s.arms.map((a) => {
      const c = a.code
      return [name(a), int(c.runs), `${c.pass_first}/${c.runs}`, `${c.pass_repaired}/${c.runs}`, c.review_mean.toFixed(2), c.review_astra.toFixed(2), c.review_neon.toFixed(2), `${c.merge_ready}/${c.review_n}`, `${c.model_sec_p50} s`, `${c.wall_sec_p50} s`, String(c.tool_calls_p50), String(c.model_turns_p50), int(c.input_tokens_p50), int(c.output_tokens_p50), int(c.thinking_tokens_p50), String(c.lines_changed_p50), money(c.list_usd_mean, 3), money(c.list_usd_uncached_mean, 3)]
    }),
  )}
  ${table(
    'Paired review scores: same change, same repeat',
    ['Setups', 'Pairs', 'Average gap', 'First better / second better / tie', 'Chance of a split this uneven by luck'],
    s.review_pairs.map((p) => [`${label(p.a)} vs ${label(p.b)}`, String(p.n), (p.mean_diff > 0 ? '+' : '') + p.mean_diff.toFixed(2), `${p.a_better} / ${p.b_better} / ${p.ties}`, p.p.toFixed(2)]),
  )}
  <p class="ar-note">Times, calls, tokens and lines are medians. List price is the mean, with re-read text at the cached rate and again without it.</p>
  ${table(
    'Where each coding task starts',
    ['Change', 'Project', 'Starting commit', 'Merged change'],
    s.tasks.map((k) => [k.short, k.repo, k.start_commit || 'private', k.merged_commit || 'private']),
  )}
  ${table(
    'Every coding run',
    ['Change', 'Setup', 'Repeat', 'First try', 'After repair', 'GPT', 'Gemini', 'Model time', 'Wall', 'Tool calls', 'Tokens out', 'List price'],
    s.code_trials.map((x) => [t(x.task), name(x), String(x.rep), x.pass_first ? 'pass' : 'FAIL', x.repaired ? (x.pass_repaired ? 'pass' : 'FAIL') : 'not needed', String(x.review.astra ?? '–'), String(x.review.neon ?? '–'), `${x.model_sec} s`, `${x.wall_sec} s`, String(x.tool_calls), int(x.output_tokens), money(x.list_usd, 3)]),
  )}
  ${table(
    'What reviewers called the worst problem (public repositories only)',
    ['Change', 'Setup', 'Reviewer', 'Score', 'Problem'],
    s.reviews.filter((r) => r.worst_problem && r.score < 5).map((r) => [t(r.task), r.arm === 'merged-fix' ? 'Merged change' : r.arm === 'known-bad' ? 'Planted bug' : name(s.arms.find((a) => a.arm === r.arm)), r.grader === 'astra' ? 'GPT' : 'Gemini', String(r.score), r.worst_problem]),
  )}`
}

const docName = (s, id) => (s.pairs.find((p) => p.id === id) || s.iso_pooled.find((g) => g.pair === id)).name

function policyTables(s) {
  return `${table(
    'Planted-change policy pairs',
    ['Setup', 'Runs', 'Changes found', 'Complete reports', 'Stopped early (95% interval)', 'File valid as returned', 'Harmless rewording reported', 'Items listed', 'Matched no planted change', 'of which wrong on a detail', 'Exact quotes', 'Quote on the stated page', 'Typical time', 'Slow time', 'Tokens out', 'of which thinking', 'List price'],
    s.arms.map((a) => {
      const p = a.pdf
      return [name(a), int(p.runs), `${p.found}/${p.planted} (${p.recall_pct}%)`, `${p.complete_reports}/${p.runs}`, `${p.collapsed}/${p.runs} (${p.collapsed_ci_pct[0]}–${p.collapsed_ci_pct[1]}%)`, `${p.valid_json}/${p.runs}`, String(p.decoys_reported), int(p.items), String(p.extras), String(p.extras_wrong), `${p.quotes_verbatim}/${p.quotes}`, `${p.quotes_right_page}/${p.quotes}`, `${p.wall_sec_p50} s`, `${p.wall_sec_p95} s`, int(p.output_tokens_p50), int(p.thinking_tokens_p50), money(p.list_usd_cold_mean, 3)]
    }),
  )}
  ${table(
    'Unusable files by document',
    ['Document', 'Opus: bad / runs', 'Sonnet: bad / runs', 'of which malformed', 'of which stopped early'],
    s.by_document.map((d) => [docName(s, d.pair), `${d.opus.unusable}/${d.opus.runs}`, `${d.sonnet.unusable}/${d.sonnet.runs}`, String(d.sonnet.malformed), String(d.sonnet.short)]),
  )}
  ${table(
    'Follow-up: Sonnet with the output format enforced',
    ['Document', 'Setup', 'Runs', 'Complete', 'Malformed or short'],
    [...new Set(s.format_check.trials.map((x) => `${x.pair}|${x.arm}`))].sort().map((k) => {
      const [pair, arm] = k.split('|')
      const runs = s.format_check.trials.filter((x) => x.pair === pair && x.arm === arm)
      const good = runs.filter((x) => x.found === x.planted).length
      return [docName(s, pair), label(arm), String(runs.length), String(good), String(runs.length - good)]
    }),
  )}
  ${table(
    'The five planted pairs',
    ['Pair', 'Pages, old + new', 'Planted changes', 'Harmless rewordings'],
    s.pairs.map((p) => [p.name, `${p.pages[0]} + ${p.pages[1]}`, String(p.planted), String(p.decoys)]),
  )}
  ${table(
    'Real published forms: coverage changes found (key from a word-by-word comparison, not from the reports)',
    ['Form', 'Setup', 'Found', 'Matched by quote', 'Confirmed by hand'],
    s.real_forms.flatMap((g) => s.arms.map((a) => [docName(s, g.pair), name(a), `${g.arms[a.arm].found}/${g.coverage_changes}`, String(g.arms[a.arm].matched_by_quote), String(g.arms[a.arm].read_by_hand)])),
  )}
  ${table(
    'Real published forms: finer points and false alarms (no fixed key: a second vendor pooled every claim and checked it against the text)',
    ['Form', 'Setup', 'Changes found', 'False alarms'],
    s.iso_pooled.flatMap((g) => s.arms.map((a) => [g.name, name(a), `${g.arms[a.arm].found}/${g.pooled}`, String(g.arms[a.arm].false_alarms)])),
  )}
  ${table(
    'Every planted change, and how often each model reported it',
    ['Change', 'Type', 'Opus 5.6', 'Sonnet 5.6'],
    s.planted.map((c) => [c.what, c.trap, `${c.opus[0]}/${c.opus[1]}`, `${c.sonnet[0]}/${c.sonnet[1]}`]),
  )}
  ${table(
    'Every policy run',
    ['Pair', 'Setup', 'Repeat', 'Found', 'Items listed', 'Valid file', 'Exact quotes', 'Time', 'Tokens out'],
    s.pdf_trials.map((x) => [s.pairs.find((p) => p.id === x.pair).name, name(x), String(x.rep), `${x.found}/${x.planted}`, String(x.items), x.valid_json ? 'yes' : 'NO', `${x.quotes_verbatim}/${x.quotes}`, `${x.wall_sec} s`, int(x.output_tokens)]),
  )}`
}

const FILE_GROUPS = [
  ['Results and model reports', (f) => !f.includes('/')],
  ['The generated policies', (f) => f.startsWith('policies/')],
  ['Prompts and scripts', (f) => f.startsWith('harness/')],
]
function sourceFiles(e, json) {
  const root = `/artifacts/${e.slug}/`
  const all = e.artifact_links.filter((l) => l !== json).map((l) => l.slice(root.length))
  const forms = `<h3>The published insurance forms</h3><div class="artifact-links">${e.effort_sweep.forms.map((f) => `<a class="artifact-link" href="${esc(f.url)}" rel="noopener">${esc(f.url.split('/').pop())}</a>`).join('')}</div><p class="ar-note">Hosted by an insurance agents’ association. Checksums are in published-forms.json.</p>`
  return forms + FILE_GROUPS.map(([title, match]) => `<h3>${title}</h3><div class="artifact-links">${all.filter(match).map((f) => `<a class="artifact-link" href="${root}${esc(f)}">${esc(f.split('/').pop())}</a>`).join('')}</div>`).join('')
}

export function renderEffortReport(e, { full = false } = {}) {
  const s = e.effort_sweep
  const url = '/experiments/' + e.slug
  const json = url + '.json'
  const findings = renderSynthesis({ ...e, synthesis: { ...e.synthesis, items: e.synthesis.items } })
  const scores = s.arms.map((a) => a.code.review_mean)
  const lo = Math.max(1, Math.floor((Math.min(...scores) - 0.15) * 2) / 2)
  const xMax = Math.ceil(Math.max(...s.arms.map((a) => a.code.list_usd_mean)) * 2.2) / 2
  const yTicks = []
  for (let v = lo; v <= 5; v += 0.5) yTicks.push(v)
  const xTicks = []
  for (let v = 0; v <= xMax; v += 0.5) xTicks.push(v)
  return renderPage({
    title: e.title,
    description: e.takeaway,
    canonicalPath: url,
    stylesheet: ['/assets/audio-report.css', '/assets/effort-report.css'],
    bare: full,
    bodyHtml: `
    <article class="workbench ar${full ? ' is-full' : ''}">
      <h1>${esc(e.title)}</h1>
      <div class="rj-testing-bar">
        <p class="rj-testing-banner"><strong>What we’re testing:</strong> ${esc(e.testing_banner)}</p>
        ${full ? `<a class="rj-full-page-link" href="${url}">Back to summary</a>` : `<a class="rj-full-page-link" href="${url}/full">Open full page</a>`}
      </div>
      <p class="ar-answer">${esc(s.answer.lead)} <em>${esc(s.answer.point)}</em> ${esc(s.answer.rest)}</p>
      ${tiles(s.tiles)}
      <p class="ar-limit"><strong>${esc(s.limit_lead)}</strong> ${esc(s.limit)}</p>
      ${facts(e)}
      <dl class="ar-terms">
        <div><dt>Effort</dt><dd>A setting for how much the model thinks and checks. We ran low, medium and high.</dd></div>
        <div><dt>List price</dt><dd>What the same tokens would cost at Anthropic’s public prices, with its discount for re-read text. We paid nothing extra: every run used a flat subscription. It stands in for how fast you use up a plan.</dd></div>
      </dl>
      <figure class="ar-figure" id="routing">
        <figcaption><b>What to use</b><span>Our picks from this data.</span></figcaption>
        <ul class="ef-routes">${s.routes.map((r) => `<li><span>${esc(r.job)}</span><b>${esc(r.pick)}</b><small>${esc(r.why)}</small></li>`).join('')}</ul>
      </figure>
      ${curve({
        id: 'quality',
        title: 'Coding: review score against price',
        sub: 'Each line runs from low to high effort. Upper left is better.',
        arms: s.arms,
        x: (a) => a.code.list_usd_mean,
        y: (a) => a.code.review_mean,
        xDomain: [0, xMax],
        yDomain: [lo, 5.05],
        xTicks,
        yTicks,
        xLabel: 'List price per task',
        yLabel: 'Blind review score, out of 5',
        xFmt: (v) => money(v),
        yFmt: (v, exact) => v.toFixed(exact ? 2 : 1),
        first: s.focus,
        describe: (a) =>
          `${name(a)}: ${a.code.review_mean.toFixed(2)} out of 5, ${money(a.code.list_usd_mean)} per task at list price, ${secs(a.code.model_sec_p50)} of model time. Passed ${a.code.pass_first} of ${a.code.runs} on the first try.`,
        note: `The score axis starts at ${lo.toFixed(1)}. ${s.quality_note}`,
      })}
      ${matrix(s)}
      ${reliability(s)}
      ${speed(s)}
      ${planUse(s)}
      <section class="ar-figure" id="served" aria-labelledby="served-h">
        <h2 id="served-h">Did we get the model we asked for? ${s.totals.mismatched ? 'Not always.' : 'Yes, every time.'}</h2>
        <p class="ar-lead">${int(s.totals.all_responses)} responses, ${s.totals.mismatched || 'no'} substitutions. Anthropic can hand a request to another model for safety reasons, so each response’s own model name was checked.</p>
        ${served(s)}
      </section>
      <section class="ar-record" aria-labelledby="record-h">
        <h2 id="record-h">The full record</h2>
        ${fold('findings', 'Written findings', 'Answers, one question at a time', findings, full)}
        ${fold('coding', 'Every coding run', 'Tests, reviews, time, tokens', codingTables(s), full)}
        ${fold('policy', 'Every policy run', 'All planted changes, quotes, real forms', policyTables(s), full)}
        ${fold('prompts', 'Exact instructions', 'What the models were told', s.prompts.map((p) => `<h3>${esc(p.name)}</h3><pre class="ar-eq" tabindex="0" aria-label="${esc(p.name)}">${esc(p.text)}</pre>`).join(''), full)}
        ${fold('method', 'Method and limits', 'Hypothesis, controls, scoring', `<h3>Hypothesis</h3><p>${esc(e.hypothesis)}</p><p><strong>${esc(e.verdict)}.</strong> ${esc(e.takeaway)}</p><h3>Controls</h3>${list(e.controls)}<h3>Method and limits</h3>${list(e.method)}`, full)}
        ${fold('receipts', 'Receipts and reproduction', 'Models, spend, commands', renderReceiptAndRepro(e), full)}
        ${fold(
          'ledger',
          'Raw data',
          'Every trial as JSON, plus source files',
          `<div class="actions"><a download href="${json}">Download JSON</a><button data-copy aria-live="polite">Copy JSON</button><a href="${json}">View JSON</a></div>
          <pre id="raw-ledger-json" tabindex="0" aria-label="Experiment JSON">${JSON.stringify(e, null, 2).replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</pre>
          ${sourceFiles(e, json)}`,
          false,
        )}
      </section>
      <a class="return" href="/">All experiments</a>
    </article>`,
  })
}
