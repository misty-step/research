import { experiments, outcomes } from '../data/experiments.mjs'
import { escapeHtml as esc, renderPage } from './layout.mjs'

const url = (e) => '/experiments/' + e.slug
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('')

function metricPrice(e, row, style) {
  if (style !== 'strip' || e.metrics.cost?.unit !== '$') return ''
  return `<b>$${row.cost.toFixed(4)}</b>`
}

function graphic(e, key, index = 0) {
  const { label, style, total, digits, unit } = e.metrics[key]
  const max = Math.max(...e.series.map((row) => row[key])) || 1
  const rows = e.series
    .map((row, i) => {
      const value = row[key]
      const formatted =
        (unit === '$' ? '$' : '') + value.toFixed(digits) + (unit === 'ms' ? ' ms' : unit === '%' ? '%' : '')
      const extra = metricPrice(e, row, style)
      const name = `<span title="${esc(row.model)}">${esc(row.label)}</span>`
      let plot
      if (style === 'units') return `<span class="group${i}"><i></i>${name} <b>${value}</b></span>`
      if (style === 'bar') plot = `<div class="track"><i style="width:${(value / max) * 100}%"></i></div>`
      if (style === 'dots')
        plot = `<div class="dots">${repeat(total, (j) => `<i class="${j < value ? '' : 'off'}"></i>`)}</div>`
      if (style === 'strip')
        plot = `<div class="strip">${outcomes(e, row)
          .map(
            (t) =>
              `<i title="${esc(t.task)}: ${t.passed ? 'passed' : 'failed'}" class="${t.passed ? '' : 'off'}"></i>`,
          )
          .join('')}</div>`
      return `<div class="entry ${extra ? 'price' : ''} ${row.highlight ? 'signal' : ''}">${name}${plot}<b>${formatted}${total ? '/' + total : ''}</b>${extra}</div>`
    })
    .join('')
  const units =
    style === 'units'
      ? `<div class="matrix">${e.series.map((row, i) => repeat(row[key], () => `<i class="group${i}"></i>`)).join('')}</div>`
      : ''
  return `<figure id="${e.slug}-${key}" ${index ? 'hidden' : ''}>
    <figcaption>${esc(label)}${style === 'strip' ? '<span>Hatched = failed</span>' : ''}</figcaption>
    <div class="plot ${style}-plot">${units}${rows}</div>
  </figure>`
}

function facts(e) {
  const tone =
    e.verdict === 'Supported'
      ? 'supported'
      : e.verdict === 'Refuted'
        ? 'refuted'
        : e.verdict === 'Inconclusive'
          ? 'inconclusive'
          : 'baseline'
  return `<div class="facts"><span>N = ${e.sample_size} ${esc(e.sample_unit)}</span>
    <time datetime="${e.date}">${new Date(e.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</time>
    <span class="verdict verdict-${tone}">${esc(e.verdict)}</span></div>`
}

export function renderHomePage() {
  const cards = experiments
    .map(
      (e) => `<a class="card" href="${url(e)}" aria-labelledby="${e.slug}">
    <h2 id="${e.slug}">${esc(e.title)}</h2>
    <p>${esc(e.takeaway)}</p>
    ${graphic(e, Object.keys(e.metrics)[0])}
    ${facts(e)}</a>`,
    )
    .join('')
  return renderPage({
    title: 'Experiments',
    description: 'Measured results from Misty Step AI experiments.',
    canonicalPath: '/',
    bodyHtml: `<div class="heading"><h1>Experiments</h1><a href="/llms.txt">Agent guide <span>llms.txt</span></a></div>
    <div class="grid">${cards}</div>`,
  })
}

export function renderExperiment(e) {
  const measures = Object.entries(e.metrics)
  const list = (notes) => `<ul>${notes.map((note) => `<li>${esc(note)}</li>`).join('')}</ul>`
  const json = url(e) + '.json'
  return renderPage({
    title: e.title,
    description: e.takeaway,
    canonicalPath: url(e),
    bodyHtml: `
    <article class="workbench">
      <h1>${esc(e.title)}</h1>
      <dl><dt>Hypothesis</dt><dd>${esc(e.hypothesis)}</dd>
      <dt>Verdict</dt><dd><strong>${esc(e.verdict)}.</strong> ${esc(e.takeaway)}</dd></dl>
      <section class="evidence" aria-label="Evidence">
        ${measures.map(([key], i) => graphic(e, key, i)).join('')}
        <div class="switch" role="group" aria-label="Compare measures">
        ${measures.map(([key, m], i) => `<button aria-controls="${e.slug}-${key}" aria-pressed="${!i}">${esc(m.short || m.label)}</button>`).join('')}
        </div>
      </section>
      ${facts(e)}
      <details><summary>Controls &amp; Method</summary><h2>Controls</h2>${list(e.controls)}<h2>Method &amp; limits</h2>${list(e.method)}</details>
      <details><summary>Raw Ledger</summary>
        <div class="actions"><a download href="${json}">Download JSON</a><button data-copy aria-live="polite">Copy JSON</button><a href="${json}">View JSON</a></div>
        <pre tabindex="0" aria-label="Experiment JSON">${JSON.stringify(e, null, 2).replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</pre>
        ${e.artifact_links
          .filter((link) => link !== json)
          .map((link) => `<a href="${esc(link)}">${esc(link)}</a>`)
          .join('')}
      </details>
      <a class="return" href="/">All experiments</a>
    </article>`,
  })
}
