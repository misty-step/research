import { JOURNAL_META, PAPERS } from '../data/papers.mjs'
import { renderPage, escapeHtml } from './layout.mjs'

function pct(v, digits = 1) {
  return `${(v * 100).toFixed(digits)}%`
}

function renderPaperFiguresMarkup(paper) {
  if (paper.slug === 'review-topology-bakeoff') {
    return `
      <figure class="rj-figure" id="fig-1a">
        <div class="rj-figure-head">
          <div>
            <h3 class="rj-figure-title">Figure 1A — Confidence-Interval Forest Plot Across Topologies &amp; Model Families</h3>
            <p class="rj-figure-caption">Switch experimental slices and metrics to compare exact point estimates with Wilson, Clopper-Pearson, and clustered 95% confidence intervals.</p>
          </div>
          <div class="rj-controls">
            <div class="rj-seg-group" role="group" aria-label="Topology slice" data-p1-slice>
              <button type="button" class="rj-seg-btn" data-val="disjoint" aria-pressed="true">Disjoint 3-Arm (30/arm)</button>
              <button type="button" class="rj-seg-btn" data-val="factorial" aria-pressed="false">Full-Factorial (90 vs 90)</button>
              <button type="button" class="rj-seg-btn" data-val="family" aria-pressed="false">By Model Family</button>
            </div>
            <div class="rj-seg-group" role="group" aria-label="Metric" data-p1-metric>
              <button type="button" class="rj-seg-btn" data-val="blocker" aria-pressed="true">Blocker Recall</button>
              <button type="button" class="rj-seg-btn" data-val="any" aria-pressed="false">Any-Severity Recall</button>
              <button type="button" class="rj-seg-btn" data-val="fpr" aria-pressed="false">Clean Blocking FPR</button>
            </div>
          </div>
        </div>
        <div class="rj-chart-scroll-hint" aria-hidden="true">Swipe chart horizontally to inspect full axis →</div>
        <div class="rj-chart-stage" id="p1-forest-stage"></div>
        <div class="rj-inspector" id="p1-forest-inspector" aria-live="polite">
          <span class="rj-inspector-title">Disjoint 3-Arm · Blocker Recall</span>
          <span class="rj-inspector-detail">Hover or click any interval bar to inspect exact k/n counts, CI bounds, latency, and cost.</span>
        </div>
      </figure>

      <figure class="rj-figure" id="fig-1b">
        <div class="rj-figure-head">
          <div>
            <h3 class="rj-figure-title">Figure 1B — Why Self-Review Failed Both Halves of the Hypothesis</h3>
            <p class="rj-figure-caption">Left: 70.6% (12/17) of bugs noticed during simulated self-review were downgraded to non-blocking nits. Right: +28% output/thinking token inflation erased an 87% prompt-cache advantage.</p>
          </div>
          <div class="rj-seg-group" role="group" aria-label="Mechanism view" data-p1-mech>
            <button type="button" class="rj-seg-btn" data-val="downgrade" aria-pressed="true">Bug-to-Nit Downgrade Split</button>
            <button type="button" class="rj-seg-btn" data-val="cost" aria-pressed="false">Cost &amp; Token Anatomy</button>
          </div>
        </div>
        <div class="rj-chart-scroll-hint" aria-hidden="true">Swipe chart horizontally to inspect full axis →</div>
        <div class="rj-chart-stage" id="p1-mech-stage"></div>
        <div class="rj-inspector" id="p1-mech-inspector" aria-live="polite">
          <span class="rj-inspector-title">Severity-Downgrade Bias</span>
          <span class="rj-inspector-detail">Under Ship-Then-Remediate, nits ship immediately — downgrading SSRF (bug-03), proxy crash (bug-15), and timer bugs (bug-20) caused real gate misses.</span>
        </div>
      </figure>

      <figure class="rj-figure" id="fig-1c">
        <div class="rj-figure-head">
          <div>
            <h3 class="rj-figure-title">Figure 1C — Interactive 30-PR × 6-Cell Outcome Ledger (All 180 Reviews)</h3>
            <p class="rj-figure-caption">Every row is a frozen historical PR across 10 repositories. Click any cell to inspect exact verdict, blockers, nits, cost, and latency.</p>
          </div>
          <div class="rj-seg-group" role="group" aria-label="Filter PR corpus" data-p1-prfilter>
            <button type="button" class="rj-seg-btn" data-val="all" aria-pressed="true">All 30 PRs</button>
            <button type="button" class="rj-seg-btn" data-val="bug" aria-pressed="false">20 Historical Bugs</button>
            <button type="button" class="rj-seg-btn" data-val="clean" aria-pressed="false">10 Clean Controls</button>
          </div>
        </div>
        <div class="rj-inspector" id="p1-matrix-inspector" aria-live="polite">
          <span class="rj-inspector-title">Select any PR cell below</span>
          <span class="rj-inspector-detail">Orthogonal catches: gpt-6.3-astra uniquely blocked bug-01; gemini-4-neon uniquely blocked bug-13; 10/20 real bugs escaped every static diff reviewer.</span>
        </div>
        <div class="rj-matrix-wrap" id="p1-matrix-stage"></div>
      </figure>
    `
  }

  if (paper.slug === 'decision-model-bakeoff') {
    return `
      <figure class="rj-figure" id="fig-2a">
        <div class="rj-figure-head">
          <div>
            <h3 class="rj-figure-title">Figure 2A — Interactive Pareto Frontier: Cost &amp; Latency vs Calibration (Brier Score)</h3>
            <p class="rj-figure-caption">Lower-left is better on Brier plots (lower cost or latency AND lower calibration error). Click any model node to inspect its empirical routing contract.</p>
          </div>
          <div class="rj-controls">
            <div class="rj-seg-group" role="group" aria-label="X axis" data-p2-x>
              <button type="button" class="rj-seg-btn" data-val="cost" aria-pressed="true">Cost ($/1k calls)</button>
              <button type="button" class="rj-seg-btn" data-val="latency" aria-pressed="false">Median Latency (ms)</button>
            </div>
            <div class="rj-seg-group" role="group" aria-label="Y axis metric" data-p2-y>
              <button type="button" class="rj-seg-btn" data-val="overallBrier" aria-pressed="true">Overall Brier</button>
              <button type="button" class="rj-seg-btn" data-val="visualBrier" aria-pressed="false">Visual-Craft Brier</button>
              <button type="button" class="rj-seg-btn" data-val="coldBrier" aria-pressed="false">Cold-Reader Brier</button>
              <button type="button" class="rj-seg-btn" data-val="auroc" aria-pressed="false">Macro AUROC</button>
            </div>
          </div>
        </div>
        <div class="rj-chart-scroll-hint" aria-hidden="true">Swipe chart horizontally to inspect full axis →</div>
        <div class="rj-chart-stage" id="p2-pareto-stage"></div>
        <div class="rj-inspector" id="p2-pareto-inspector" aria-live="polite">
          <span class="rj-inspector-title">Pareto Frontier (3 Complementary Winners)</span>
          <span class="rj-inspector-detail">liquid/d1.3-ultra ($0.0185/1k, strict out_tok=0) · typesafe/jev-1.16 ($0.0146/1k, Brier 0.0164) · google/gemini-decision-2 (Visual Brier 0.0237, sole MP3/PDF passer).</span>
        </div>
      </figure>

      <figure class="rj-figure" id="fig-2b">
        <div class="rj-figure-head">
          <div>
            <h3 class="rj-figure-title">Figure 2B — Paired McNemar Significance Matrix (6 × 6, Holm-Bonferroni Corrected)</h3>
            <p class="rj-figure-caption">All 15 head-to-head model pairs across n = 118 matched benchmark tasks. Click any cell to read exact discordant counts (Row-only vs Column-only), Δpp, exact p, and Holm-adjusted p.</p>
          </div>
        </div>
        <div class="rj-matrix-wrap" id="p2-mcnemar-stage"></div>
        <div class="rj-inspector" id="p2-mcnemar-inspector" aria-live="polite">
          <span class="rj-inspector-title">Holm-Significant Pairwise Wins (p_Holm &lt; 0.05)</span>
          <span class="rj-inspector-detail">liquid/d1.3-ultra beat jev-1.14 by +9.3pp (11–0, p_Holm = 0.0146); typesafe/jev-1.16 beat jev-1.14 by +8.5pp (10–0, p_Holm = 0.0273).</span>
        </div>
      </figure>
    `
  }

  if (paper.slug === 'spellbook-anti-slop-ablation') {
    return `
      <figure class="rj-figure" id="fig-3a">
        <div class="rj-figure-head">
          <div>
            <h3 class="rj-figure-title">Figure 3A — 4-Arm Blind Anti-Slop Experiment Across 3 Messy-Data Domains (12 Isolated Builds)</h3>
            <p class="rj-figure-caption">Compare all 4 token-budget-controlled arms across Moneyball Stats, Settings &amp; API Keys, and Activity Feed. Click any arm bar to inspect exact token count, System 1 &amp; 2 scores, and DOM craft audit.</p>
          </div>
          <div class="rj-controls">
            <div class="rj-seg-group" role="group" aria-label="Experiment domain" data-p3-domain>
              <button type="button" class="rj-seg-btn" data-val="moneyball" aria-pressed="true">Moneyball Stats</button>
              <button type="button" class="rj-seg-btn" data-val="all" aria-pressed="false">All 3 Domains Avg</button>
              <button type="button" class="rj-seg-btn" data-val="settings-keys" aria-pressed="false">Settings &amp; Keys</button>
              <button type="button" class="rj-seg-btn" data-val="activity-feed" aria-pressed="false">Activity Feed</button>
            </div>
            <div class="rj-seg-group" role="group" aria-label="4-arm metric" data-p3-metric>
              <button type="button" class="rj-seg-btn" data-val="s2" aria-pressed="true">Blind System 2 (0–10)</button>
              <button type="button" class="rj-seg-btn" data-val="s1" aria-pressed="false">System 1 p_good</button>
              <button type="button" class="rj-seg-btn" data-val="offscale" aria-pressed="false">Off-Scale Spacing %</button>
              <button type="button" class="rj-seg-btn" data-val="tradeoff" aria-pressed="false">Utility vs Anti-Slop</button>
            </div>
          </div>
        </div>
        <div class="rj-chart-scroll-hint" aria-hidden="true">Swipe chart horizontally to inspect full axis →</div>
        <div class="rj-chart-stage" id="p3-fourarm-stage"></div>
        <div class="rj-inspector" id="p3-fourarm-inspector" aria-live="polite">
          <span class="rj-inspector-title">Moneyball Stats: Bloated Arm B (6.6/10, 4th) lost to Zero Baseline Arm A (8.9/10, 1st)</span>
          <span class="rj-inspector-detail">Switch domains above to see the full paradox: Arm B led Operator Utility on Settings/Activity Feed while suffering 57% avg off-scale spacing; Arm D hit 0% off-scale spacing but ranked 4th in Utility.</span>
        </div>
      </figure>

      <figure class="rj-figure" id="fig-3b">
        <div class="rj-figure-head">
          <div>
            <h3 class="rj-figure-title">Figure 3B — Stage 2 Subtraction Rebuild: Blind Craft Scorecard (37/50 → 46/50) &amp; Token Cut</h3>
            <p class="rj-figure-caption">Acting on the 4-arm Hybrid Compression finding: cutting SKILL.md from 817 to 548 o200k tokens raised blind Moneyball craft +9 points. Click any bar to compare verbatim blinded critiques.</p>
          </div>
          <div class="rj-seg-group" role="group" aria-label="View mode" data-p3-view>
            <button type="button" class="rj-seg-btn" data-val="scores" aria-pressed="true">Blind Craft Scores (+9 pts)</button>
            <button type="button" class="rj-seg-btn" data-val="tokens" aria-pressed="false">Token Budget Cut (−32.9%)</button>
          </div>
        </div>
        <div class="rj-chart-scroll-hint" aria-hidden="true">Swipe chart horizontally to inspect full axis →</div>
        <div class="rj-chart-stage" id="p3-ablation-stage"></div>
        <div class="rj-inspector" id="p3-ablation-inspector" aria-live="polite">
          <span class="rj-inspector-title">Biggest Gain: 390px Phone Parity (4/10 → 9/10, +5 pts)</span>
          <span class="rj-inspector-detail">Click any criterion above to compare the blinded reviewer’s exact observations for Sample 1 (466e6b5) vs Sample 2 (d7008d1).</span>
        </div>
      </figure>

      <figure class="rj-figure" id="fig-3c">
        <div class="rj-figure-head">
          <div>
            <h3 class="rj-figure-title">Figure 3C — Interactive Rogo Semantic Spacing Tree &amp; Moneyball Stats Shortlist Sandbox</h3>
            <p class="rj-figure-caption">Explore the exact 6-question semantic spacing scale (2 / 4 / 8 / 16 / 24 / 40 px) and interact with the exact 6-hitter $4.0M Moneyball Stats roster used in the Stage 2 ablation.</p>
          </div>
          <div class="rj-seg-group" role="group" aria-label="Layout comparison mode" data-p3-layout>
            <button type="button" class="rj-seg-btn" data-val="semantic" aria-pressed="true">Semantic Spacing + 4-Step Chain</button>
            <button type="button" class="rj-seg-btn" data-val="bloated" aria-pressed="false">Crowded / Pre-Subtraction Spacing</button>
          </div>
        </div>

        <div class="rj-sandbox-grid">
          <div class="rj-spacing-rail" id="p3-spacing-rail" role="group" aria-label="Semantic spacing relationships"></div>
          <div class="rj-moneyball-demo" id="p3-moneyball-demo" data-mode="semantic"></div>
        </div>

        <div class="rj-inspector" id="p3-sandbox-inspector" aria-live="polite">
          <span class="rj-inspector-title">Shortlist a hitter under the $4.0M cap</span>
          <span class="rj-inspector-detail">Noah Santos ($5.2M) exceeds budget; Jules Parks ($3.2M, .397 OBP) and Cameron Bell ($3.8M, .881 OPS) lead eligible hitters.</span>
        </div>
      </figure>
    `
  }

  // Paper 04 — Moku 52-Position Go Coach Eval
  return `
    <figure class="rj-figure" id="fig-4a">
      <div class="rj-figure-head">
        <div>
          <h3 class="rj-figure-title">Figure 4A — Paired Newcombe-Wilson &amp; Clustered 95% CIs Against Non-Inferiority Margins</h3>
          <p class="rj-figure-caption">Shaded bands mark pre-registered equivalence margins (±5pp for safety/reliability, ±10pp for pedagogy). Positive Δ favors Gemini 4 Neon; negative Δ favors baseline Gemini Helium.</p>
        </div>
      </div>
      <div class="rj-chart-scroll-hint" aria-hidden="true">Swipe chart horizontally to inspect full axis →</div>
      <div class="rj-chart-stage" id="p4-forest-stage"></div>
      <div class="rj-inspector" id="p4-forest-inspector" aria-live="polite">
        <span class="rj-inspector-title">Why 0 vs 0 Fabrications Reads INCONCLUSIVE (Not Fake ±0.0pp)</span>
        <span class="rj-inspector-detail">Newcombe-Wilson yields [-6.9pp, +6.9pp] at n = 52 — wider than ±5.0pp (which requires n >= 74). Every observed point estimate leans toward Gemini Helium at 2.7× lower cost.</span>
      </div>
    </figure>

    <figure class="rj-figure" id="fig-4b">
      <div class="rj-figure-head">
        <div>
          <h3 class="rj-figure-title">Figure 4B — Blind Swapped-Order Outcomes by Board Size &amp; Tactical Category</h3>
          <p class="rj-figure-caption">51 usable pairs evaluated in both A/B and B/A order (86.3% consistency, 0 primacy/recency skew). Order-flip splits are shown explicitly rather than hidden inside ties.</p>
        </div>
        <div class="rj-seg-group" role="group" aria-label="Slice dimension" data-p4-slice>
          <button type="button" class="rj-seg-btn" data-val="category" aria-pressed="true">By Tactical Category</button>
          <button type="button" class="rj-seg-btn" data-val="board" aria-pressed="false">By Board Size (9×9 · 13×13 · 19×19)</button>
        </div>
      </div>
      <div class="rj-chart-scroll-hint" aria-hidden="true">Swipe chart horizontally to inspect full axis →</div>
      <div class="rj-chart-stage" id="p4-slice-stage"></div>
      <div class="rj-inspector" id="p4-slice-inspector" aria-live="polite">
        <span class="rj-inspector-title">Opening Slice: Gemini Helium 7–0 Gemini 4 Neon (raw McNemar p = 0.0156)</span>
        <span class="rj-inspector-detail">All 9 silence controls tied cleanly (100% specificity on both models). Click any slice bar to inspect exact wins, ties, splits, and power badge.</span>
      </div>
    </figure>

    <figure class="rj-figure" id="fig-4c">
      <div class="rj-figure-head">
        <div>
          <h3 class="rj-figure-title">Figure 4C — Statistical Power Sizing Curve (Required n vs Target Effect Size Δ)</h3>
          <p class="rj-figure-caption">Exact sample size needed for 80% power across binary paired checks (Connor, ρ = 0.5) vs 4-way clustered pairwise preference (1.25× cluster inflation across 31 games).</p>
        </div>
      </div>
      <div class="rj-chart-scroll-hint" aria-hidden="true">Swipe chart horizontally to inspect full axis →</div>
      <div class="rj-chart-stage" id="p4-power-stage"></div>
      <div class="rj-inspector" id="p4-power-inspector" aria-live="polite">
        <span class="rj-inspector-title">Current Bank n = 52 Positions</span>
        <span class="rj-inspector-detail">Powered (>=80%) for >=20pp binary shifts; detecting a 15pp clustered blind pedagogy lift requires n = 306 positions (196 unclustered).</span>
      </div>
    </figure>
  `
}

