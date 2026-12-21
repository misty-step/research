import { experiments, outcomes } from '../data/experiments.mjs'
import { escapeHtml as esc, renderPage } from './layout.mjs'

const url = (e) => '/experiments/' + e.slug
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('')

function formatMetric(value, unit, digits) {
  if (unit && unit.startsWith('$')) return '$' + value.toFixed(digits) + unit.slice(1)
  if (unit === '%') return value.toFixed(digits) + '%'
  if (unit) return value.toFixed(digits) + ' ' + unit
  return value.toFixed(digits)
}

function metricPrice(e, row, style) {
  if (style !== 'strip' || e.metrics.cost?.unit !== '$') return ''
  return `<b>$${row.cost.toFixed(4)}</b>`
}

function formatArtifactLabel(link) {
  const gh = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/blob\/([a-f0-9]{7,40})\/(.+)$/.exec(link)
  if (gh) {
    const [, repo, sha, path] = gh
    const file = path.split('/').pop() || path
    return `${repo}@${sha.slice(0, 8)} · ${file}`
  }
  if (link.startsWith('/artifacts/') || link.startsWith('/experiments/')) {
    return link.split('/').pop() || link
  }
  return link.replace(/^https:\/\//, '')
}

function renderArtifactLinks(links, json) {
  const external = links.filter((link) => link !== json)
  if (!external.length) return ''
  return `<div class="artifact-links" aria-label="Source artifacts">${external
    .map(
      (link) =>
        `<a class="artifact-link" href="${esc(link)}" title="${esc(link)}">${esc(formatArtifactLabel(link))}</a>`,
    )
    .join('')}</div>`
}

function renderCiPlot(e, key, metric, compact) {
  const [min, max] = metric.domain || [0, 100]
  const span = max - min || 1
  const pct = (v) => Math.max(0, Math.min(100, ((v - min) / span) * 100))
  const ref = Number.isFinite(metric.reference) ? metric.reference : null
  const refPct = ref !== null ? pct(ref) : null
  const defaultRow = e.series.find((r) => r.highlight) || e.series[0]
  const defaultReadout = metric.inspect?.[defaultRow.label] || ''

  const rows = e.series
    .map((row, i) => {
      const value = row[key]
      const low = row[metric.ci_low_field]
      const high = row[metric.ci_high_field]
      const lowPct = pct(low)
      const highPct = pct(high)
      const valPct = pct(value)
      const valText = formatMetric(value, metric.unit, metric.digits)
      const ciText = `${low.toFixed(metric.digits)}–${high.toFixed(metric.digits)}${metric.unit}`
      const note = metric.inspect?.[row.label] || ''
      const isDefault = row.label === defaultRow.label
      const armTone = row.highlight ? 'signal' : i === e.series.length - 1 ? 'control' : 'compare'
      const refLine =
        refPct !== null ? `<span class="ci-ref" style="left:${refPct}%" aria-hidden="true"></span>` : ''
      const gridLines = compact
        ? ''
        : [0, 25, 50, 75, 100]
            .map((t) => `<span class="ci-grid" style="left:${t}%" aria-hidden="true"></span>`)
            .join('')
      const track = `<div class="ci-track" aria-hidden="true">${gridLines}${refLine}<span class="ci-whisker" style="left:${lowPct}%;width:${Math.max(0.5, highPct - lowPct)}%"></span><span class="ci-dot" style="left:${valPct}%"></span></div>`
      const labelHtml = `<span class="ci-name" title="${esc(row.model || row.label)}">${esc(row.label)}${
        !compact && Number.isFinite(row.wins) && Number.isFinite(row.losses)
          ? `<small>${row.wins}W–${row.losses}L</small>`
          : ''
      }</span>`
      const valueHtml = `<span class="ci-val"><b>${valText}</b><small>${ciText}</small></span>`
      if (compact) {
        return `<div class="entry ci-entry ${armTone}">${labelHtml}${track}${valueHtml}</div>`
      }
      return `<button type="button" class="entry ci-entry ${armTone} is-interactive${isDefault ? ' is-active' : ''}" data-inspect-row data-inspect-text="${esc(note)}" aria-pressed="${isDefault}" aria-label="${esc(row.label)}: ${valText}, 95% confidence interval ${ciText}">${labelHtml}${track}${valueHtml}</button>`
    })
    .join('')

  const axis = `<div class="ci-axis" aria-hidden="true"><span></span><div class="ci-ticks"><span style="left:0%">${min}${metric.unit}</span>${
    refPct !== null
      ? `<span class="ci-tick-ref" style="left:${refPct}%">${esc(metric.reference_label || `${ref}${metric.unit}`)}</span>`
      : ''
  }<span style="left:100%">${max}${metric.unit}</span></div><span></span></div>`

  const readout =
    !compact && defaultReadout
      ? `<p class="rj-chart-readout" data-chart-readout aria-live="polite">${esc(defaultReadout)}</p>`
      : ''

  return `<div class="plot ci-plot${compact ? ' is-compact' : ''}">${rows}${axis}</div>${readout}`
}

function renderRangePlot(e, key, metric, compact) {
  const [min, max] = metric.domain || [0, Math.max(...e.series.map((r) => r[key]), metric.threshold || 0) * 1.1 || 1]
  const span = max - min || 1
  const pct = (v) => Math.max(0, Math.min(100, ((v - min) / span) * 100))
  const thresh = Number.isFinite(metric.threshold) ? metric.threshold : null
  const threshPct = thresh !== null ? pct(thresh) : null
  const defaultRow = e.series.find((r) => r.highlight) || e.series[0]
  const defaultReadout = metric.inspect?.[defaultRow.label] || ''

  const lowLabel = metric.low_label || 'Median (p50)'
  const highLabel = metric.high_label || '95th percentile (p95)'
  const lowShort = metric.low_short || 'p50'
  const legend = compact
    ? ''
    : `<div class="range-legend" aria-hidden="true"><span><i class="range-mark-low"></i>${esc(lowLabel)}</span><span><i class="range-mark-high"></i>${esc(highLabel)}</span></div>`

  const rows = e.series
    .map((row, i) => {
      const high = row[key]
      const low = row[metric.low_field]
      const lowPct = pct(low)
      const highPct = pct(high)
      const over = thresh !== null && high > thresh
      const armTone = row.highlight ? 'signal' : i === e.series.length - 1 ? 'control' : 'compare'
      const note = metric.inspect?.[row.label] || ''
      const isDefault = row.label === defaultRow.label
      const lowFmt = low.toFixed(metric.digits)
      const highFmt = high.toFixed(metric.digits)
      const unitGap = metric.unit === '%' ? '' : metric.unit ? ' ' : ''
      const deltaNote =
        thresh === null ? '' : over ? `+${Math.round(high - thresh)} ${metric.unit}` : high === 0 ? 'Pass' : 'Within bar'
      const warnZone =
        threshPct !== null
          ? `<span class="range-over-zone" style="left:${threshPct}%;width:${100 - threshPct}%" aria-hidden="true"></span><span class="range-thresh" style="left:${threshPct}%" aria-hidden="true"></span>`
          : ''
      const bar =
        high > 0
          ? `<span class="range-fill" style="left:0%;width:${highPct}%"></span><span class="range-span" style="left:${lowPct}%;width:${Math.max(0.5, highPct - lowPct)}%"></span>`
          : ''
      const track = `<div class="range-track" aria-hidden="true">${warnZone}${bar}<span class="range-dot-low" style="left:${lowPct}%"></span><span class="range-dot-high" style="left:${highPct}%"></span></div>`
      const labelHtml = `<span class="range-name" title="${esc(row.model || row.label)}">${esc(row.label)}${
        deltaNote ? `<small class="${over ? 'is-over' : 'is-pass'}">${deltaNote}</small>` : ''
      }</span>`
      const valHtml = `<span class="range-val"><b>${highFmt}${unitGap}${metric.unit}</b><small>${esc(lowShort)} ${lowFmt}${unitGap}${metric.unit === '%' ? '%' : ''}</small></span>`
      if (compact) {
        return `<div class="entry range-entry ${armTone}">${labelHtml}${track}${valHtml}</div>`
      }
      return `<button type="button" class="entry range-entry ${armTone} is-interactive${isDefault ? ' is-active' : ''}" data-inspect-row data-inspect-text="${esc(note)}" aria-pressed="${isDefault}" aria-label="${esc(row.label)}: ${esc(lowLabel)} ${lowFmt}${unitGap}${metric.unit}, ${esc(highLabel)} ${highFmt}${unitGap}${metric.unit}${deltaNote ? `, ${deltaNote}` : ''}">${labelHtml}${track}${valHtml}</button>`
    })
    .join('')

  const axisUnitGap = metric.unit === '%' ? '' : ' '
  const axis = `<div class="range-axis" aria-hidden="true"><span></span><div class="range-ticks"><span style="left:0%">${min}<span class="tick-unit">${axisUnitGap}${metric.unit}</span></span>${
    threshPct !== null
      ? `<span class="range-tick-thresh" style="left:${threshPct}%">${esc(metric.threshold)} ${metric.unit}<span class="tick-word"> bar</span></span>`
      : ''
  }<span style="left:100%">${max}<span class="tick-unit">${axisUnitGap}${metric.unit}</span></span></div><span></span></div>`

  const readout =
    !compact && defaultReadout
      ? `<p class="rj-chart-readout" data-chart-readout aria-live="polite">${esc(defaultReadout)}</p>`
      : ''

  return `<div class="plot range-plot${compact ? ' is-compact' : ''}">${legend}${rows}${axis}</div>${readout}`
}

function renderTaxonomyPlot(e, key, metric, compact) {
  // Display Control -> Liquid -> Gemini 2 left-to-right so escalation (2 -> 4 -> 6) reads cleanly
  const ordered = [...e.series].reverse()
  const tones = ordered.map((row) =>
    row.highlight ? 'signal' : row.live_calls === 0 ? 'control' : 'compare',
  )
  const firstCat = metric.categories[0]

  const chips = compact
    ? ''
    : `<div class="tax-filters" role="group" aria-label="Spotlight one arm in blunder table">
        <button type="button" class="tax-chip" data-tax-arm="all" aria-pressed="true">All arms</button>
        ${ordered
          .map(
            (row, idx) =>
              `<button type="button" class="tax-chip tax-tone-${tones[idx]}" data-tax-arm="${idx}" aria-pressed="false"><i aria-hidden="true"></i>${esc(row.label)} · ${row[key]}</button>`,
          )
          .join('')}
      </div>`

  const head = `<div class="tax-head" aria-hidden="true"><span>Engine blunder check</span>${ordered
    .map((row, idx) => `<span class="tax-col tax-tone-${tones[idx]}">${esc(row.label)}</span>`)
    .join('')}</div>`

  const rows = metric.categories
    .map((cat, cIdx) => {
      const counts = ordered
        .map((row, idx) => {
          const n = row[cat.key]
          const pips = n > 0 ? `<span class="tax-pips" aria-hidden="true">${repeat(Math.min(n, 5), () => '<i></i>')}</span>` : ''
          return `<span class="tax-cell tax-tone-${tones[idx]}${n === 0 ? ' is-zero' : ''}" data-tax-col="${idx}">${pips}<b>${n}</b></span>`
        })
        .join('')
      const summaryLabel = `${cat.label}: ${ordered.map((r) => `${r.label} ${r[cat.key]}`).join(', ')}`
      if (compact) {
        return `<div class="tax-row"><span class="tax-label">${esc(cat.label)}</span>${counts}</div>`
      }
      return `<button type="button" class="tax-row is-interactive${cIdx === 0 ? ' is-active' : ''}" data-inspect-row data-inspect-text="${esc(cat.detail)}" aria-pressed="${cIdx === 0}" aria-label="${esc(summaryLabel)}"><span class="tax-label">${esc(cat.label)}</span>${counts}</button>`
    })
    .join('')

  const totals = `<div class="tax-total"><span>Total blunders <small>(per game)</small></span>${ordered
    .map((row, idx) => {
      const rate = (row[key] / e.sample_size).toFixed(2)
      return `<span class="tax-cell tax-tone-${tones[idx]}" data-tax-col="${idx}"><b>${row[key]}</b><small>${rate}/g</small></span>`
    })
    .join('')}</div>`

  const readout = !compact
    ? `<p class="rj-chart-readout" data-chart-readout aria-live="polite">${esc(firstCat.detail)}</p>`
    : ''

  return `<div class="plot taxonomy-plot${compact ? ' is-compact' : ''}" data-tax-root>${chips}${head}${rows}${totals}</div>${readout}`
}

function graphic(e, key, index = 0, { compact = false } = {}) {
  const metric = e.metrics[key]
  const { label, style, total, digits, unit, caption_note } = metric
  const captionExtra =
    caption_note ? `<span>${esc(caption_note)}</span>` : style === 'strip' ? '<span>Hatched = failed</span>' : ''

  if (style === 'ci') {
    return `<figure id="${e.slug}-${key}" ${index ? 'hidden' : ''}>
      <figcaption>${esc(label)}${captionExtra}</figcaption>
      ${renderCiPlot(e, key, metric, compact)}
    </figure>`
  }
  if (style === 'range') {
    return `<figure id="${e.slug}-${key}" ${index ? 'hidden' : ''}>
      <figcaption>${esc(label)}${captionExtra}</figcaption>
      ${renderRangePlot(e, key, metric, compact)}
    </figure>`
  }
  if (style === 'taxonomy') {
    return `<figure id="${e.slug}-${key}" ${index ? 'hidden' : ''}>
      <figcaption>${esc(label)}${captionExtra}</figcaption>
      ${renderTaxonomyPlot(e, key, metric, compact)}
    </figure>`
  }

  const max = Math.max(...e.series.map((row) => row[key])) || 1
  const rows = e.series
    .map((row, i) => {
      const value = row[key]
      const formatted = formatMetric(value, unit, digits)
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
    <figcaption>${esc(label)}${captionExtra}</figcaption>
    <div class="plot ${style}-plot">${units}${rows}</div>
  </figure>`
}

function verdictTone(verdict) {
  const v = String(verdict || '').toLowerCase()
  if (v === 'supported') return 'supported'
  if (v === 'refuted') return 'refuted'
  if (v === 'inconclusive') return 'inconclusive'
  if (v === 'hold') return 'hold'
  return 'baseline'
}

function facts(e) {
  const tone = verdictTone(e.verdict)
  return `<div class="facts"><span>N = ${e.sample_size} ${esc(e.sample_unit)}</span>
    <time datetime="${e.date}">${new Date(e.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</time>
    <span class="verdict verdict-${tone}">${esc(e.verdict)}</span></div>`
}

function renderSynthesis(e) {
  if (!e.synthesis) return ''
  const rows = e.synthesis.items
    .map(
      (item) => `<div class="rj-synth-row">
        <div class="rj-synth-head">
          <h3>${esc(item.label)}</h3>
          <span class="rj-synth-badge verdict-${esc(item.tone)}">${esc(item.status)}</span>
        </div>
        <p>${esc(item.body)}</p>
        ${
          item.metric_key && e.metrics[item.metric_key]
            ? `<button type="button" class="rj-synth-jump" data-switch-metric="${esc(e.slug)}-${esc(item.metric_key)}">Open ${esc(e.metrics[item.metric_key].short || e.metrics[item.metric_key].label)} chart</button>`
            : ''
        }
      </div>`,
    )
    .join('')
  return `<section class="rj-synthesis" aria-labelledby="synthesis-heading">
    <h2 id="synthesis-heading">${esc(e.synthesis.heading)}</h2>
    <p class="rj-synth-lead">${esc(e.synthesis.lead)}</p>
    <div class="rj-synth-list">${rows}</div>
  </section>`
}

function renderBlindSamples(e) {
  if (!e.blind_samples) return ''
  const bs = e.blind_samples
  const clipsHtml = bs.clips
    .map(
      (clip) => `<div class="rj-blind-clip">
        <div class="rj-blind-clip-head">
          <h3>${esc(clip.id)}</h3>
          <span class="rj-blind-cond">${esc(clip.condition)}</span>
        </div>
        <p class="rj-blind-ref"><strong>Reference:</strong> ${esc(clip.reference)}</p>
        <div class="rj-blind-outputs">
          ${clip.outputs
            .map(
              (o) => `<div class="rj-blind-row">
                <div class="rj-blind-meta">
                  <code class="rj-blind-code" data-blind-code="${esc(o.codename)}" data-blind-reveal="${esc(o.label)}">${esc(o.codename)}</code>
                  <span class="rj-blind-stat">${esc(o.summary)}</span>
                </div>
                <p class="rj-blind-text">${esc(o.text)}</p>
              </div>`,
            )
            .join('')}
        </div>
      </div>`,
    )
    .join('')

  const keyHtml = `<dl class="rj-blind-key" data-blind-key hidden>
    ${bs.unseal_key
      .map(
        (k) => `<div class="rj-blind-key-row"><dt><code>${esc(k.codename)}</code></dt><dd>${esc(k.label)} · <code>${esc(k.model)}</code></dd></div>`,
      )
      .join('')}
  </dl>`

  return `<section class="rj-blind" aria-labelledby="blind-heading" data-blind-root>
    <div class="rj-repro-head">
      <h2 id="blind-heading">${esc(bs.heading)}</h2>
      <button type="button" class="rj-repro-copy" data-blind-toggle aria-pressed="false">Reveal models</button>
    </div>
    <p class="rj-synth-lead">${esc(bs.lead)}</p>
    ${keyHtml}
    <div class="rj-blind-list">${clipsHtml}</div>
  </section>`
}

function renderReceiptAndRepro(e) {
  if (!e.receipt && !e.reproduction) return ''
  const receiptHtml = e.receipt
    ? `<section class="rj-receipt" aria-labelledby="receipt-heading">
        <h2 id="receipt-heading">${esc(e.receipt.heading)}</h2>
        <dl class="rj-receipt-list">
          ${e.receipt.facts
            .map(
              (f) => `<div class="rj-receipt-row">
                <dt>${esc(f.label)}</dt>
                <dd class="${f.mono ? 'rj-mono-val' : ''}${f.break_all ? ' rj-break-all' : ''}">${esc(f.value)}</dd>
              </div>`,
            )
            .join('')}
        </dl>
      </section>`
    : ''

  const reproHtml = e.reproduction
    ? `<section class="rj-repro" aria-labelledby="repro-heading">
        <div class="rj-repro-head">
          <h2 id="repro-heading">${esc(e.reproduction.heading)}</h2>
          <button type="button" class="rj-repro-copy" data-copy-target="#repro-commands" aria-live="polite">Copy commands</button>
        </div>
        ${e.reproduction.note ? `<p class="rj-repro-note">${esc(e.reproduction.note)}</p>` : ''}
        <pre id="repro-commands" tabindex="0" aria-label="Reproduction commands">${esc(e.reproduction.commands.join('\n'))}</pre>
      </section>`
    : ''

  return `${receiptHtml}${reproHtml}`
}

export function renderHomePage() {
  const cards = experiments
    .map(
      (e) => `<a class="card" href="${url(e)}" aria-labelledby="${e.slug}">
    <h2 id="${e.slug}">${esc(e.title)}</h2>
    <p>${esc(e.takeaway)}</p>
    ${graphic(e, Object.keys(e.metrics)[0], 0, { compact: true })}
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
      ${
        e.testing_banner
          ? `<div class="rj-testing-bar"><p class="rj-testing-banner"><strong>What we’re testing:</strong> ${esc(e.testing_banner)}</p><a class="rj-full-page-link" href="${url(e)}" target="_blank" rel="noopener">Open Full Page</a></div>`
          : ''
      }
      <dl><dt>Hypothesis</dt><dd>${esc(e.hypothesis)}</dd>
      <dt>Verdict</dt><dd><strong>${esc(e.verdict)}.</strong> ${esc(e.takeaway)}</dd></dl>
      <section class="evidence" aria-label="Evidence">
        ${measures.map(([key], i) => graphic(e, key, i)).join('')}
        <div class="switch" role="group" aria-label="Compare measures">
        ${measures.map(([key, m], i) => `<button aria-controls="${e.slug}-${key}" aria-pressed="${!i}">${esc(m.short || m.label)}</button>`).join('')}
        </div>
      </section>
      ${facts(e)}
      ${renderSynthesis(e)}
      ${renderBlindSamples(e)}
      ${renderReceiptAndRepro(e)}
      <details><summary>Controls &amp; Method</summary><h2>Controls</h2>${list(e.controls)}<h2>Method &amp; limits</h2>${list(e.method)}</details>
      <details><summary>Raw Ledger</summary>
        <div class="actions"><a download href="${json}">Download JSON</a><button data-copy aria-live="polite">Copy JSON</button><a href="${json}">View JSON</a></div>
        <pre id="raw-ledger-json" tabindex="0" aria-label="Experiment JSON">${JSON.stringify(e, null, 2).replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</pre>
        ${renderArtifactLinks(e.artifact_links, json)}
      </details>
      <a class="return" href="/">All experiments</a>
    </article>`,
  })
}
