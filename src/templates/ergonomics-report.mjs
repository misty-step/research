import { facts, graphic } from './experiments.mjs'
import { escapeHtml as esc, renderPage } from './layout.mjs'

const pips = (n, of) => `<span class="eg-pips" aria-hidden="true">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? '' : 'off'}"></i>`).join('')}</span>`
const list = (items) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`

function grid(caption, rows, setups, of) {
  return `<table class="eg-grid"><caption class="sr-only">${esc(caption)}</caption>
    <thead><tr><td></td>${setups.map((s) => `<th scope="col">${esc(s.label)}</th>`).join('')}</tr></thead>
    <tbody>${rows
      .map((r) => `<tr><th scope="row">${esc(r.label)}</th>${setups.map((s) => (r.results[s.id] === undefined ? '<td class="is-none">Not run</td>' : `<td class="${r.results[s.id] === of ? '' : 'is-short'}">${of <= 6 ? pips(r.results[s.id], of) : ''}<b>${r.results[s.id]}/${of}</b></td>`)).join('')}</tr>`)
      .join('')}</tbody></table>`
}

export function renderErgonomicsReport(e) {
  const g = e.ergonomics
  const url = `/experiments/${e.slug}`
  const files = `/artifacts/${e.slug}`
  const w = g.writing
  const measures = Object.entries(e.metrics)
  const kinds = [['recipe', 'Told builders which technology to use'], ['missing', 'Lost something the owner said'], ['invented', 'Added a rule the owner never gave'], ['old_name', 'Used an old product name']]
  const pair = [{ id: 'none', label: 'No guide' }, { id: 'skill', label: 'Full guide' }]
  return renderPage({
    title: e.title,
    description: e.takeaway,
    canonicalPath: url,
    stylesheet: ['/assets/council.css', '/assets/ergonomics-report.css'],
    bodyHtml: `
    <article class="workbench cn eg">
      <h1>${esc(e.title)}</h1>
      <p class="cn-answer">${esc(e.takeaway)}</p>
      <section class="evidence" aria-label="Results by help given">
        ${measures.map(([key], i) => graphic(e, key, i)).join('')}
        <div class="switch" role="group" aria-label="Compare measures">
        ${measures.map(([key, m], i) => `<button aria-controls="${e.slug}-${key}" aria-pressed="${!i}">${esc(m.short)}</button>`).join('')}
        </div>
      </section>
      ${facts(e)}
      <dl class="eg-setups">
        <div><dt>No guide</dt><dd>The command, the web address and a sign-in. Nothing else.</dd></div>
        <div><dt>One pointer</dt><dd>The same, but “not found” replies name the web guide.</dd></div>
        <div><dt>Full guide</dt><dd>Two short files to read first.</dd></div>
      </dl>
      <section aria-labelledby="asked"><h2 id="asked">What we asked, and how it went</h2>
        <p>Overmind is Misty Step’s build system. Each request went to three models, twice.</p>
        ${grid('Sessions that handled each request correctly, out of six', g.tasks.map((t) => ({ label: t.tests, results: t.results })), g.setups, 6)}
      </section>
      <section aria-labelledby="models"><h2 id="models">Opus coped alone. Sonnet needed help</h2>
        ${grid('Requests handled by each model, out of twenty', g.by_model.map((m) => ({ label: m.model, results: m.results })), g.setups, 20)}
        <p class="eg-note">${esc(g.not_tested)}</p>
      </section>
      <section aria-labelledby="wrong"><h2 id="wrong">What went wrong</h2>
        <div class="cn-docs">${g.failures.map((f) => `<div class="cn-doc"><h3>${esc(f.name)}</h3><p>${esc(f.body)}</p><blockquote>“${esc(f.quote)}”<small>${esc(f.from.replace(/^[a-z-]+, /, ''))}</small></blockquote></div>`).join('')}</div>
      </section>
      <section aria-labelledby="writing"><h2 id="writing">Writing promises: no clear gain from the guide</h2>
        <p>Agents also turned rambling voice notes into promises a builder can work from. ${w.clean.none} of ${w.of} drafts were clean without the guide and ${w.clean.skill} of ${w.of} with it. That gap could easily be chance.</p>
        ${grid('Clean drafts by model, out of twelve', w.by_model.map((m) => ({ label: m.model, results: m.results })), pair, 12)}
        <table class="eg-grid eg-problems"><caption>Drafts with each problem, out of ${w.of}</caption><thead><tr><td></td>${pair.map((p) => `<th scope="col">${p.label}</th>`).join('')}</tr></thead>
        <tbody>${kinds.map(([k, l]) => `<tr><th scope="row">${l}</th>${pair.map((p) => `<td><b>${w.problems[k][p.id]}</b></td>`).join('')}</tr>`).join('')}</tbody></table>
        <p class="eg-note">Another ${w.old_name_must_go.none + w.old_name_must_go.skill} drafts named an old product only to say the name must go, as its owner asked. We did not count those.</p>
        <figure class="eg-example"><figcaption>The owner said: “${esc(g.examples.note)}”</figcaption>
          <div>${[['Copied the technology', g.examples.bad], ['Kept the promise', g.examples.good]].map(([l, x]) => `<div><h3>${l}</h3><pre tabindex="0">${esc(x.text)}</pre><small>${esc(x.from)}</small></div>`).join('')}</div>
        </figure>
      </section>
      <section aria-labelledby="fix"><h2 id="fix">What to change in Overmind</h2>
        <ol class="eg-fixes">${g.improvements.map((i) => `<li><div><h3>${esc(i.change)}</h3><p>${esc(i.why)}</p></div><span class="rj-synth-badge verdict-${i.status === 'Tested' ? 'supported' : 'baseline'}">${esc(i.status)}</span></li>`).join('')}</ol>
      </section>
      <section aria-labelledby="limits"><h2 id="limits">What this does not show</h2>
        ${list([
          `The pointer’s gain over no guide, ${e.series[1].handled} against ${e.series[0].handled}, could still be chance (p = ${g.p_values['one pointer against none']}). The full guide’s gain is unlikely to be (p = ${g.p_values['full guide against none']}).`,
          'Ten requests and six voice notes, all invented. Real owners are messier.',
          'The web API was a stand-in. Nothing was built, so this measures choosing and starting work, not finishing it.',
          'The studio’s private records were not connected, which made the command line less useful than it is for an operator.',
          g.pilot,
          `We added the old-name check after the drafts were written, when a reviewer noticed it was missing. If every mention counted, clean drafts would be ${w.clean_if_any_old_name_counts.none} and ${w.clean_if_any_old_name_counts.skill} of ${w.of}.`,
        ])}
      </section>
      <details><summary>All ten requests, word for word</summary>${g.tasks.map((t) => `<div class="eg-task"><h3>${esc(t.tests)}</h3><p>“${esc(t.message)}”</p><p><b>Right answer:</b> ${esc(t.expected)}</p></div>`).join('')}</details>
      <details><summary>The six voice notes</summary>${w.notes.map((n) => `<div class="eg-task"><h3>${esc(n.product)}</h3><p>“${esc(n.note)}”</p>${list(n.facts)}</div>`).join('')}</details>
      <details><summary>Exact prompts and marking rules</summary>
        <h3>Handling a request</h3><pre tabindex="0">${esc(g.prompts.operate)}</pre>
        <h3>Writing a promise</h3><pre tabindex="0">${esc(g.prompts.author)}</pre>
        <h3>Added where {guide} appears, full guide only</h3><pre tabindex="0">${esc(g.prompts.guide_sentence)}</pre>
        <h3>What the judges were told</h3><pre tabindex="0">${esc(g.prompts.judge)}</pre>
        <h3>Finding old product names</h3><pre tabindex="0">${esc(g.prompts.old_name)}</pre>
      </details>
      <details><summary>Controls and method</summary><h3>Controls</h3>${list(e.controls)}<h3>Method</h3>${list(e.method)}</details>
      <details><summary>Data and code</summary>
        <p>Every session’s calls, final message, draft and score. <code>export.py</code> recomputes each figure on this page without calling a model.</p>
        <div class="actions"><a download href="${url}.json">Download JSON</a><button data-copy aria-live="polite">Copy JSON</button><a href="${url}.json">View JSON</a></div>
        <pre id="raw-ledger-json" class="eg-raw" tabindex="0" aria-label="Experiment JSON">${esc(JSON.stringify(e, null, 2))}</pre>
        <div class="artifact-links">${e.artifact_links.map((l) => `<a class="artifact-link" href="${esc(l)}">${esc(l.split('/').pop())}</a>`).join('')}</div>
      </details>
      <div class="actions"><a href="${files}/results.json">All 252 sessions</a><a href="/api/experiments/${e.slug}">API record</a></div>
      <a class="return" href="/">All experiments</a>
    </article>`,
  })
}
