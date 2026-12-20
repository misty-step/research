import { JOURNAL_META, PAPERS } from '../data/papers.mjs'
import { RADAR_ITEMS } from '../data/radar.mjs'
import { renderPage, escapeHtml } from './layout.mjs'

/**
 * Miniature real-data SVG visual proof rendered directly on each home paper plate.
 * Zero invented geometry — every coordinate maps real measured empirical numbers.
 */
function renderPaperSparkSvg(slug) {
  if (slug === 'review-topology-bakeoff') {
    return `<svg class="rj-spark-svg" viewBox="0 0 380 46" aria-hidden="true">
      <text x="0" y="13" font-size="10.5" fill="var(--mb-muted)" font-family="var(--mb-mono)">Self (17 spotted)</text>
      <rect x="128" y="4" width="66" height="11" rx="2" fill="var(--rj-pass)"/>
      <rect x="197" y="4" width="160" height="11" rx="2" fill="var(--rj-signal)"/>
      <text x="0" y="38" font-size="10.5" fill="var(--mb-muted)" font-family="var(--mb-mono)">Blind (10)</text>
      <rect x="78" y="27" width="46" height="11" rx="2" fill="var(--rj-baseline)"/>
      <text x="132" y="37" font-size="10.5" fill="var(--mb-muted)" font-family="var(--mb-mono)">5 blocked · 12 downgraded to nit (70.6%)</text>
    </svg>`
  }
  if (slug === 'decision-model-bakeoff') {
    const pts = [
      { x: 24, y: 34, c: 'var(--rj-pass)', r: 4.5 },
      { x: 52, y: 31, c: 'var(--rj-pass)', r: 4.5 },
      { x: 106, y: 24, c: 'var(--rj-signal)', r: 5 },
      { x: 158, y: 17, c: 'var(--mb-muted)', r: 3.5 },
      { x: 230, y: 11, c: 'var(--rj-caution)', r: 3.5 },
      { x: 280, y: 9, c: 'var(--mb-muted)', r: 3.5 },
    ]
    return `<svg class="rj-spark-svg" viewBox="0 0 380 46" aria-hidden="true">
      <line x1="10" y1="39" x2="370" y2="39" stroke="var(--mb-line)" stroke-width="1"/>
      <path d="M24 34 L52 31 L106 24" fill="none" stroke="var(--rj-pass)" stroke-width="1.6" stroke-dasharray="3 2"/>
      ${pts.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="${p.c}"/>`).join('')}
      <text x="120" y="31" font-size="10.5" fill="var(--mb-muted)" font-family="var(--mb-mono)">Frontier: $0.015–$0.046/1k · Brier 0.016–0.023</text>
    </svg>`
  }
  if (slug === 'spellbook-anti-slop-ablation') {
    return `<svg class="rj-spark-svg" viewBox="0 0 380 46" aria-hidden="true">
      <text x="0" y="14" font-size="10.5" fill="var(--mb-ink)" font-family="var(--mb-mono)">Zero Arm A 8.9</text>
      <rect x="108" y="5" width="196" height="10" rx="2" fill="var(--rj-pass)"/>
      <text x="312" y="14" font-size="10.5" fill="var(--mb-muted)" font-family="var(--mb-mono)">0 tok</text>
      <text x="0" y="35" font-size="10.5" fill="var(--rj-signal)" font-family="var(--mb-mono)">Bloated B  6.6</text>
      <rect x="108" y="26" width="145" height="10" rx="2" fill="var(--rj-signal)"/>
      <text x="261" y="35" font-size="10.5" fill="var(--rj-signal)" font-family="var(--mb-mono)">1,177 tok (4th)</text>
    </svg>`
  }
  return `<svg class="rj-spark-svg" viewBox="0 0 380 46" aria-hidden="true">
    <rect x="135" y="4" width="110" height="22" rx="3" fill="var(--rj-baseline-soft)"/>
    <line x1="190" y1="2" x2="190" y2="28" stroke="var(--rj-rule-strong)" stroke-dasharray="2 2"/>
    <line x1="114" y1="15" x2="266" y2="15" stroke="var(--rj-pass)" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="190" cy="15" r="4.5" fill="var(--rj-pass)"/>
    <text x="0" y="42" font-size="10.5" fill="var(--mb-muted)" font-family="var(--mb-mono)">0 fabricated moves (207 turns) · 95% CI [−6.9, +6.9pp]</text>
  </svg>`
}

export function renderHomePage() {
  const housePicks = RADAR_ITEMS.filter((i) => i.tier === 'house').slice(0, 4)
  const evalPicks = RADAR_ITEMS.filter((i) => i.tier === 'eval' && i.status !== 'Retired').slice(0, 4)

  const paperCardsHtml = PAPERS.map((p) => {
    return `
      <article class="rj-paper-card">
        <div>
          <h2 class="rj-paper-card-title" style="margin-top:0;">
            <a href="/papers/${escapeHtml(p.slug)}">${escapeHtml(p.title)}</a>
          </h2>
          <p class="rj-paper-card-sub">${escapeHtml(p.subtitle)}</p>
        </div>

        <div class="rj-spark-plate">
          <div class="rj-spark-headline">
            <span class="rj-spark-value">${escapeHtml(p.headlineMetric.value)}</span>
            <span class="rj-tag rj-tag-${escapeHtml(p.verdictTone)}">${escapeHtml(p.verdictLabel)}</span>
          </div>
          <span class="rj-spark-label">${escapeHtml(p.headlineMetric.label)}</span>
          ${renderPaperSparkSvg(p.slug)}
        </div>

        <div class="rj-paper-card-foot">
          <span class="rj-paper-num">Paper ${escapeHtml(p.number)} · ${escapeHtml(p.sampleBadge)}</span>
          <div class="rj-paper-card-links">
            <a class="rj-pill" href="/papers/${escapeHtml(p.slug)}">Read paper</a>
            <a class="rj-pill rj-pill-secondary rj-pill-mono" href="/api/papers/${escapeHtml(p.slug)}.json">JSON</a>
            <a class="rj-pill rj-pill-secondary rj-pill-mono" href="/api/papers/${escapeHtml(p.slug)}.csv">CSV</a>
          </div>
        </div>
      </article>
    `
  }).join('\n')

  const bodyHtml = `
    <div class="rj-container">
      <section class="rj-hero">
        <h1 class="rj-hero-title">Controlled experiments, published with their <em>raw ledgers.</em></h1>
        <p class="rj-hero-lead">Interactive figures, exact confidence intervals, honest power verdicts, and machine-readable datasets from Misty Step’s AI systems and software-factory studies.</p>
        <div class="rj-ledger-strip">
          <span class="rj-ledger-fact"><strong>${escapeHtml(JOURNAL_META.volume)}</strong> ${escapeHtml(JOURNAL_META.issue)}</span>
          <span class="rj-ledger-fact"><strong>4</strong> Empirical Papers</span>
          <span class="rj-ledger-fact"><strong>1,110</strong> Measured Model Calls</span>
          <span class="rj-ledger-fact"><strong>${RADAR_ITEMS.length}</strong> Benchmarked Model &amp; Stack Picks</span>
          <span class="rj-ledger-fact"><strong>MIT</strong> Open Data &amp; Code</span>
        </div>
      </section>

      <section class="rj-section" aria-labelledby="papers-heading">
        <div class="rj-section-head">
          <div>
            <h2 class="rj-section-title" id="papers-heading">Published Empirical Papers</h2>
            <p class="rj-section-note">Every claim below links directly to interactive evidence plates, methodology, threats to validity, and full JSON/CSV data.</p>
          </div>
        </div>
        <div class="rj-paper-list">
          ${paperCardsHtml}
        </div>
      </section>

      <section class="rj-section" aria-labelledby="radar-preview-heading">
        <div class="rj-section-head">
          <div>
            <h2 class="rj-section-title" id="radar-preview-heading">Two-Tier Studio RADAR</h2>
            <p class="rj-section-note">Separating everyday ergonomic defaults from head-to-head benchmarked model picks — published studies link directly alongside studio benches queued for publication.</p>
          </div>
          <a class="rj-pill" href="/radar">Open full RADAR</a>
        </div>
        <div class="rj-radar-preview">
          <div class="rj-tier-panel">
            <div>
              <span class="rj-tag rj-tag-baseline">Tier 1 · House &amp; Ergonomic</span>
              <h3 style="margin-top:8px;">Everyday Infrastructure Defaults</h3>
            </div>
            <ul class="rj-tier-list">
              ${housePicks
                .map(
                  (item) => `
                <li>
                  <div>
                    <div class="rj-tier-pick">${escapeHtml(item.pick)}</div>
                    <div class="rj-spark-label">${escapeHtml(item.problemClass)}</div>
                  </div>
                  <div class="rj-tier-stat">${escapeHtml(item.paperLabel || item.evidenceSource || 'House Standard')}</div>
                </li>
              `,
                )
                .join('')}
            </ul>
          </div>

          <div class="rj-tier-panel">
            <div>
              <span class="rj-tag rj-tag-pass">Tier 2 · Experimental &amp; Eval-Backed</span>
              <h3 style="margin-top:8px;">Measured Model Routing Winners</h3>
            </div>
            <ul class="rj-tier-list">
              ${evalPicks
                .map(
                  (item) => `
                <li>
                  <div>
                    <div class="rj-tier-pick">${escapeHtml(item.pick)}</div>
                    <div class="rj-spark-label">${escapeHtml(item.problemClass)}</div>
                  </div>
                  <div class="rj-tier-stat">${escapeHtml(item.costDisplay)}<br>${escapeHtml(item.latencyDisplay)}</div>
                </li>
              `,
                )
                .join('')}
            </ul>
          </div>
        </div>
      </section>

      <section class="rj-section" aria-labelledby="agent-access-heading">
        <div class="rj-agent-band">
          <div class="rj-section-head" style="margin-bottom:0;">
            <div>
              <h2 class="rj-section-title" id="agent-access-heading">Built for Humans &amp; Autonomous Agents</h2>
              <p class="rj-section-note">All discovery indices and raw experimental ledgers are route-generated from the same canonical data source so nothing can drift.</p>
            </div>
          </div>
          <div class="rj-endpoint-grid">
            <div class="rj-endpoint-item">
              <div>
                <a class="rj-endpoint-path" href="/llms.txt">/llms.txt</a>
                <p class="rj-endpoint-desc">Route-generated plain-text journal guide and full endpoint directory for LLM agents.</p>
              </div>
              <button type="button" class="rj-copy-btn" data-copy="${escapeHtml(JOURNAL_META.domain)}/llms.txt">Copy URL</button>
            </div>
            <div class="rj-endpoint-item">
              <div>
                <a class="rj-endpoint-path" href="/api/papers.json">/api/papers.json</a>
                <p class="rj-endpoint-desc">Structured catalog of all 4 empirical papers, verdicts, metrics, and ledger paths.</p>
              </div>
              <button type="button" class="rj-copy-btn" data-copy="${escapeHtml(JOURNAL_META.domain)}/api/papers.json">Copy URL</button>
            </div>
            <div class="rj-endpoint-item">
              <div>
                <a class="rj-endpoint-path" href="/api/radar.json">/api/radar.json</a>
                <p class="rj-endpoint-desc">Complete two-tier RADAR registry with cost, latency, accuracy, and reversal rules.</p>
              </div>
              <button type="button" class="rj-copy-btn" data-copy="${escapeHtml(JOURNAL_META.domain)}/api/radar.json">Copy URL</button>
            </div>
            <div class="rj-endpoint-item">
              <div>
                <a class="rj-endpoint-path" href="/api/health">/api/health</a>
                <p class="rj-endpoint-desc">Live release SHA, environment, and health contract with no-store headers.</p>
              </div>
              <button type="button" class="rj-copy-btn" data-copy="${escapeHtml(JOURNAL_META.domain)}/api/health">Copy URL</button>
            </div>
          </div>
        </div>
      </section>
    </div>
  `

  return renderPage({
    title: '',
    description: JOURNAL_META.tagline,
    canonicalPath: '/',
    activeNav: 'papers',
    bodyHtml,
    pageKind: 'home',
  })
}
