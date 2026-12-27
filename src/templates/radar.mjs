import { RADAR_DOMAINS, RADAR_ITEMS, RADAR_META, RADAR_RINGS } from '../data/radar.mjs'
import { renderPage, escapeHtml } from './layout.mjs'

const SVG_W = 540
const SVG_H = 440
const CX = 270
const CY = 218

const RING_RADII = {
  adopt: { r0: 12, r1: 82, labelR: 68 },
  value: { r0: 82, r1: 110, labelR: 96 },
  trial: { r0: 110, r1: 136, labelR: 123 },
  retire: { r0: 136, r1: 158, labelR: 147 },
}

// Sector widths follow entry counts (Infrastructure & Auth holds the most) so blips never overlap
const DOMAIN_SECTORS = [
  { id: 'reasoning-coding', startDeg: -90, endDeg: -18, lines: ['Reasoning', '& Coding'], anchor: 'start' },
  { id: 'system1-decisions', startDeg: -18, endDeg: 42, lines: ['System 1', 'Decisions'], anchor: 'start' },
  { id: 'speech-audio', startDeg: 42, endDeg: 102, lines: ['Speech & Audio'], anchor: 'middle' },
  { id: 'image-video', startDeg: 102, endDeg: 156, lines: ['Image', '& Video'], anchor: 'end' },
  { id: 'infrastructure-auth', startDeg: 156, endDeg: 270, lines: ['Infrastructure', '& Auth'], anchor: 'end' },
]

const SECTOR_BY_ID = Object.fromEntries(DOMAIN_SECTORS.map((s) => [s.id, s]))

function polar(r, deg) {
  const rad = (deg * Math.PI) / 180
  return { x: +(CX + r * Math.cos(rad)).toFixed(2), y: +(CY + r * Math.sin(rad)).toFixed(2) }
}

function wedgePath(rInner, rOuter, startDeg, endDeg) {
  const p1 = polar(rOuter, startDeg)
  const p2 = polar(rOuter, endDeg)
  const p3 = polar(rInner, endDeg)
  const p4 = polar(rInner, startDeg)
  const large = endDeg - startDeg > 180 ? 1 : 0
  return `M ${p1.x} ${p1.y} A ${rOuter} ${rOuter} 0 ${large} 1 ${p2.x} ${p2.y} L ${p3.x} ${p3.y} A ${rInner} ${rInner} 0 ${large} 0 ${p4.x} ${p4.y} Z`
}

function annulusPath(rInner, rOuter) {
  return [
    `M ${CX} ${CY - rOuter}`,
    `A ${rOuter} ${rOuter} 0 1 0 ${CX} ${CY + rOuter}`,
    `A ${rOuter} ${rOuter} 0 1 0 ${CX} ${CY - rOuter}`,
    `M ${CX} ${CY - rInner}`,
    `A ${rInner} ${rInner} 0 1 1 ${CX} ${CY + rInner}`,
    `A ${rInner} ${rInner} 0 1 1 ${CX} ${CY - rInner}`,
    'Z',
  ].join(' ')
}

function computeBlipPositions(items) {
  const buckets = new Map()
  for (const item of items) {
    const key = `${item.domainId}:${item.ring}`
    if (!buckets.has(key)) buckets.set(key, [])
    buckets.get(key).push(item)
  }

  const coords = new Map()
  for (const [key, group] of buckets.entries()) {
    const [domainId, ringId] = key.split(':')
    const sector = SECTOR_BY_ID[domainId]
    const band = RING_RADII[ringId]
    const n = group.length

    // Keep well clear of top vertical axis ring labels (-90 / +270 deg)
    const padStart = sector.startDeg === -90 ? 23 : 9
    const padEnd = sector.endDeg === 270 ? 23 : 9
    const a0 = sector.startDeg + padStart
    const a1 = sector.endDeg - padEnd
    const rMin = band.r0 + 9
    const rMax = band.r1 - 8

    // Fewest evenly spaced rows whose arc length fits every blip at >= 15px spacing,
    // filled in proportion to each row's arc length so dense cells never overlap.
    const span = ((a1 - a0) * Math.PI) / 180
    const capacity = (r) => Math.max(1, Math.floor((r * span) / 14) + 1)
    let rows = [{ r: (rMin + rMax) / 2, count: n }]
    for (let k = 1; k <= 4; k++) {
      const radii = Array.from({ length: k }, (_, i) => (k === 1 ? (rMin + rMax) / 2 : rMin + ((rMax - rMin) * i) / (k - 1)))
      if (radii.reduce((sum, r) => sum + capacity(r), 0) < n) continue
      const total = radii.reduce((sum, r) => sum + r, 0)
      let left = n
      rows = radii
        .slice()
        .reverse()
        .map((r, i) => {
          const count = i === k - 1 ? left : Math.min(capacity(r), Math.round((n * r) / total))
          left -= count
          return { r, count }
        })
      break
    }

    let idx = 0
    for (const row of rows) {
      for (let j = 0; j < row.count && idx < n; j++, idx++) {
        const t = row.count === 1 ? 0.5 : j / (row.count - 1)
        const deg = a0 + t * (a1 - a0)
        coords.set(group[idx].id, polar(row.r, deg))
      }
    }
  }
  return coords
}

