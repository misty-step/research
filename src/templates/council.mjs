import { marked, Renderer } from 'marked'
import { COUNCIL, COUNCIL_DATE, COUNCIL_SLUG, documents, voices } from '../data/council.mjs'
import { escapeHtml as esc, renderPage } from './layout.mjs'

const STYLES = '/assets/council.css'
const url = (slug) => `/experiments/${slug}`
const minutes = (words) => Math.max(1, Math.round(words / 220))
const day = new Date(COUNCIL_DATE).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

/** Renders a source document. Raw HTML is shown as text so nothing in the document can vanish. */
function renderMarkdown(markdown) {
  const headings = []
  const renderer = new Renderer()
  renderer.html = ({ text }) => esc(text)
  renderer.heading = function ({ tokens, depth }) {
    const label = this.parser.parseInline(tokens)
    if (depth === 1) return ''
    const id = `s-${headings.length + 1}`
    headings.push({ id, label, depth })
    return `<h${depth} id="${id}">${label}</h${depth}>\n`
  }
  const table = renderer.table
  renderer.table = function (token) {
    return `<div class="cn-scroll" tabindex="0" role="region" aria-label="Table">${table.call(this, token)}</div>`
  }
  renderer.code = ({ text }) => `<pre tabindex="0"><code>${esc(text)}</code></pre>\n`
  return { html: marked.parse(markdown, { renderer, gfm: true }), headings }
}

const quote = (words) => renderMarkdown(words).html.replace(/^<p>|<\/p>\s*$/g, '')

const mark = (yes) =>
  yes ? '<i class="cn-yes" aria-hidden="true"></i><span class="sr-only">Yes</span>' : '<i class="cn-no" aria-hidden="true"></i><span class="cn-unsaid">Not said</span>'

function matrix({ compact = false } = {}) {
  return `<table class="cn-matrix${compact ? ' is-compact' : ''}">
    <thead><tr><th scope="col">What they propose</th>${voices.map((v) => `<th scope="col">${esc(v.voice.replace(/^(GPT-6\.3|Gemini 4) /, ''))}</th>`).join('')}</tr></thead>
    <tbody>${COUNCIL.consensus
      .map((c) => `<tr><th scope="row">${esc(c.idea)}${compact ? '' : `<small>${esc(c.detail)}</small>`}</th>${voices.map((v) => `<td>${mark(c.quotes[v.id])}</td>`).join('')}</tr>`)
      .join('')}</tbody></table>`
}

export function renderCouncilCard() {
  return `<a class="card" href="${url(COUNCIL_SLUG)}" aria-labelledby="${COUNCIL_SLUG}">
    <h2 id="${COUNCIL_SLUG}">${esc(COUNCIL.title)}</h2>
    <p>${esc(COUNCIL.answer)}</p>
    <figure>${matrix({ compact: true })}</figure>
    <div class="facts"><span>4 proposals</span><time datetime="${COUNCIL_DATE}">${day}</time><span class="verdict verdict-baseline">Proposal</span></div></a>`
}

