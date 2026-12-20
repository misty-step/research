import { RADAR_META, RADAR_ITEMS } from '../data/radar.mjs'
import { renderPage, escapeHtml } from './layout.mjs'

export function renderRadarPage() {
  const categories = ['All', ...new Set(RADAR_ITEMS.map((i) => i.category))]
  const houseCount = RADAR_ITEMS.filter((i) => i.tier === 'house').length
  const evalCount = RADAR_ITEMS.filter((i) => i.tier === 'eval').length

  const renderEvidence = (item) => {
    if (item.experimentSlug) {
      return `<a class="rj-pill rj-pill-secondary rj-pill-mono" href="/experiments/${escapeHtml(item.experimentSlug)}">${escapeHtml(item.experimentLabel)}</a>`
    }
    const label = item.evidenceSource || 'Studio Bench'
    const note = item.evidenceNote ? ` title="${escapeHtml(item.evidenceNote)}"` : ''
    return `<span class="rj-tag rj-tag-neutral"${note}>${escapeHtml(label)}</span>`
  }

  const desktopRows = RADAR_ITEMS.map(
    (item) => `
      <tr data-radar-row data-tier="${escapeHtml(item.tier)}" data-category="${escapeHtml(item.category)}" data-cost="${item.costSort ?? ''}" data-latency="${item.latencySort ?? ''}" data-accuracy="${item.accuracySort ?? ''}">
        <td>
          <div class="rj-tier-pick">${escapeHtml(item.pick)}</div>
          <div class="rj-spark-label">${escapeHtml(item.snapshot)}</div>
          <details class="rj-radar-details">
            <summary>When to use</summary>
            <p>${escapeHtml(item.rationale)}</p>
            ${item.evidenceNote ? `<p><strong>Source note:</strong> ${escapeHtml(item.evidenceNote)}</p>` : ''}
            ${item.reversalRule ? `<p><strong>When to switch:</strong> ${escapeHtml(item.reversalRule)}</p>` : ''}
          </details>
        </td>
        <td>
          <div style="display:flex;flex-direction:column;gap:4px;align-items:flex-start;">
            <span class="rj-tag rj-tag-${item.tier === 'house' ? 'baseline' : 'neutral'}">${item.tier === 'house' ? 'Studio' : 'Model'}</span>
            <span class="rj-tag rj-tag-${escapeHtml(item.statusTone)}">${escapeHtml(item.status)}</span>
          </div>
        </td>
        <td>
          <div>${escapeHtml(item.problemClass)}</div>
          <div class="rj-spark-label">${escapeHtml(item.category)}</div>
        </td>
        <td class="rj-mono">${escapeHtml(item.costDisplay)}</td>
        <td class="rj-mono">${escapeHtml(item.latencyDisplay)}</td>
        <td class="rj-mono">${escapeHtml(item.accuracyDisplay)}</td>
        <td>
          ${renderEvidence(item)}
        </td>
      </tr>
    `,
  ).join('\n')

  const mobileCards = RADAR_ITEMS.map(
    (item) => `
      <article class="rj-radar-card" data-radar-card data-tier="${escapeHtml(item.tier)}" data-category="${escapeHtml(item.category)}" data-cost="${item.costSort ?? ''}" data-latency="${item.latencySort ?? ''}" data-accuracy="${item.accuracySort ?? ''}">
        <div class="rj-experiment-top">
          <span class="rj-tag rj-tag-${item.tier === 'house' ? 'baseline' : 'neutral'}">${item.tier === 'house' ? 'Studio' : 'Model'}</span>
          <span class="rj-tag rj-tag-${escapeHtml(item.statusTone)}">${escapeHtml(item.status)}</span>
        </div>
        <div>
          <div class="rj-tier-pick" style="font-size:0.95rem;">${escapeHtml(item.pick)}</div>
          <div class="rj-spark-label">${escapeHtml(item.problemClass)} · ${escapeHtml(item.category)}</div>
        </div>
        <dl class="rj-radar-card-grid">
          <div><dt>Cost</dt><dd>${escapeHtml(item.costDisplay)}</dd></div>
          <div><dt>Latency</dt><dd>${escapeHtml(item.latencyDisplay)}</dd></div>
          <div style="grid-column:1/-1;"><dt>Performance</dt><dd>${escapeHtml(item.accuracyDisplay)}</dd></div>
        </dl>
        <p style="margin:0;font-size:0.875rem;line-height:1.5;color:var(--mb-muted);">${escapeHtml(item.rationale)}</p>
        <div class="rj-experiment-card-foot" style="padding-top:10px;">
          <span class="rj-spark-label">${item.experimentSlug ? 'Published study' : 'Evidence source'}</span>
          ${renderEvidence(item)}
        </div>
      </article>
    `,
  ).join('\n')

  const bodyHtml = `
    <div class="rj-container">
      <section class="rj-hero">
        <h1 class="rj-hero-title">RADAR</h1>
        <p class="rj-hero-lead">${escapeHtml(RADAR_META.summary)}</p>
        <div class="rj-ledger-strip">
          <span class="rj-ledger-fact"><strong>Updated</strong> ${escapeHtml(RADAR_META.updatedAt)}</span>
          <a class="rj-pill rj-pill-secondary rj-pill-mono" download href="/api/radar.json">RADAR JSON</a>
        </div>
      </section>

      <section class="rj-radar-controls" aria-label="Filter and sort RADAR picks">
        <details class="filters"><summary>Filter &amp; sort</summary>
        <div class="rj-radar-toolbar">
          <div class="rj-seg-group" role="group" aria-label="Filter by RADAR tier" id="radar-tier-group">
            <button type="button" class="rj-seg-btn" data-tier-filter="all" aria-pressed="true">All (${RADAR_ITEMS.length})</button>
            <button type="button" class="rj-seg-btn" data-tier-filter="eval" aria-pressed="false">Models (${evalCount})</button>
            <button type="button" class="rj-seg-btn" data-tier-filter="house" aria-pressed="false">Studio (${houseCount})</button>
          </div>

          <div class="rj-seg-group" role="group" aria-label="Sort picks" id="radar-sort-group">
            <button type="button" class="rj-seg-btn" data-sort="default" aria-pressed="true">Default</button>
            <button type="button" class="rj-seg-btn" data-sort="cost" aria-pressed="false">Cost</button>
            <button type="button" class="rj-seg-btn" data-sort="latency" aria-pressed="false">Latency</button>
            <button type="button" class="rj-seg-btn" data-sort="accuracy" aria-pressed="false">Score</button>
          </div>
        </div>

        <div class="rj-chip-row" role="group" aria-label="Filter by category" id="radar-category-group">
          ${categories
            .map(
              (cat, idx) =>
                `<button type="button" class="rj-chip" data-cat-filter="${escapeHtml(cat)}" aria-pressed="${idx === 0 ? 'true' : 'false'}">${escapeHtml(cat)}</button>`,
            )
            .join('\n          ')}
        </div>

        </details>
        <div class="rj-inspector" id="radar-status-bar" aria-live="polite">
          <span class="rj-inspector-title">Showing ${RADAR_ITEMS.length} of ${RADAR_ITEMS.length} RADAR entries</span>
          <span class="rj-inspector-detail"></span>
        </div>
      </section>

      <section class="rj-section"  aria-label="RADAR comparison table">
        <div class="rj-table-wrap rj-radar-table-desktop" id="radar-table-wrap">
          <table class="rj-table" id="radar-table">
            <thead>
              <tr>
                <th>Recommendation</th>
                <th>Status</th>
                <th>Use case</th>
                <th>Cost</th>
                <th>Latency</th>
                <th>Performance</th>
                <th>Evidence</th>
              </tr>
            </thead>
            <tbody id="radar-tbody">
              ${desktopRows}
            </tbody>
          </table>
        </div>

        <div class="rj-radar-cards" id="radar-cards">
          ${mobileCards}
        </div>

        <div class="rj-empty-state" id="radar-empty-state" hidden role="status" aria-live="polite">
          <h3 class="rj-empty-title" id="radar-empty-title">No RADAR entries match these filters.</h3>
          <p class="rj-empty-detail" id="radar-empty-detail">Widen the tier or category filter, or reset to view all ${RADAR_ITEMS.length} entries.</p>
          <button type="button" class="rj-pill rj-pill-secondary" id="radar-reset-btn">Reset filters</button>
        </div>
      </section>

    </div>
  `

  return renderPage({
    title: 'RADAR — Technology choices',
    description: RADAR_META.summary,
    canonicalPath: '/radar',
    activeNav: 'radar',
    bodyHtml,
    extraScripts: ['/assets/js/radar-app.mjs'],
    pageKind: 'radar',
  })
}