const COPY_ICON_SVG = `<svg class="rj-copy-ico" aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none"><rect x="5.5" y="5.5" width="8" height="8" rx="1.6" stroke="currentColor" stroke-width="1.4"/><path d="M10.5 5.5V3.6A1.6 1.6 0 0 0 8.9 2H3.6A1.6 1.6 0 0 0 2 3.6v5.3a1.6 1.6 0 0 0 1.6 1.6h1.9" stroke="currentColor" stroke-width="1.4"/></svg>`

const CHECK_ICON_SVG = `<svg class="rj-check-ico" aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M3 8.5l3.2 3.2L13 4.8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`

const SEARCH_ICON_SVG = `<svg class="rj-search-ico" aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="7" cy="7" r="4.8" stroke="currentColor" stroke-width="1.5"/><path d="M10.8 10.8L14 14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`

function hasSignal(val) {
  return Boolean(val && val !== '—' && val !== 'Not scored here')
}

function headlineSignal(item) {
  const parts = []
  if (hasSignal(item.costDisplay)) parts.push(item.costDisplay)
  if (hasSignal(item.latencyDisplay)) parts.push(item.latencyDisplay)
  if (!parts.length && hasSignal(item.accuracyDisplay)) parts.push(item.accuracyDisplay)
  return parts.slice(0, 2).join(' · ') || item.problemClass
}

function renderEvidence(item) {
  if (item.experimentSlug) {
    return `<a class="rj-evidence-link" href="/experiments/${escapeHtml(item.experimentSlug)}">${escapeHtml(item.experimentLabel)} study</a>`
  }
  const label = item.evidenceSource || 'Studio Radar'
  const note = item.evidenceNote ? ` title="${escapeHtml(item.evidenceNote)}"` : ''
  return `<span class="rj-provenance-text"${note}>${escapeHtml(label)}</span>`
}