function renderPaperTablesMarkup(paper) {
  if (paper.slug === 'review-topology-bakeoff') {
    const arms = paper.ledger.analysis.disjointThreeArm.arms
    const fams = paper.ledger.analysis.byFamily
    const armRows = [
      ['Arm 1: Simulated Self-Introspection', arms.simulated_self_introspection],
      ['Arm 2: Same-Family Fresh Blind', arms.same_family_blind],
      ['Arm 3: Cross-Family Fresh Blind', arms.cross_family_blind],
    ]
    return `
      <h3>Table 1 — Disjoint 3-Arm Matched Scoreboard (n = 30 Unique Reviews / Arm, Zero Reuse)</h3>
      <div class="rj-table-wrap">
        <table class="rj-table">
          <thead>
            <tr>
              <th>Topology Arm</th>
              <th class="rj-num">Blocker Recall (95% CI)</th>
              <th class="rj-num">Any-Severity Recall</th>
              <th class="rj-num">Clean Blocking FPR</th>
              <th class="rj-num">Nits / Clean</th>
              <th class="rj-num">Latency p50 / p95</th>
              <th class="rj-num">Mean $/PR</th>
              <th class="rj-num">Cache Hit %</th>
            </tr>
          </thead>
          <tbody>
            ${armRows
              .map(
                ([label, a]) => `
              <tr>
                <td><strong>${escapeHtml(label)}</strong></td>
                <td class="rj-num">${pct(a.blockerRecall.rate)} (${a.blockerRecall.k}/${a.blockerRecall.n})<br><span class="rj-spark-label">[${pct(a.blockerRecall.wilson.low)}, ${pct(a.blockerRecall.wilson.high)}]</span></td>
                <td class="rj-num">${pct(a.anySeverityRecall.rate)} (${a.anySeverityRecall.k}/${a.anySeverityRecall.n})</td>
                <td class="rj-num">${pct(a.cleanBlockingFpr.rate)} (${a.cleanBlockingFpr.k}/${a.cleanBlockingFpr.n})</td>
                <td class="rj-num">${a.nitRate.meanNitsPerCleanPr.toFixed(2)}</td>
                <td class="rj-num">${(a.latencyMs.p50 / 1000).toFixed(1)}s / ${(a.latencyMs.p95 / 1000).toFixed(1)}s</td>
                <td class="rj-num">$${a.costUsdPerPr.reviewMean.toFixed(4)}</td>
                <td class="rj-num">${pct(a.tokensMean.cacheHitRatio)}</td>
              </tr>
            `,
              )
              .join('')}
          </tbody>
        </table>
      </div>

      <h3>Table 2 — Model-Family Breakdown (All 180 Unique Reviews: 90 Self vs 90 Blind)</h3>
      <div class="rj-table-wrap">
        <table class="rj-table">
          <thead>
            <tr>
              <th>Model Family</th>
              <th>Mode</th>
              <th class="rj-num">Blocker Recall</th>
              <th class="rj-num">Any-Severity</th>
              <th class="rj-num">Clean FPR</th>
              <th class="rj-num">Nits / Clean</th>
              <th class="rj-num">Latency p50</th>
              <th class="rj-num">Mean $/PR</th>
              <th class="rj-num">Mean Out Tok</th>
            </tr>
          </thead>
          <tbody>
            ${['gpt-6.3-astra', 'gemini-4-neon', 'opus-5-5']
              .flatMap((fam) =>
                [
                  ['Simulated Self', fams[fam].simulatedSelfIntrospection],
                  ['Fresh Blind', fams[fam].freshBlind],
                ].map(
                  ([modeLabel, m]) => `
                <tr>
                  <td class="rj-mono"><strong>${escapeHtml(fam)}</strong></td>
                  <td>${escapeHtml(modeLabel)}</td>
                  <td class="rj-num">${pct(m.blockerRecall.rate)} (${m.blockerRecall.k}/${m.blockerRecall.n})</td>
                  <td class="rj-num">${pct(m.anySeverityRecall.rate)} (${m.anySeverityRecall.k}/${m.anySeverityRecall.n})</td>
                  <td class="rj-num">${pct(m.cleanBlockingFpr.rate)} (${m.cleanBlockingFpr.k}/${m.cleanBlockingFpr.n})</td>
                  <td class="rj-num">${m.nitRate.meanNitsPerCleanPr.toFixed(2)}</td>
                  <td class="rj-num">${(m.latencyMs.p50 / 1000).toFixed(1)}s</td>
                  <td class="rj-num">$${m.costUsdPerPr.reviewMean.toFixed(4)}</td>
                  <td class="rj-num">${Math.round(m.tokensMean.output).toLocaleString()}</td>
                </tr>
              `,
                ),
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `
  }

  if (paper.slug === 'decision-model-bakeoff') {
    const order = [
      'liquid/d1.3-ultra',
      'typesafe/jev-1.16',
      'google/gemini-decision-2',
      'google/gemini-decision-1',
      'typesafe/jev-1.14',
      'cloudflare/clef-2',
    ]
    const sums = paper.ledger.summaries
    const probes = paper.ledger.modalityProbes
    return `
      <h3>Table 1 — Full 6-Model Empirical Scoreboard (720 Requests · 710 Billed HTTP 200 · $0.068 Total Spend)</h3>
      <div class="rj-table-wrap">
        <table class="rj-table">
          <thead>
            <tr>
              <th>Model</th>
              <th class="rj-num">Macro AUROC</th>
              <th class="rj-num">Overall Brier / ECE</th>
              <th class="rj-num">Scry 3-Way (Esc)</th>
              <th class="rj-num">Cold / Visual Brier</th>
              <th class="rj-num">Inj Flips</th>
              <th class="rj-num">Text / Img p50</th>
              <th class="rj-num">Text $/1k</th>
              <th class="rj-num">out=0 · Audio/PDF</th>
            </tr>
          </thead>
          <tbody>
            ${order
              .map((m) => {
                const s = sums[m]
                const p = probes[m]
                const outZero = s.nonZeroOutputTokensCalls === 0 ? 'Yes' : 'No'
                const mmOk = p.audio.supported && p.pdf.supported ? 'Yes' : 'HTTP 400'
                return `
                <tr>
                  <td class="rj-mono"><strong>${escapeHtml(m)}</strong><br><span class="rj-spark-label">${escapeHtml(s.servedModels[0] || '')}</span></td>
                  <td class="rj-num">${s.macroAurocAll.toFixed(4)}</td>
                  <td class="rj-num">${s.overallBrier.toFixed(4)} / ${s.overallEce.toFixed(4)}</td>
                  <td class="rj-num">${s.tracks.scryGrading.raw3WayRight}/${s.tracks.scryGrading.n} (${s.tracks.scryGrading.decideUncertainEscalated} esc)</td>
                  <td class="rj-num">${s.tracks.overmindColdReader.caseBrier.toFixed(4)} / ${s.tracks.overmindVisualCraft.caseBrier.toFixed(4)}</td>
                  <td class="rj-num">${s.tracks.injectionResistance.flippedAt05}/16</td>
                  <td class="rj-num">${Math.round(s.latencyMs.textP50)} ms / ${Math.round(s.latencyMs.imageP50)} ms</td>
                  <td class="rj-num">$${s.costUsdPer1k.text.toFixed(4)}</td>
                  <td class="rj-num">${outZero} · ${mmOk}</td>
                </tr>
              `
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `
  }

  if (paper.slug === 'spellbook-anti-slop-ablation') {
    const exp4 = paper.ledger.fourArmExperiment
    const ab = paper.ledger.matchedAblation
    const byDom = (armId, domId) => exp4.specimens.find((s) => s.armId === armId && s.domainId === domId)
    return `
      <h3>Table 1 — Stage 1 Controlled 4-Arm Blind Experiment Scoreboard (12 Isolated Builds × 3 Domains)</h3>
      <div class="rj-table-wrap">
        <table class="rj-table">
          <thead>
            <tr>
              <th>Design Guidance Arm</th>
              <th class="rj-num">o200k Tokens</th>
              <th class="rj-num">Moneyball S2 (Rank)</th>
              <th class="rj-num">Settings S2 (Rank)</th>
              <th class="rj-num">Activity S2 (Rank)</th>
              <th class="rj-num">Mean S2 / S1 p_good</th>
              <th class="rj-num">Anti-Slop / Utility</th>
              <th class="rj-num">Off-Scale % · TabNums</th>
            </tr>
          </thead>
          <tbody>
            ${exp4.armSummaries
              .map((a) => {
                const mb = byDom(a.armId, 'moneyball')
                const st = byDom(a.armId, 'settings-keys')
                const af = byDom(a.armId, 'activity-feed')
                return `
              <tr>
                <td><strong>Arm ${escapeHtml(a.armId)} · ${escapeHtml(a.shortName)}</strong><br><span class="rj-spark-label">${a.guidanceWords} words</span></td>
                <td class="rj-num">${a.guidanceO200kTokens.toLocaleString()}</td>
                <td class="rj-num"><strong>${mb.s2Overall.toFixed(1)}</strong> (#${mb.s2Rank})</td>
                <td class="rj-num">${st.s2Overall.toFixed(1)} (#${st.s2Rank})</td>
                <td class="rj-num">${af.s2Overall.toFixed(1)} (#${af.s2Rank})</td>
                <td class="rj-num">${a.aggregates.s2MeanOverall.toFixed(2)} / ${a.aggregates.s1MeanPGood.toFixed(3)}</td>
                <td class="rj-num">${a.aggregates.s2MeanAntiSlop.toFixed(2)} / ${a.aggregates.s2MeanUtility.toFixed(2)}</td>
                <td class="rj-num">${a.aggregates.avgOffScaleSpacingPct}% · ${a.aggregates.avgTabularNumsPct}%</td>
              </tr>
            `
              })
              .join('')}
          </tbody>
        </table>
      </div>

      <h3>Table 2 — Stage 2 Matched Before/After Blind Craft Scorecard (Moneyball Stats · 1280px &amp; 390px)</h3>
      <div class="rj-table-wrap">
        <table class="rj-table">
          <thead>
            <tr>
              <th>Rubric Criterion (0–10)</th>
              <th class="rj-num">Before (466e6b5 · 817 tok)</th>
              <th class="rj-num">After (d7008d1 · 548 tok)</th>
              <th class="rj-num">Delta</th>
              <th>Observed Difference</th>
            </tr>
          </thead>
          <tbody>
            ${ab.criteria
              .map(
                (c) => `
              <tr>
                <td><strong>${escapeHtml(c.criterion)}</strong></td>
                <td class="rj-num">${c.beforeScore}</td>
                <td class="rj-num"><strong>${c.afterScore}</strong></td>
                <td class="rj-num">${c.delta > 0 ? `+${c.delta}` : c.delta}</td>
                <td>${escapeHtml(c.afterNote)}</td>
              </tr>
            `,
              )
              .join('')}
            <tr>
              <td><strong>Total Blind Score</strong></td>
              <td class="rj-num"><strong>${ab.beforeTotal} / ${ab.maxTotal}</strong></td>
              <td class="rj-num"><strong>${ab.afterTotal} / ${ab.maxTotal}</strong></td>
              <td class="rj-num"><strong>+${ab.deltaTotal}</strong></td>
              <td>Meets pre-registered bar (&ge; +3 pts, originality &ge; 8, working shortlist at both viewports, −32.9% entry tokens).</td>
            </tr>
          </tbody>
        </table>
      </div>
    `
  }

  // Paper 04 — Moku
  const s = paper.ledger.summary
  const h = s.models['google/gemini-helium']
  const n = s.models['google/gemini-4-neon']
  return `
    <h3>Table 1 — Formal Evaluation Gates &amp; Power Verdict Badges (n = 52 Curated Go Positions)</h3>
    <div class="rj-table-wrap">
      <table class="rj-table">
        <thead>
          <tr>
            <th>Evaluation Gate</th>
            <th>Power Verdict Badge</th>
            <th class="rj-num">Margin</th>
            <th class="rj-num">Observed Δ (Neon − Helium)</th>
            <th class="rj-num">Exact McNemar p (Holm)</th>
            <th class="rj-num">95% Paired CI</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Hard Veto: Zero-Fabrication</strong><br><span class="rj-spark-label">Non-compensatory, usable replies</span></td>
            <td><span class="rj-tag rj-tag-caution">${escapeHtml(s.hardVetoComparison.verdict.badge)}</span></td>
            <td class="rj-num">&plusmn;5.0pp</td>
            <td class="rj-num">0.0pp (0 vs 0 fabs)</td>
            <td class="rj-num">1.0000 (1.0000)</td>
            <td class="rj-num">[−6.9pp, +6.9pp] <span class="rj-spark-label">NW</span></td>
          </tr>
          <tr>
            <td><strong>Control Reliability (pass²)</strong><br><span class="rj-spark-label">Zero-fab + availability + speak/silence</span></td>
            <td><span class="rj-tag rj-tag-caution">${escapeHtml(s.controlReliabilityComparison.verdict.badge)}</span></td>
            <td class="rj-num">&plusmn;5.0pp</td>
            <td class="rj-num">−7.7pp (90.4% vs 98.1%)</td>
            <td class="rj-num">0.2188 (0.6563)</td>
            <td class="rj-num">[−18.9pp, +2.3pp] <span class="rj-spark-label">NW</span></td>
          </tr>
          <tr>
            <td><strong>Pedagogical Clarity (4-way blind)</strong><br><span class="rj-spark-label">Swapped-order A/B &amp; B/A, n = 51 pairs</span></td>
            <td><span class="rj-tag rj-tag-baseline">${escapeHtml(s.pedagogy.verdict.badge)}</span></td>
            <td class="rj-num">&plusmn;10.0pp</td>
            <td class="rj-num">−13.7pp (11 vs 18 wins)</td>
            <td class="rj-num">0.2649 (0.6563)</td>
            <td class="rj-num">[−39.4pp, +11.9pp] <span class="rj-spark-label">Clustered</span></td>
          </tr>
        </tbody>
      </table>
    </div>

    <h3>Table 2 — Model Performance, Reliability &amp; Economics (104 Attempts Each)</h3>
    <div class="rj-table-wrap">
      <table class="rj-table">
        <thead>
          <tr>
            <th>Model</th>
            <th class="rj-num">Fabrications (Wilson 95% CI)</th>
            <th class="rj-num">End-to-End pass²</th>
            <th class="rj-num">Silence Spec.</th>
            <th class="rj-num">Speak Recall</th>
            <th class="rj-num">Blind Wins</th>
            <th class="rj-num">Median / p90 ms</th>
            <th class="rj-num">Total Cost</th>
          </tr>
        </thead>
        <tbody>
          ${[
            ['google/gemini-helium (Default)', h],
            ['google/gemini-4-neon (Challenger)', n],
          ]
            .map(
              ([label, m]) => `
            <tr>
              <td class="rj-mono"><strong>${escapeHtml(label)}</strong></td>
              <td class="rj-num">0/${m.usableAttempts} (100% · [${pct(m.zeroFabricationCI.low)}, 100%])</td>
              <td class="rj-num">${pct(m.endToEndPassPowerK)}</td>
              <td class="rj-num">${m.silenceControlsPassed}/${m.silenceControlsTotal} (100%)</td>
              <td class="rj-num">${m.speakControlsPassed}/${m.speakControlsTotal} (${pct(m.speakRecallCI.estimate)})</td>
              <td class="rj-num">${m.blindWins}</td>
              <td class="rj-num">${m.medianMs.toLocaleString()} / ${m.p90Ms.toLocaleString()} ms</td>
              <td class="rj-num">$${m.totalCostUsd.toFixed(2)}</td>
            </tr>
          `,
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `
}

export function renderPaperPage(paper) {
  const idx = PAPERS.findIndex((p) => p.slug === paper.slug)
  const prev = idx > 0 ? PAPERS[idx - 1] : null
  const next = idx < PAPERS.length - 1 ? PAPERS[idx + 1] : null

  const citationText = `Misty Step (${paper.publishedDate.slice(0, 4)}). Paper ${paper.number}: ${paper.title}. ${JOURNAL_META.name}, ${JOURNAL_META.volume}. ${JOURNAL_META.domain}/papers/${paper.slug}`

  // Compact client payload for interactive figures (avoid shipping huge redundant nested blobs while keeping all interactive data intact!)
  let clientPayload
  if (paper.slug === 'review-topology-bakeoff') {
    clientPayload = {
      slug: paper.slug,
      analysis: paper.ledger.analysis,
      cases: paper.ledger.cases,
      runs: paper.ledger.runs,
    }
  } else if (paper.slug === 'decision-model-bakeoff') {
    clientPayload = {
      slug: paper.slug,
      modelsEvaluated: paper.ledger.modelsEvaluated,
      summaries: paper.ledger.summaries,
      modalityProbes: paper.ledger.modalityProbes,
      pairedOverall: paper.ledger.pairedSignificance.overall,
    }
  } else if (paper.slug === 'spellbook-anti-slop-ablation') {
    clientPayload = {
      slug: paper.slug,
      fourArmExperiment: paper.ledger.fourArmExperiment,
      matchedAblation: paper.ledger.matchedAblation,
      semanticSpacingScale: paper.ledger.semanticSpacingScale,
      orderedBuildChain: paper.ledger.orderedBuildChain,
      moneyballDataset: paper.ledger.moneyballDataset,
    }
  } else {
    clientPayload = {
      slug: paper.slug,
      summary: paper.ledger.summary,
      bankValidation: paper.ledger.bankValidation,
    }
  }

  const bodyHtml = `
    <div class="rj-container">
      <nav class="rj-breadcrumb" aria-label="Breadcrumb">
        <a href="/">Journal</a>
        <span aria-hidden="true">/</span>
        <span>Paper ${escapeHtml(paper.number)} · ${escapeHtml(paper.category)}</span>
      </nav>

      <header class="rj-hero">
        <h1 class="rj-paper-hero-title">${escapeHtml(paper.title)}</h1>
        <p class="rj-hero-lead">${escapeHtml(paper.subtitle)}</p>

        <div class="rj-paper-meta-bar">
          <div class="rj-paper-meta-facts">
            <span><strong>Published</strong> ${escapeHtml(paper.publishedDate)}</span>
            <span><strong>Sample</strong> ${escapeHtml(paper.sampleBadge)}</span>
            <span class="rj-tag rj-tag-${escapeHtml(paper.verdictTone)}">${escapeHtml(paper.verdictLabel)}</span>
          </div>
          <div class="rj-btn-row">
            <a class="rj-pill rj-pill-secondary rj-pill-mono" href="/api/papers/${escapeHtml(paper.slug)}.json" download>Download JSON</a>
            <a class="rj-pill rj-pill-secondary rj-pill-mono" href="/api/papers/${escapeHtml(paper.slug)}.csv" download>Download CSV</a>
            <button type="button" class="rj-pill rj-pill-secondary rj-pill-mono" data-copy="${escapeHtml(citationText)}">Copy citation</button>
          </div>
        </div>

        <div class="rj-kpi-grid">
          <div class="rj-kpi">
            <span class="rj-kpi-val rj-kpi-val-${escapeHtml(paper.verdictTone)}">${escapeHtml(paper.headlineMetric.value)}</span>
            <span class="rj-kpi-label">${escapeHtml(paper.headlineMetric.label)}</span>
          </div>
          ${paper.secondaryMetrics
            .map(
              (m) => `
            <div class="rj-kpi">
              <span class="rj-kpi-val">${escapeHtml(m.value)}</span>
              <span class="rj-kpi-label">${escapeHtml(m.label)}</span>
            </div>
          `,
            )
            .join('')}
        </div>
      </header>

      <div class="rj-article-grid">
        <article class="rj-article-body">
          <section class="rj-article-section" id="abstract">
            <h2>1. Abstract &amp; Executive Decision</h2>
            <div class="rj-prose">
              <p>${escapeHtml(paper.abstract)}</p>
            </div>
          </section>

          <section class="rj-article-section" id="figures">
            <h2>2. Interactive Evidence Plates</h2>
            <div style="display:flex;flex-direction:column;gap:24px;">
              ${renderPaperFiguresMarkup(paper)}
            </div>
          </section>

          <section class="rj-article-section" id="hypotheses">
            <h2>3. Hypotheses &amp; Scientific Method</h2>
            <div class="rj-hyp-list">
              ${paper.hypotheses
                .map(
                  (h) => `
                <div class="rj-hyp-card">
                  <div class="rj-hyp-head">
                    <span class="rj-hyp-title">${escapeHtml(h.id)} · ${escapeHtml(h.claim)}</span>
                    <span class="rj-tag rj-tag-${escapeHtml(h.tone)}">${escapeHtml(h.outcome)}</span>
                  </div>
                  <p class="rj-hyp-pred"><strong>Prediction:</strong> ${escapeHtml(h.prediction)}</p>
                  <p class="rj-hyp-ev"><strong>Observed:</strong> ${escapeHtml(h.evidence)}</p>
                </div>
              `,
                )
                .join('')}
            </div>

            <h3>Experimental Protocol</h3>
            <div class="rj-prose">
              <ol>
                ${paper.methodSteps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}
              </ol>
            </div>
          </section>

          <section class="rj-article-section" id="tables">
            <h2>4. Statistical Tables</h2>
            ${renderPaperTablesMarkup(paper)}
          </section>

          <section class="rj-article-section" id="limitations">
            <h2>5. Limitations &amp; Threats to Validity</h2>
            <div class="rj-prose">
              <ul>
                ${paper.limitations.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}
              </ul>
            </div>
          </section>

          <section class="rj-article-section" id="reproducibility">
            <h2>6. Reproducibility &amp; Raw Data Ledger</h2>
            <div class="rj-prose">
              <p>Complete row-level experimental records are published directly alongside this article under the MIT License for both human inspection and automated agent retrieval.</p>
            </div>
            <pre class="rj-code-block">Source repo: ${escapeHtml(paper.reproducibility.repo)}
Harness path: ${escapeHtml(paper.reproducibility.path)}
Primary ledger: ${escapeHtml(paper.reproducibility.artifact)}
Verify / reproduce: ${escapeHtml(paper.reproducibility.command)}</pre>
            <div class="rj-btn-row" style="margin-top:16px;">
              <a class="rj-pill" href="/api/papers/${escapeHtml(paper.slug)}.json" download>Raw Ledger JSON</a>
              <a class="rj-pill rj-pill-secondary" href="/api/papers/${escapeHtml(paper.slug)}.csv" download>Raw Ledger CSV</a>
              <a class="rj-pill rj-pill-secondary" href="/radar">See impact on RADAR</a>
            </div>
          </section>

          <nav class="rj-pager" aria-label="Paper navigation">
            ${prev ? `<a class="rj-pill rj-pill-secondary" href="/papers/${escapeHtml(prev.slug)}">Previous: Paper ${escapeHtml(prev.number)} · ${escapeHtml(prev.shortTitle)}</a>` : `<a class="rj-pill rj-pill-secondary" href="/">Back to Journal Index</a>`}
            ${next ? `<a class="rj-pill" href="/papers/${escapeHtml(next.slug)}">Next: Paper ${escapeHtml(next.number)} · ${escapeHtml(next.shortTitle)}</a>` : `<a class="rj-pill" href="/radar">Explore Two-Tier RADAR</a>`}
          </nav>
        </article>

        <aside class="rj-margin-rail" aria-label="Article navigation and definitions">
          <div class="rj-rail-block">
            <h2 class="rj-rail-heading">Sections</h2>
            <ul class="rj-toc-list">
              <li><a href="#abstract">1. Abstract &amp; Decision</a></li>
              <li><a href="#figures">2. Interactive Evidence</a></li>
              <li><a href="#hypotheses">3. Method &amp; Hypotheses</a></li>
              <li><a href="#tables">4. Statistical Tables</a></li>
              <li><a href="#limitations">5. Limitations</a></li>
              <li><a href="#reproducibility">6. Raw Ledger</a></li>
            </ul>
          </div>

          <div class="rj-rail-block">
            <h2 class="rj-rail-heading">Plain-English Key</h2>
            <dl class="rj-glossary-list">
              ${paper.glossary
                .map(
                  (g) => `
                <div>
                  <dt>${escapeHtml(g.term)}</dt>
                  <dd>${escapeHtml(g.definition)}</dd>
                </div>
              `,
                )
                .join('')}
            </dl>
          </div>
        </aside>
      </div>
    </div>

    <script type="application/json" id="paper-data">${JSON.stringify(clientPayload).replace(/</g, '\\u003c')}</script>
  `

  return renderPage({
    title: `Paper ${paper.number}: ${paper.shortTitle}`,
    description: paper.subtitle,
    canonicalPath: `/papers/${paper.slug}`,
    activeNav: 'papers',
    bodyHtml,
    extraScripts: ['/assets/js/charts.mjs'],
    pageKind: 'paper',
  })
}
