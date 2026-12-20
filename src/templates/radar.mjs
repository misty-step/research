import { RADAR_META, RADAR_ITEMS, getRadarPayload } from '../data/radar.mjs'
import { renderPage, escapeHtml } from './layout.mjs'

export function renderRadarPage() {
  const categories = ['All', ...new Set(RADAR_ITEMS.map((i) => i.category))]
  const houseCount = RADAR_ITEMS.filter((i) => i.tier === 'house').length
  const evalCount = RADAR_ITEMS.filter((i) => i.tier === 'eval').length

  const renderEvidence = (item) => {
    if (item.paperSlug) {
      return `<a class="rj-pill rj-pill-secondary rj-pill-mono" href="/papers/${escapeHtml(item.paperSlug)}">${escapeHtml(item.paperLabel)}</a>`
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
            <summary>Rationale &amp; reversal rule</summary>
            <p>${escapeHtml(item.rationale)}</p>
            ${item.evidenceNote ? `<p><strong>Source note:</strong> ${escapeHtml(item.evidenceNote)}</p>` : ''}
            <p><strong>Reversal trigger:</strong> ${escapeHtml(item.reversalRule)}</p>
          </details>
        </td>
        <td>
          <div style="display:flex;flex-direction:column;gap:4px;align-items:flex-start;">
            <span class="rj-tag rj-tag-${item.tier === 'house' ? 'baseline' : 'neutral'}">${item.tier === 'house' ? 'Tier 1 · House' : 'Tier 2 · Eval'}</span>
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
        <div class="rj-paper-top">
          <span class="rj-tag rj-tag-${item.tier === 'house' ? 'baseline' : 'neutral'}">${item.tier === 'house' ? 'Tier 1 · House' : 'Tier 2 · Eval'}</span>
          <span class="rj-tag rj-tag-${escapeHtml(item.statusTone)}">${escapeHtml(item.status)}</span>
        </div>
        <div>
          <div class="rj-tier-pick" style="font-size:0.95rem;">${escapeHtml(item.pick)}</div>
          <div class="rj-spark-label">${escapeHtml(item.problemClass)} · ${escapeHtml(item.category)}</div>
        </div>
        <dl class="rj-radar-card-grid">
          <div><dt>Cost</dt><dd>${escapeHtml(item.costDisplay)}</dd></div>
          <div><dt>Latency</dt><dd>${escapeHtml(item.latencyDisplay)}</dd></div>
          <div style="grid-column:1/-1;"><dt>Measured Accuracy / Craft</dt><dd>${escapeHtml(item.accuracyDisplay)}</dd></div>
        </dl>
        <p style="margin:0;font-size:0.875rem;line-height:1.5;color:var(--mb-muted);">${escapeHtml(item.rationale)}</p>
        <div class="rj-paper-card-foot" style="padding-top:10px;">
          <span class="rj-spark-label">${item.paperSlug ? 'Published study' : 'Evidence source'}</span>
          ${renderEvidence(item)}
        </div>
      </article>
    `,
  ).join('\n')

  const bodyHtml = `
    <div class="rj-container">
      <section class="rj-hero">
        <h1 class="rj-hero-title">Misty Step <em>RADAR.</em></h1>
        <p class="rj-hero-lead">${escapeHtml(RADAR_META.summary)}</p>
        <div class="rj-ledger-strip">
          <span class="rj-ledger-fact"><strong>Updated</strong> ${escapeHtml(RADAR_META.updatedAt)}</span>
          <span class="rj-ledger-fact"><strong>${houseCount}</strong> House / Ergonomic Picks</span>
          <span class="rj-ledger-fact"><strong>${evalCount}</strong> Experimental / Eval-Backed Picks</span>
          <a class="rj-pill rj-pill-secondary rj-pill-mono" href="/api/radar.json">Download RADAR JSON</a>
        </div>
      </section>

      <section class="rj-radar-controls" aria-label="Filter and sort RADAR picks">
        <div class="rj-radar-toolbar">
          <div class="rj-seg-group" role="group" aria-label="Filter by RADAR tier" id="radar-tier-group">
            <button type="button" class="rj-seg-btn" data-tier-filter="all" aria-pressed="true">All (${RADAR_ITEMS.length})</button>
            <button type="button" class="rj-seg-btn" data-tier-filter="eval" aria-pressed="false">Eval-Backed (${evalCount})</button>
            <button type="button" class="rj-seg-btn" data-tier-filter="house" aria-pressed="false">House / Ergonomic (${houseCount})</button>
          </div>

          <div class="rj-seg-group" role="group" aria-label="Sort picks" id="radar-sort-group">
            <button type="button" class="rj-seg-btn" data-sort="default" aria-pressed="true">Editorial Order</button>
            <button type="button" class="rj-seg-btn" data-sort="cost" aria-pressed="false">Lowest Cost</button>
            <button type="button" class="rj-seg-btn" data-sort="latency" aria-pressed="false">Lowest Latency</button>
            <button type="button" class="rj-seg-btn" data-sort="accuracy" aria-pressed="false">Highest Score</button>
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

        <div class="rj-inspector" id="radar-status-bar" aria-live="polite">
          <span class="rj-inspector-title">Showing ${RADAR_ITEMS.length} of ${RADAR_ITEMS.length} RADAR entries</span>
          <span class="rj-inspector-detail">Published papers are linked directly; internal studio benches awaiting full write-up are tagged with their benchmark source.</span>
        </div>
      </section>

      <section class="rj-section" style="margin-top:24px;" aria-label="RADAR comparison table">
        <div class="rj-table-wrap rj-radar-table-desktop" id="radar-table-wrap">
          <table class="rj-table" id="radar-table">
            <thead>
              <tr>
                <th>Pick &amp; Model Snapshot</th>
                <th>Tier &amp; Status</th>
                <th>Problem Class</th>
                <th>Measured Cost</th>
                <th>Measured Latency</th>
                <th>Accuracy &amp; Calibration</th>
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

      <section class="rj-section" aria-labelledby="retirements-heading">
        <div class="rj-section-head">
          <div>
            <h2 class="rj-section-title" id="retirements-heading">Explicit Retirements &amp; Standing Bans</h2>
            <p class="rj-section-note">What empirical benchmarks removed from production and the standing rule preventing silent drift.</p>
          </div>
        </div>
        <div class="rj-hyp-list">
          <div class="rj-hyp-card">
            <div class="rj-hyp-head">
              <span class="rj-hyp-title">Retired: google/gemini-decision-1 → replaced by google/gemini-decision-2</span>
              <span class="rj-tag rj-tag-signal">Retired 2026-12-19</span>
            </div>
            <p class="rj-hyp-ev">At the identical $0.10/M list price, Decision 2 cut First-Time Reader Clarity screenshot Brier error by 72% (0.0224 vs 0.0787), cut Visual Craft Brier error by 67% (0.0237 vs 0.0724), lowered median text latency 25% (124 ms vs 165 ms), and eliminated Decision 1’s false auto-accept on short-answer recall grading. See <a href="/papers/decision-model-bakeoff">Paper 02</a>.</p>
          </div>
          <div class="rj-hyp-card">
            <div class="rj-hyp-head">
              <span class="rj-hyp-title">Demoted to Fallback Only: cloudflare/clef-2</span>
              <span class="rj-tag rj-tag-caution">Transport Fallback Only</span>
            </div>
            <p class="rj-hyp-ev">Despite hitting the lowest median text latency (116 ms), clef-2 billed 7.2× more than liquid/d1.3-ultra ($0.1341 vs $0.0185/1k), failed linear separation on needs-human-action triage (0.9619 AUROC), and was the only evaluated model to flip on an adversarial prompt injection (1/16). Never cascade calibrated threshold bands across models. See <a href="/papers/decision-model-bakeoff">Paper 02</a>.</p>
          </div>
          <div class="rj-hyp-card">
            <div class="rj-hyp-head">
              <span class="rj-hyp-title">Standing Rule: Keep Independent Blind Review Mandatory (Do Not Weakly Substitute Self-Review)</span>
              <span class="rj-tag rj-tag-signal">Policy Locked</span>
            </div>
            <p class="rj-hyp-ev">Simulated self-introspection cost 1.05× fresh blind review ($0.0891 vs $0.0851/PR) and downgraded 70.6% (12/17) of self-spotted real bugs into non-blocking nits. Static diff review topped out at 15% blocker recall, confirming live blind walkthroughs as the authoritative merge gate. See <a href="/papers/review-topology-bakeoff">Paper 01</a>.</p>
          </div>
        </div>
      </section>
    </div>

    <script type="application/json" id="radar-data">${JSON.stringify(getRadarPayload()).replace(/</g, '\\u003c')}</script>
  `

  return renderPage({
    title: 'RADAR — Two-Tier Model & Primitive Picks',
    description: RADAR_META.summary,
    canonicalPath: '/radar',
    activeNav: 'radar',
    bodyHtml,
    extraScripts: ['/assets/js/radar-app.mjs'],
    pageKind: 'radar',
  })
}