function renderRadarSvg(items) {
  const coords = computeBlipPositions(items)
  const outerR = RING_RADII.retire.r1

  const ringWedges = RADAR_RINGS.map((ring) => {
    const band = RING_RADII[ring.id]
    return `<path class="rj-svg-ring rj-svg-ring-${ring.id}" d="${annulusPath(band.r0, band.r1)}" fill-rule="evenodd" data-svg-ring="${ring.id}" role="button" tabindex="0" aria-label="Filter adoption ring: ${escapeHtml(ring.label)}" aria-pressed="false"/>`
  }).join('\n')

  const sectorHighlights = DOMAIN_SECTORS.map((s) => {
    return `<path class="rj-svg-sector-highlight" d="${wedgePath(12, outerR, s.startDeg, s.endDeg)}" data-svg-domain-highlight="${s.id}" aria-hidden="true"/>`
  }).join('\n')

  const domainArcs = DOMAIN_SECTORS.map((s) => {
    const domain = RADAR_DOMAINS.find((d) => d.id === s.id)
    return `<path class="rj-svg-domain-arc" d="${wedgePath(outerR + 2, outerR + 10, s.startDeg + 1.5, s.endDeg - 1.5)}" data-svg-domain="${s.id}" role="button" tabindex="0" aria-label="Filter capability domain: ${escapeHtml(domain.label)}" aria-pressed="false"/>`
  }).join('\n')

  const spokes = DOMAIN_SECTORS.map((s) => {
    const p0 = polar(12, s.startDeg)
    const p1 = polar(outerR, s.startDeg)
    return `<line class="rj-svg-spoke" x1="${p0.x}" y1="${p0.y}" x2="${p1.x}" y2="${p1.y}"/>`
  }).join('\n')

  const ringLabels = RADAR_RINGS.map((ring) => {
    const y = CY - RING_RADII[ring.id].labelR
    const short = ring.id === 'adopt' ? 'Adopt' : ring.id === 'value' ? 'Value' : ring.id === 'trial' ? 'Trial' : 'Retire'
    const w = short.length * 6.1 + 10
    return `<g class="rj-svg-ring-label" data-svg-ring="${ring.id}" role="button" tabindex="0" aria-label="Filter adoption ring: ${escapeHtml(ring.label)}">
      <rect x="${(CX - w / 2).toFixed(1)}" y="${(y - 7).toFixed(1)}" width="${w.toFixed(1)}" height="14" rx="3"/>
      <text x="${CX}" y="${(y + 3.5).toFixed(1)}" text-anchor="middle">${short}</text>
    </g>`
  }).join('\n')

  const sectorLabels = DOMAIN_SECTORS.map((s) => {
    const domain = RADAR_DOMAINS.find((d) => d.id === s.id)
    const mid = (s.startDeg + s.endDeg) / 2
    const labelR = s.anchor === 'middle' ? outerR + 28 : outerR + 22
    const pt = polar(labelR, mid)
    const baseY = s.lines.length > 1 ? pt.y - 5 : pt.y + 4
    const tspans = s.lines
      .map((line, i) => `<tspan x="${pt.x}" dy="${i === 0 ? 0 : 14}">${escapeHtml(line)}</tspan>`)
      .join('')
    return `<text class="rj-svg-domain-label" x="${pt.x}" y="${baseY.toFixed(1)}" text-anchor="${s.anchor}" data-svg-domain="${s.id}" role="button" tabindex="0" aria-label="Filter capability domain: ${escapeHtml(domain.label)}">${tspans}</text>`
  }).join('\n')

  const blips = items
    .map((item) => {
      const pt = coords.get(item.id)
      const label = `${item.pick} · ${item.ringLabel} · ${item.domain}`
      const signal = headlineSignal(item)
      const shape =
        item.tier === 'eval'
          ? `<circle cx="${pt.x}" cy="${pt.y}" r="4.8"/>`
          : `<rect x="${(pt.x - 4.1).toFixed(2)}" y="${(pt.y - 4.1).toFixed(2)}" width="8.2" height="8.2" rx="1.4" transform="rotate(45 ${pt.x} ${pt.y})"/>`
      return `<g class="rj-svg-blip rj-blip-${item.ring}" data-blip-id="${escapeHtml(item.id)}" data-domain="${escapeHtml(item.domainId)}" data-ring="${escapeHtml(item.ring)}" data-tier="${escapeHtml(item.tier)}" data-pick="${escapeHtml(item.pick)}" data-ring-label="${escapeHtml(item.ringLabel)}" data-problem="${escapeHtml(item.problemClass)}" data-signal="${escapeHtml(signal)}" role="button" tabindex="0" aria-label="${escapeHtml(label)}">
        <title>${escapeHtml(label)}</title>
        <circle class="rj-blip-hit" cx="${pt.x}" cy="${pt.y}" r="10"/>
        ${shape}
      </g>`
    })
    .join('\n')

  return `<svg class="rj-radar-svg" viewBox="0 0 ${SVG_W} ${SVG_H}" role="img" aria-label="Interactive Studio Tech Radar mapping ${items.length} entries across five capability domains and four adoption rings">
    <g class="rj-svg-rings">${ringWedges}</g>
    <g class="rj-svg-sector-highlights">${sectorHighlights}</g>
    <g class="rj-svg-domain-arcs">${domainArcs}</g>
    <g class="rj-svg-grid" aria-hidden="true">
      <circle class="rj-svg-center" cx="${CX}" cy="${CY}" r="12"/>
      ${spokes}
    </g>
    <g class="rj-svg-labels">${ringLabels}${sectorLabels}</g>
    <g class="rj-svg-blips" id="radar-svg-blips">${blips}</g>
  </svg>`
}

