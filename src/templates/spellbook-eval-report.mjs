import { facts, graphic } from './experiments.mjs'
import { escapeHtml as esc, renderPage } from './layout.mjs'

function tierBadge(tier) {
  if (tier === 'rare-but-critical') return '<span class="se-chip se-chip-warn">Rare but critical</span>'
  if (tier === 'explicit-mode') return '<span class="se-chip se-chip-fyi">Explicit user mode</span>'
  return '<span class="se-chip se-chip-decision">Core high-frequency</span>'
}

export function renderSpellbookEvalReport(e) {
  const s = e.spellbook_eval
  const url = `/experiments/${e.slug}`
  const files = `/artifacts/${e.slug}`
  const winnerId = 'arm-C-marmalade'
  const winnerArm = s.arms.find((a) => a.id === winnerId) || s.arms[s.arms.length - 1]
  const baselineArm = s.arms.find((a) => a.id === 'baseline') || s.arms[0]
  const d2 = s.decision2_summary
  const measures = Object.entries(e.metrics)

  const kpis = [
    {
      label: 'Baseline broadsheet collapse',
      val: `${baselineArm.broadsheet_mean}/100`,
      tone: baselineArm.broadsheet_mean >= 30 ? 'is-bad' : '',
      sub: `${baselineArm.collapsed_count}/${baselineArm.n_trials} collapsed · Decision-2 P(news)=${(baselineArm.d2_newspaper_mean * 100).toFixed(0)}%`,
    },
    {
      label: `Recommended (${winnerArm.short_label})`,
      val: `${winnerArm.broadsheet_mean}/100`,
      tone: 'is-ok',
      sub: `${winnerArm.collapsed_count}/${winnerArm.n_trials} collapsed · Decision-2 P(news)=${(winnerArm.d2_newspaper_mean * 100).toFixed(1)}%`,
    },
    {
      label: 'Cross-task visual diversity',
      val: `${baselineArm.diversity_index} to ${winnerArm.diversity_index}`,
      tone: 'is-cobalt',
      sub: 'Pairwise palette, font, polarity, radius & layout spread (0–100)',
    },
    {
      label: 'Modern software craft',
      val: `${winnerArm.blind_modern_mean} / 10`,
      tone: 'is-cobalt',
      sub: `${winnerArm.generic_saas_count}/3 Generic SaaS · 3/3 distinct families (vs 2/3 Generic on Ban-Only)`,
    },
  ]

  const armRows = s.arms
    .map((a) => {
      const isWin = a.id === winnerId
      const broadTone = a.broadsheet_mean >= 30 ? 'is-bad' : a.broadsheet_mean <= 10 ? 'is-ok' : 'is-ember'
      return `<tr class="${isWin ? 'is-winner' : ''}">
        <td><strong>${esc(a.label)}</strong>${isWin ? ' <span class="se-chip se-chip-decision">Recommended</span>' : ''}<br><small style="color:var(--se-muted)">${esc(a.what_it_tells_us)}</small></td>
        <td class="se-bar-cell"><strong>${a.broadsheet_mean}/100</strong> <small>(${a.collapsed_count}/${a.n_trials})</small><div class="se-bar-track"><div class="se-bar-fill ${broadTone}" style="width:${Math.min(100, a.broadsheet_mean)}%"></div></div></td>
        <td><strong>${(a.d2_newspaper_mean * 100).toFixed(1)}%</strong><br><small style="color:var(--se-muted)">modern ${(a.d2_modern_mean * 100).toFixed(0)}%</small></td>
        <td class="se-bar-cell"><strong>${a.diversity_index}/100</strong><div class="se-bar-track"><div class="se-bar-fill" style="width:${Math.min(100, a.diversity_index)}%"></div></div></td>
        <td><strong>${(a.d2_identity_mean * 100).toFixed(1)}%</strong><br><small style="color:var(--se-muted)">Generic SaaS ${a.generic_saas_count}/3</small></td>
        <td><strong>${a.blind_modern_mean}/10</strong> <small>(craft ${a.blind_craft_mean})</small><br><small style="color:var(--se-muted)">${esc(a.visual_families.join(' · '))}</small></td>
        <td>${a.overflow_violations === 0 ? '<span class="se-chip se-chip-fyi">0 px</span>' : `<span class="se-chip se-chip-bad">${a.overflow_violations} fail</span>`}</td>
      </tr>`
    })
    .join('')

  const synCards = [
    ['Broadsheet Reduction (lower better)', s.compositional.broadsheet_score, 'pts'],
    ['Cross-Task Visual Diversity', s.compositional.diversity_index, 'pts'],
    ['Blind Craft Score (1–10)', s.compositional.blind_craft, 'pts'],
  ]
    .map(
      ([label, c, unit]) => `<div class="se-synergy-card">
        <h3>${esc(label)}</h3>
        <div class="se-synergy-row"><span>Detox alone (B vs base)</span><strong>${c.liftA >= 0 ? '+' : ''}${c.liftA} ${unit}</strong></div>
        <div class="se-synergy-row"><span>Marmalade alone (C vs base)</span><strong>${c.liftB >= 0 ? '+' : ''}${c.liftB} ${unit}</strong></div>
        <div class="se-synergy-row"><span>Expected additive (B + C)</span><span>${c.expectedAdditive >= 0 ? '+' : ''}${c.expectedAdditive} ${unit}</span></div>
        <div class="se-synergy-row"><span>Observed composed (B+C)</span><strong>${c.liftAB >= 0 ? '+' : ''}${c.liftAB} ${unit}</strong></div>
        <div class="se-synergy-row"><span>Interaction delta</span><span class="se-chip ${c.synergy >= 2 ? 'se-chip-fyi' : c.synergy <= -2 ? 'se-chip-warn' : 'se-chip-decision'}">${c.synergy >= 0 ? '+' : ''}${c.synergy} · ${esc(c.classification)}</span></div>
      </div>`,
    )
    .join('')

  const shotCards = s.trials
    .map((t) => {
      const isWin = t.arm === winnerId
      const pillTone = t.collapsed_to_newspaper ? 'se-chip-bad' : 'se-chip-fyi'
      return `<article class="se-shot-card ${isWin ? 'is-winner' : ''}" data-se-shot-task="${esc(t.task)}">
        <div class="se-shot-media">
          <img src="${files}/screenshots/${esc(t.id)}-1440.png" alt="${esc(t.arm_label)} rendering of ${esc(t.task_label)} at 1440px" loading="lazy">
        </div>
        <div class="se-shot-body">
          <div class="se-shot-head">
            <span class="se-shot-title">${esc(t.arm_short)} · ${esc(t.task_short)}</span>
            <span class="se-chip ${pillTone}">${t.broadsheet_score}/100</span>
          </div>
          <div class="se-shot-metrics">
            <span>D2 news ${(t.d2_newspaper * 100).toFixed(0)}%</span>
            <span>·</span>
            <span>Modern ${t.blind_modern}/10</span>
            <span>·</span>
            <span>${esc(t.display_font_primary)}</span>
            <span>·</span>
            <span>${t.is_dark ? 'Dark' : 'Light'}</span>
          </div>
          <p class="se-shot-verdict">${esc(t.blind_verdict)}</p>
        </div>
      </article>`
    })
    .join('')

  const triggerRows = s.trigger_audit
    .map(
      (r) => `<tr>
        <td><code>${esc(r.source)}</code></td>
        <td><code>${esc(r.trigger)}</code></td>
        <td>${esc(r.mechanism)}</td>
        <td>${esc(r.fix)}</td>
      </tr>`,
    )
    .join('')

  const skillItems = s.registry
    .map((sk) => {
      const searchBlob = `${sk.skill} ${sk.category} ${sk.rarity_tier} ${sk.target_workflow} ${sk.hypothesized_failure_prevented}`.toLowerCase()
      return `<details class="se-skill-item" data-se-skill-tier="${esc(sk.rarity_tier)}" data-se-skill-search="${esc(searchBlob)}">
        <summary>
          <span class="se-skill-name">${esc(sk.skill)}</span>
          ${tierBadge(sk.rarity_tier)}
          <span class="se-chip se-chip-fyi">${sk.usage_704_runs} calls · ${sk.atomic_count} rules</span>
          <span class="se-skill-summary-brief" style="color:var(--se-muted);font-size:0.875rem">${esc(sk.hypothesized_failure_prevented)}</span>
        </summary>
        <div class="se-skill-detail">
          <div>
            <h4>Target Overmind Workflow</h4>
            <p>${esc(sk.target_workflow)}</p>
            <h4 style="margin-top:10px">Falsifiable Hypothesis</h4>
            <p>${esc(sk.falsifiable_hypothesis)}</p>
            <h4 style="margin-top:10px">Compositions to Test</h4>
            <p><code>${esc(sk.compositions_to_test.join('  ·  '))}</code></p>
          </div>
          <div>
            <h4>Atomic Sub-Components (${sk.atomic_count})</h4>
            <ul>${sk.atomic_sub_components.map((c) => `<li><code>${esc(c.id)}</code> (${esc(c.kind)}): ${esc(c.rule)}</li>`).join('')}</ul>
            <h4 style="margin-top:10px">Measurable Eval & Decision Rule</h4>
            <p><strong>${esc(sk.measurable_eval_task.name)}:</strong> ${esc(sk.measurable_eval_task.decision_rule)}</p>
          </div>
        </div>
      </details>`
    })
    .join('')

  return renderPage({
    title: e.title,
    description: e.takeaway,
    canonicalPath: url,
    register: 'instrument',
    stylesheet: ['/assets/spellbook-eval-report.css'],
    script: ['/assets/js/spellbook-eval.mjs'],
    bodyHtml: `
    <article class="workbench se-report">
      <div class="se-stage-bar" role="region" aria-label="Stage item kind">
        <span class="se-chip se-chip-decision">DECISION NEEDED · 2 proposals</span>
        <span class="se-chip se-chip-fyi">FYI · Harness + 18-skill registry shipped</span>
        <span class="se-stage-meta">${esc(e.date)} · N=${e.sample_size} builds · Decision-2 $${d2.total_cost_usd.toFixed(4)}</span>
      </div>

      <div class="se-top-head">
        <h1>${esc(e.title)}</h1>
        <p class="se-lead">${esc(e.takeaway)}</p>
      </div>

      <section class="evidence se-evidence" aria-label="Primary arm comparison">
        ${measures.map(([key], i) => graphic(e, key, i)).join('')}
        <div class="switch" role="group" aria-label="Compare measures">
          ${measures.map(([key, m], i) => `<button aria-controls="${e.slug}-${key}" aria-pressed="${!i}">${esc(m.short)}</button>`).join('')}
        </div>
      </section>

      ${facts(e)}

      <div class="se-kpi-grid se-kpi-four">
        ${kpis
          .map(
            (k) => `<div class="se-kpi">
              <span class="se-kpi-label">${esc(k.label)}</span>
              <span class="se-kpi-val ${k.tone}">${esc(k.val)}</span>
              <span class="se-kpi-sub">${esc(k.sub)}</span>
            </div>`,
          )
          .join('')}
      </div>

      <section class="se-split" aria-label="Decisions versus shipped FYI">
        <div class="se-panel is-decision">
          <div><span class="se-chip se-chip-decision">DECISION FOR PHAEDRUS</span></div>
          <h2>Two concrete changes ready to approve</h2>
          <ul>
            ${s.decisions.map((d) => `<li><strong>${esc(d.title)}:</strong> ${esc(d.detail)} <em>Trade-off:</em> ${esc(d.tradeoff)}</li>`).join('')}
          </ul>
        </div>
        <div class="se-panel">
          <div><span class="se-chip se-chip-fyi">FYI · ALREADY BUILT IN RESEARCH</span></div>
          <h2>Reusable harness, registry, and live baseline</h2>
          <ul>
            ${s.fyi_shipped.map((item) => `<li>${esc(item)}</li>`).join('')}
          </ul>
        </div>
      </section>

      <section class="se-section" aria-labelledby="arm-results">
        <div class="se-section-head">
          <h2 id="arm-results">Controlled 5-Arm Experiment Results</h2>
          <p class="se-section-note">Every arm ran fresh isolated builds across three real studio tasks (Overmind Ops Console, Model Effort Decision Brief, Cantrip Live Voice Console), rendered in Chrome at 1440px and 390px, and scored by three independent layers: calibrated Chrome style/DOM detector (${s.selftest.faults_total - s.selftest.faults_missed}/${s.selftest.faults_total} faults caught, ${s.selftest.false_alarms}/${s.selftest.clean_total} false alarms), bounded <code>google/gemini-decision-2</code> vision probabilities (${d2.calibration_correct}/${d2.calibration_total} calibration, $${d2.total_cost_usd.toFixed(4)}), and cross-family blind visual critic (<code>claude-sonnet-5-5-low</code>).</p>
        </div>
        <div class="se-table-wrap">
          <table class="se-table">
            <thead>
              <tr>
                <th>Intervention Arm</th>
                <th>Broadsheet Score</th>
                <th>Decision-2 Vision</th>
                <th>Visual Diversity</th>
                <th>Distinct Identity</th>
                <th>Blind Modern · Families</th>
                <th>Overflow</th>
              </tr>
            </thead>
            <tbody>${armRows}</tbody>
          </table>
        </div>
      </section>

      <section class="se-section" aria-labelledby="synergy-heading">
        <div class="se-section-head">
          <h2 id="synergy-heading">Compositional Interaction: Detox (B) vs Marmalade (C) vs Composed (B+C)</h2>
          <p class="se-section-note">The harness tests compositional synergy (B+C vs B and C). Note an important calibration finding: our pre-registered naive composite ranked Ban-Only (83.7) ahead of Marmalade (80.2) because it did not penalize Generic SaaS (2/3 builds on Ban-Only vs 0/3 on Marmalade). Updating the Wave 2 hillclimbing objective to include Decision-2 distinct identity and Generic SaaS penalty fixes that blind spot.</p>
        </div>
        <div class="se-synergy-grid">${synCards}</div>
      </section>

      <section class="se-section" aria-labelledby="gallery-heading">
        <div class="se-section-head">
          <h2 id="gallery-heading">Rendered Chrome Proof Gallery (1440px Captures)</h2>
          <p class="se-section-note">Filter by task to compare how each arm styled the exact same real studio brief side by side.</p>
        </div>
        <div class="se-toolbar" role="group" aria-label="Filter captures by task">
          <button class="se-tab" data-se-task-btn="all" aria-pressed="true">All 15 builds</button>
          ${s.tasks.map((t) => `<button class="se-tab" data-se-task-btn="${esc(t.id)}" aria-pressed="false">${esc(t.label)}</button>`).join('')}
        </div>
        <div class="se-shot-grid">${shotCards}</div>
      </section>

      <section class="se-section" aria-labelledby="audit-heading">
        <div class="se-section-head">
          <h2 id="audit-heading">Root-Cause Trigger Audit (${s.trigger_total_lines} Lines Found Across Stack)</h2>
          <p class="se-section-note">Newspaper broadsheet collapse is not random model drift—it is actively reinforced by five exact configuration and prompt triggers across Spellbook, the owner-taste skill, and Manaburn defaults.</p>
        </div>
        <div class="se-table-wrap">
          <table class="se-table">
            <thead>
              <tr>
                <th>Source File</th>
                <th>Exact Trigger</th>
                <th>How It Causes Collapse</th>
                <th>Targeted Fix</th>
              </tr>
            </thead>
            <tbody>${triggerRows}</tbody>
          </table>
        </div>
      </section>

      <section class="se-section" aria-labelledby="registry-heading">
        <div class="se-section-head">
          <h2 id="registry-heading">Falsifiable Skill Hypothesis Registry (All 18 Spellbook Skills)</h2>
          <p class="se-section-note">Frequency in 704 past runs cannot decide value: 12 of 18 skills are rare-but-critical safeguards or high-leverage specialists, and 2 are explicit human interaction modes. Open any row to inspect its atomic rules and eval contract.</p>
        </div>
        <div class="se-toolbar" role="group" aria-label="Filter skills by tier">
          <button class="se-tab" data-se-tier-btn="all" aria-pressed="true">All 18 skills</button>
          <button class="se-tab" data-se-tier-btn="rare-but-critical" aria-pressed="false">Rare but critical (12)</button>
          <button class="se-tab" data-se-tier-btn="core-high-frequency" aria-pressed="false">Core high-use (4)</button>
          <button class="se-tab" data-se-tier-btn="explicit-mode" aria-pressed="false">Explicit mode (2)</button>
          <label class="sr-only" for="se-skill-search">Search skills</label>
          <input id="se-skill-search" class="se-search" type="search" placeholder="Filter by skill, failure, workflow...">
          <span id="se-skill-count" class="se-stage-meta">18 of 18 skills shown</span>
        </div>
        <div class="se-skill-list">${skillItems}</div>
      </section>

      <section class="se-section" aria-label="Method, controls, and raw data">
        <details class="se-fold">
          <summary>Controls, method, and limitations</summary>
          <div class="se-fold-body">
            <h3>Controls</h3>
            <ul>${e.controls.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
            <h3>Method</h3>
            <ul>${e.method.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>
            <h3>Limitations</h3>
            <ul>${s.limitations.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
          </div>
        </details>
        <details class="se-fold">
          <summary>Machine-readable artifacts and ledger JSON</summary>
          <div class="se-fold-body">
            <div class="actions">
              <a download href="${url}.json">Download ledger JSON</a>
              <button data-copy aria-live="polite">Copy JSON</button>
              <a href="/api/experiments/${e.slug}">API record</a>
              <a href="${files}/skill-hypothesis-registry.json">18-skill registry JSON</a>
              <a href="${files}/trigger-audit.json">Trigger audit JSON</a>
              <a href="${files}/results.json">Full trial results JSON</a>
              <a href="${files}/decision2-vision.json">Decision-2 vision JSON</a>
            </div>
            <pre id="raw-ledger-json" tabindex="0">${esc(JSON.stringify(e, null, 2))}</pre>
          </div>
        </details>
      </section>

      <a class="return" href="/">All experiments</a>
    </article>`,
  })
}