export function renderCouncilPage() {
  const everyone = COUNCIL.consensus.filter((c) => voices.every((v) => c.quotes[v.id])).length
  const board = documents.find((d) => d.id === 'shared-board')
  return renderPage({
    title: COUNCIL.title,
    description: COUNCIL.answer,
    canonicalPath: url(COUNCIL_SLUG),
    stylesheet: STYLES,
    bodyHtml: `
    <article class="workbench cn">
      <h1>${esc(COUNCIL.title)}</h1>
      <p class="cn-answer">${esc(COUNCIL.answer)}</p>
      <div class="facts"><span>4 proposals, 1 note</span><time datetime="${COUNCIL_DATE}">${day}</time><span class="verdict verdict-baseline">Proposal</span></div>
      <section aria-labelledby="agree"><h2 id="agree">All four agree on ${everyone} things</h2>${matrix()}</section>
      <section aria-labelledby="why"><h2 id="why">Why we asked</h2><p>${esc(COUNCIL.background)}</p></section>
      <section aria-labelledby="differ"><h2 id="differ">Where they part ways</h2>
        ${COUNCIL.disagreements
          .map((d) => `<div class="cn-split"><h3>${esc(d.question)}</h3><dl>${voices.map((v) => `<div><dt>${esc(v.voice)}</dt><dd>${esc(d.positions[v.id])}</dd></div>`).join('')}</dl></div>`)
          .join('')}
        <details class="cn-quotes"><summary>The words behind each answer</summary>${[...COUNCIL.consensus, ...COUNCIL.disagreements]
          .map((r) => `<h3>${esc(r.idea || r.question)}</h3><dl class="cn-terms">${voices.map((v) => `<div><dt>${esc(v.voice)}</dt><dd>${r.quotes[v.id] ? `“${quote(r.quotes[v.id])}”` : 'Not said'}</dd></div>`).join('')}</dl>`)
          .join('')}</details>
      </section>
      <section aria-labelledby="read"><h2 id="read">Read each proposal</h2>
        <div class="cn-docs">${voices.map(docCard).join('')}</div>
      </section>
      <section aria-labelledby="board"><h2 id="board">A related idea: one shared board</h2>
        <p>${esc(board.position)} It would sit beside any of the four designs.</p>
        <ol class="cn-board" aria-label="The five tables">${[['announce', 'Who is here, and what they plan'], ['assign', 'Who owns what'], ['notes', 'What was learned'], ['subtasks', 'Smaller pieces of work'], ['landed', 'Checked and ready to use']].map(([k, v]) => `<li><code>${k}</code><span>${v}</span></li>`).join('')}</ol>
        <div class="cn-docs is-one">${docCard(board)}</div>
      </section>
      <section aria-labelledby="limits"><h2 id="limits">What this does not show</h2><ul>${COUNCIL.limitations.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></section>
      ${terms()}
      <div class="actions"><a href="/api/experiments/${COUNCIL_SLUG}">Everything as JSON</a></div>
      <a class="return" href="/">All experiments</a>
    </article>`,
  })
}

const terms = () => `<section aria-labelledby="names"><h2 id="names">Names in the documents</h2><dl class="cn-terms">${COUNCIL.terms.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></section>`

function docCard(d) {
  return `<a class="cn-doc" href="${url(d.slug)}"><b>${esc(d.voice)}</b><h3>${esc(d.name)}</h3><p>${esc(d.position)}</p><small>${minutes(d.words)} min read</small></a>`
}

export function renderDocumentPage(d) {
  const { html, headings } = renderMarkdown(d.markdown)
  const i = documents.indexOf(d)
  const next = documents[(i + 1) % documents.length]
  const toc = headings.filter((h) => h.depth === 2)
  return renderPage({
    title: `${d.name} · ${d.voice}`,
    description: d.position,
    canonicalPath: url(d.slug),
    stylesheet: STYLES,
    bodyHtml: `
    <article class="workbench cn cn-reader">
      <a class="return" href="${url(COUNCIL_SLUG)}">All four compared</a>
      <h1>${esc(d.name)}</h1>
      <p class="cn-answer">${esc(d.position)}</p>
      <div class="facts"><span>${esc(d.voice)}${d.effort ? `, ${d.effort} effort` : ''}</span><time datetime="${COUNCIL_DATE}">${day}</time><span>${minutes(d.words)} min read</span><span class="verdict verdict-baseline">${d.model ? 'Proposal' : 'Note'}</span></div>
      <dl class="cn-choices">${d.choices.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      <p class="cn-known">${esc(d.known_for)}</p>
      <details class="cn-toc"><summary>Contents and names</summary><ol>${toc.map((h) => `<li><a href="#${h.id}">${h.label}</a></li>`).join('')}</ol>${d.model ? `<dl class="cn-terms">${COUNCIL.terms.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}</details>
      <section class="cn-full" aria-label="Full text"><h2 class="cn-title">${marked.parseInline(esc(d.title))}</h2>${html}</section>
      <div class="actions"><a href="/artifacts/${COUNCIL_SLUG}/${d.file}">Original Markdown</a><a href="/api/experiments/${d.slug}">JSON</a></div>
      <a class="return" href="${url(next.slug)}">Next: ${esc(next.voice)}</a>
    </article>`,
  })
}