function renderCard(item) {
  const showStatusQualifier =
    item.status &&
    item.status !== 'Default' &&
    item.status !== 'House Default' &&
    item.status !== 'Value Lane' &&
    item.status !== 'Retired'

  const signals = []
  if (hasSignal(item.costDisplay)) signals.push({ k: 'Cost', v: item.costDisplay })
  if (hasSignal(item.latencyDisplay)) signals.push({ k: 'Latency', v: item.latencyDisplay })
  if (hasSignal(item.accuracyDisplay)) signals.push({ k: 'Performance', v: item.accuracyDisplay, wide: true })

  const showSnapshot =
    item.snapshot &&
    item.snapshot !== item.pick &&
    item.snapshot.replace(/ · /g, ', ') !== item.copyId &&
    item.snapshot !== 'Studio Radar'

  const searchHaystack = [
    item.pick,
    item.copyId,
    item.snapshot,
    item.problemClass,
    item.domain,
    item.ringLabel,
    item.status,
    item.costDisplay,
    item.latencyDisplay,
    item.accuracyDisplay,
    item.rationale,
    item.evidenceSource,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

  const copyState = `<span class="rj-copy-state" aria-live="polite">${COPY_ICON_SVG}${CHECK_ICON_SVG}<span class="rj-copy-label">Copy</span></span>`
  const idTokens = escapeHtml(item.copyId)
    .split(' ')
    .map((t) => `<span class="rj-id-token">${t}</span>`)
    .join(' ')
  const stackTitleHtml =
    !item.isCompactPill && item.copyId !== item.pick
      ? `<h3 class="rj-stack-title">${escapeHtml(item.pick)}</h3>`
      : ''

  const copyPillHtml = item.isCompactPill
    ? `<button type="button" class="rj-model-pill" data-copy-id="${escapeHtml(item.copyId)}" aria-label="Copy ${escapeHtml(item.copyId)}">
        <span class="rj-model-id">${escapeHtml(item.pick)}</span>
        ${copyState}
      </button>`
    : `<button type="button" class="rj-model-pill rj-model-pill-wrap" data-copy-id="${escapeHtml(item.copyId)}" aria-label="Copy ${escapeHtml(item.copyId)}">
        <span class="rj-model-id">${idTokens}</span>
        ${copyState}
      </button>`

  const signalMarkup = signals.length
    ? `<dl class="rj-signal-grid">${signals
        .map(
          (s) =>
            `<div class="rj-signal-cell${s.wide && signals.length === 3 ? ' rj-signal-wide' : ''}"><dt>${s.k}</dt><dd>${escapeHtml(s.v)}</dd></div>`,
        )
        .join('')}</dl>`
    : '<div class="rj-signal-grid rj-signal-empty" aria-hidden="true"></div>'

  const metaParts = []
  if (showStatusQualifier) metaParts.push(item.status)
  metaParts.push(item.tier === 'eval' ? 'Model' : 'Studio')

  return `<article class="rj-entry-card" id="entry-${escapeHtml(item.id)}" data-radar-entry data-id="${escapeHtml(item.id)}" data-domain="${escapeHtml(item.domainId)}" data-ring="${escapeHtml(item.ring)}" data-tier="${escapeHtml(item.tier)}" data-cost="${item.costSort ?? ''}" data-latency="${item.latencySort ?? ''}" data-accuracy="${item.accuracySort ?? ''}" data-search="${escapeHtml(searchHaystack)}">
    <div class="rj-entry-top">
      <div class="rj-entry-badges">
        <span class="rj-ring-badge rj-ring-${escapeHtml(item.ring)}"><i aria-hidden="true"></i>${escapeHtml(item.ringShort)}</span>
        <span class="rj-entry-meta">${escapeHtml(metaParts.join(' · '))}</span>
      </div>
      ${renderEvidence(item)}
    </div>

    <div class="rj-entry-head">
      <p class="rj-entry-usecase">${escapeHtml(item.problemClass)}${showSnapshot ? ` <span class="rj-entry-sub">· ${escapeHtml(item.snapshot)}</span>` : ''}</p>
      ${stackTitleHtml}
    </div>

    <div class="rj-entry-cta">
      ${copyPillHtml}
    </div>

    ${signalMarkup}

    <details class="rj-guidance">
      <summary>When to use &amp; switch trigger</summary>
      <div class="rj-guidance-body">
        <p>${escapeHtml(item.rationale)}</p>
        ${item.reversalRule ? `<p class="rj-switch-rule"><strong>Switch trigger:</strong> ${escapeHtml(item.reversalRule)}</p>` : ''}
        ${item.evidenceNote ? `<p class="rj-source-note"><strong>Source note:</strong> ${escapeHtml(item.evidenceNote)}</p>` : ''}
      </div>
    </details>
  </article>`
}

export function renderRadarPage() {
  const totalCount = RADAR_ITEMS.length

  const ringCounts = Object.fromEntries(
    RADAR_RINGS.map((r) => [r.id, RADAR_ITEMS.filter((i) => i.ring === r.id).length]),
  )
  const ringOrder = { adopt: 0, value: 1, trial: 2, retire: 3 }
  const swimlanesHtml = RADAR_DOMAINS.map((domain) => {
    const items = RADAR_ITEMS.filter((i) => i.domainId === domain.id).sort(
      (a, b) => ringOrder[a.ring] - ringOrder[b.ring] || (a.tier === b.tier ? 0 : a.tier === 'eval' ? -1 : 1),
    )
    return `<section class="rj-swimlane" data-swimlane="${escapeHtml(domain.id)}" aria-labelledby="domain-${escapeHtml(domain.id)}">
      <div class="rj-swimlane-head">
        <div>
          <h2 id="domain-${escapeHtml(domain.id)}">${escapeHtml(domain.label)}</h2>
          <p class="rj-swimlane-desc">${escapeHtml(domain.description)}</p>
        </div>
        <span class="rj-swimlane-count" data-swimlane-count="${escapeHtml(domain.id)}">${items.length} ${items.length === 1 ? 'entry' : 'entries'}</span>
      </div>
      <div class="rj-swimlane-grid" data-swimlane-grid="${escapeHtml(domain.id)}">
        ${items.map(renderCard).join('\n')}
      </div>
    </section>`
  }).join('\n')

  const ringOverviewRows = RADAR_RINGS.map((ring) => {
    const count = ringCounts[ring.id]
    const pct = Math.max(4, Math.round((count / totalCount) * 100))
    return `<button type="button" class="rj-overview-row" data-ring-filter="${escapeHtml(ring.id)}" aria-pressed="false">
      <span class="rj-overview-copy">
        <span class="rj-overview-name"><i class="rj-swatch rj-swatch-${escapeHtml(ring.id)}" aria-hidden="true"></i>${escapeHtml(ring.label)}</span>
        <span class="rj-overview-desc">${escapeHtml(ring.description)}</span>
      </span>
      <span class="rj-overview-meter">
        <span class="rj-overview-bar" aria-hidden="true"><i class="rj-bar-${escapeHtml(ring.id)}" style="width:${pct}%"></i></span>
        <strong class="rj-overview-count">${count}</strong>
      </span>
    </button>`
  }).join('\n')

  const bodyHtml = `
    <div class="rj-radar-page">
      <section class="rj-hero">
        <h1 class="rj-hero-title">Radar</h1>
        <p class="rj-hero-lead">${escapeHtml(RADAR_META.summary)}</p>
        <div class="rj-ledger-strip">
          <span class="rj-ledger-fact"><strong>Updated</strong> ${escapeHtml(RADAR_META.updatedAt)}</span>
          <a class="rj-pill rj-pill-secondary rj-pill-mono" download href="/api/radar.json">Radar JSON</a>
        </div>
      </section>

      <section class="rj-toolbar" aria-label="Search, filter and order Radar entries">
        <div class="rj-search-field">
          <label class="sr-only" for="radar-search">Search models, tools, or use cases</label>
          ${SEARCH_ICON_SVG}
          <input id="radar-search" type="search" autocomplete="off" spellcheck="false" placeholder="Search models…"/>
          <button type="button" id="radar-search-clear" class="rj-search-clear" hidden aria-label="Clear search">Clear</button>
        </div>

        <div class="rj-ring-bar" role="group" aria-label="Filter by adoption ring" id="radar-ring-group">
          <button type="button" class="rj-filter-tab" data-ring-filter="all" aria-pressed="true">All</button>
          ${RADAR_RINGS.map(
            (ring) =>
              `<button type="button" class="rj-filter-tab" data-ring-filter="${escapeHtml(ring.id)}" aria-pressed="false" title="${escapeHtml(ring.label)} · ${ringCounts[ring.id]}"><i class="rj-swatch rj-swatch-${escapeHtml(ring.id)}" aria-hidden="true"></i>${escapeHtml(ring.shortLabel)}</button>`,
          ).join('\n          ')}
        </div>

        <label class="rj-select rj-select-domain">
          <span class="sr-only">Capability domain</span>
          <select id="radar-domain-select">
            <option value="all">All domains</option>
            ${RADAR_DOMAINS.map(
              (domain) => `<option value="${escapeHtml(domain.id)}">${escapeHtml(domain.label)} </option>`,
            ).join('\n            ')}
          </select>
        </label>

        <label class="rj-select">
          <span class="sr-only">Order entries</span>
          <select id="radar-sort-select">
            <option value="default">By domain</option>
            <option value="cost">Cheapest first</option>
            <option value="latency">Fastest first</option>
            <option value="accuracy">Best score first</option>
          </select>
        </label>

        <button type="button" class="rj-filter-tab rj-models-toggle" id="radar-models-toggle" data-live-feel aria-pressed="false" title="Hide studio standards and show evaluated models only"><i class="rj-legend-dot" aria-hidden="true"></i>Models only</button>
      </section>

      <section class="rj-radar-overview" aria-label="Radar chart and ring legend">
        <div class="rj-radar-map">
          ${renderRadarSvg(RADAR_ITEMS)}
        </div>
        <div class="rj-radar-panel">
          <div class="rj-panel-block">
            <h2 class="rj-panel-title">Adoption rings · select any ring or sector to filter</h2>
            <div class="rj-overview-rows" role="group" aria-label="Filter by adoption ring overview">
              ${ringOverviewRows}
            </div>
          </div>

          <div class="rj-radar-readout" id="radar-readout" aria-live="polite">
            <div class="rj-legend-line">
              <span><i class="rj-legend-dot" aria-hidden="true"></i>Evaluated model</span>
              <span><i class="rj-legend-diamond" aria-hidden="true"></i>Studio standard</span>
            </div>
            <div class="rj-readout-status">
              <span id="radar-status-text">Showing ${totalCount} of ${totalCount} entries</span>
              <button type="button" class="rj-inline-reset" id="radar-inline-reset" hidden>Reset filters</button>
            </div>
          </div>
        </div>
      </section>

      <section class="rj-radar-catalog" aria-label="Radar entries by capability domain">
        <div id="radar-swimlanes">
          ${swimlanesHtml}
        </div>

        <div id="radar-sorted-section" class="rj-sorted-section" hidden>
          <div class="rj-swimlane-head">
            <div>
              <h2 id="radar-sorted-heading">Sorted comparison</h2>
              <p class="rj-swimlane-desc" id="radar-sorted-desc">Measured entries ordered first; unmeasured studio defaults follow.</p>
            </div>
            <span class="rj-swimlane-count" id="radar-sorted-count">${totalCount} entries</span>
          </div>
          <div class="rj-swimlane-grid" id="radar-sorted-grid"></div>
        </div>

        <div class="rj-empty-state" id="radar-empty-state" hidden role="status" aria-live="polite">
          <h3 class="rj-empty-title">No Radar entries match these filters.</h3>
          <p class="rj-empty-detail" id="radar-empty-detail">Widen the search, adoption ring, or capability domain filter to view all ${totalCount} entries.</p>
          <button type="button" class="rj-pill rj-pill-secondary" id="radar-reset-btn">Reset filters</button>
        </div>
      </section>
    </div>
  `

  return renderPage({
    title: 'Radar · Studio models and tools',
    description: RADAR_META.summary,
    canonicalPath: '/radar',
    activeNav: 'radar',
    bodyHtml,
    extraScripts: ['/assets/js/radar-app.mjs'],
    pageKind: 'radar',
  })
}
