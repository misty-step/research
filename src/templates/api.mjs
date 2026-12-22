import { experiments } from '../data/experiments.mjs'
import { documentRecords } from '../data/api.mjs'
import { NOT_PUBLISHED } from '../data/findings.mjs'
import { escapeHtml as esc, renderPage } from './layout.mjs'

const FIELDS = [
  ['hypothesis, verdict', 'The question and how it came out'],
  ['variables', 'What varied, what was held fixed, what was measured'],
  ['arms', 'Each setup, its sample size and exact numbers'],
  ['winner', 'The pick and why; arm_ids is [] when nothing won'],
  ['metric_leaders', 'Best arm per number, ties included'],
  ['limitations', 'What the result does not show'],
  ['provenance', 'Source files; access says who can open them'],
  ['details', 'Single experiment only: deeper tables'],
]

export function renderApiPage() {
  const call = 'curl -s https://research.mistystep.io/api/experiments'
  const one = `curl -s https://research.mistystep.io/api/experiments/${experiments[0].slug}`
  // Let long URLs wrap at a slash on phones; copying still yields the plain command.
  const breakable = (s) => esc(s).replace(/\/(?!\/)/g, '/<wbr>')
  const list = (items) => `<ul class="api-list">${items.join('')}</ul>`
  return renderPage({
    title: 'Experiment API',
    description: 'Every Misty Step experiment as typed, read-only JSON.',
    canonicalPath: '/api',
    bodyHtml: `
    <article class="workbench api-page">
      <h1>Experiment API</h1>
      <p>Every result as typed JSON. Read-only, no key.</p>
      <section class="rj-repro" aria-label="Requests">
        <div class="rj-repro-head"><h2>Request</h2><button type="button" class="rj-repro-copy" data-copy-target="#api-calls" aria-live="polite">Copy commands</button></div>
        <pre id="api-calls" tabindex="0" aria-label="Example requests">${breakable(call)}\n${breakable(one)}</pre>
      </section>
      <div class="actions"><a href="/api/experiments">Open the JSON</a><a href="/experiments-api.schema.json">JSON Schema</a><a href="/openapi.json">OpenAPI</a></div>
      <h2>Fields</h2>
      <dl class="api-fields">${FIELDS.map(([k, v]) => `<div><dt><code>${k}</code></dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      <h2>Experiments</h2>
      ${list(experiments.map((e) => `<li><a href="/api/experiments/${e.slug}"><code>${e.slug}</code></a><span class="verdict">${esc(e.verdict)}</span></li>`))}
      <h2>Proposals and notes</h2>
      <p>Listed under <code>documents</code>. The first compares the rest and carries every full text.</p>
      ${list(documentRecords().map((d) => `<li><a href="/api/experiments/${d.slug}"><code>${d.slug}</code></a><span>${d.kind[0].toUpperCase() + d.kind.slice(1)}</span></li>`))}
      <h2>Not yet published</h2>
      ${list(NOT_PUBLISHED.map((n) => `<li><a href="/api/experiments/${n.slug}"><code>${n.slug}</code></a><span>Pending results</span></li>`))}
      <p>GET and HEAD only. An unknown slug returns a JSON 404.</p>
    </article>`,
  })
}
