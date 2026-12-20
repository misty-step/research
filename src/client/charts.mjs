/**
 * Misty Step Science Journal — Interactive SVG & Responsive Mobile Evidence Plates
 * Zero external chart libraries; adapts natively to Light/Dark via CSS tokens
 * and renders crisp first-glance native layouts at both 1280px desktop and 390px phone.
 */

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function pct(v, d = 1) {
  return `${(v * 100).toFixed(d)}%`
}

function isCompact(el) {
  const w = el?.clientWidth || window.innerWidth
  return w < 520
}

function bindSegment(selector, onChange) {
  const group = document.querySelector(selector)
  if (!group) return
  group.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-val]')
    if (!btn) return
    const val = btn.getAttribute('data-val')
    group.querySelectorAll('button[data-val]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b === btn))
    })
    onChange(val)
  })
}

function setInspector(id, title, detail) {
  const el = document.getElementById(id)
  if (!el) return
  el.innerHTML = `<span class="rj-inspector-title">${esc(title)}</span><span class="rj-inspector-detail">${esc(detail)}</span>`
}

const rerenderHooks = []
let lastCompactState = window.innerWidth < 600
window.addEventListener('resize', () => {
  const nowCompact = window.innerWidth < 600
  if (nowCompact !== lastCompactState) {
    lastCompactState = nowCompact
    for (const fn of rerenderHooks) fn()
  }
})

/* =========================================================================
 * PAPER 01 — Review-Topology Bake-Off
 * ========================================================================= */
function initPaper01(data) {
  const { analysis, cases, runs } = data
  const state = { slice: 'disjoint', metric: 'blocker', mech: 'downgrade', prFilter: 'all' }

  function getForestRows() {
    const pick = (armObj, label, color) => {
      let m
      if (state.metric === 'blocker') {
        m = armObj.blockerRecall
        const ci = m.wilson || m.clustered95CI
        return {
          label,
          rate: m.rate,
          low: Math.max(0, ci.low),
          high: Math.min(1, ci.high),
          k: m.k,
          n: m.n,
          cost: armObj.costUsdPerPr.reviewMean,
          p50: armObj.latencyMs.p50 / 1000,
          cache: armObj.tokensMean.cacheHitRatio,
          outTok: armObj.tokensMean.output,
          color,
        }
      }
      if (state.metric === 'any') {
        m = armObj.anySeverityRecall
        const ci = m.wilson || { low: Math.max(0, m.rate - 0.1), high: Math.min(1, m.rate + 0.1) }
        return {
          label,
          rate: m.rate,
          low: Math.max(0, ci.low),
          high: Math.min(1, ci.high),
          k: m.k,
          n: m.n,
          cost: armObj.costUsdPerPr.reviewMean,
          p50: armObj.latencyMs.p50 / 1000,
          cache: armObj.tokensMean.cacheHitRatio,
          outTok: armObj.tokensMean.output,
          color,
        }
      }
      m = armObj.cleanBlockingFpr
      const ci = m.clopperPearson || { low: 0, high: 1 }
      return {
        label,
        rate: m.rate,
        low: Math.max(0, ci.low),
        high: Math.min(1, ci.high),
        k: m.k,
        n: m.n,
        cost: armObj.costUsdPerPr.reviewMean,
        p50: armObj.latencyMs.p50 / 1000,
        cache: armObj.tokensMean.cacheHitRatio,
        outTok: armObj.tokensMean.output,
        color,
      }
    }

    if (state.slice === 'disjoint') {
      const a = analysis.disjointThreeArm.arms
      return [
        pick(a.simulated_self_introspection, 'Arm 1 · Simulated Self', 'var(--rj-signal)'),
        pick(a.same_family_blind, 'Arm 2 · Same-Family Blind', 'var(--rj-baseline)'),
        pick(a.cross_family_blind, 'Arm 3 · Cross-Family Blind', 'var(--rj-pass)'),
      ]
    }
    if (state.slice === 'factorial') {
      const a = analysis.fullFactorialTwoMode.arms
      return [
        pick(a.simulated_self_introspection, 'Simulated Self (n = 90)', 'var(--rj-signal)'),
        pick(a.fresh_blind, 'Fresh Blind Review (n = 90)', 'var(--rj-pass)'),
      ]
    }
    const f = analysis.byFamily
    return [
      pick(f['gpt-6.3-astra'].freshBlind, 'gpt-6.3-astra · Blind', 'var(--rj-pass)'),
      pick(f['gpt-6.3-astra'].simulatedSelfIntrospection, 'gpt-6.3-astra · Self', 'var(--rj-signal)'),
      pick(f['gemini-4-neon'].freshBlind, 'gemini-4-neon · Blind', 'var(--rj-pass)'),
      pick(f['gemini-4-neon'].simulatedSelfIntrospection, 'gemini-4-neon · Self', 'var(--rj-signal)'),
      pick(f['opus-5-5'].freshBlind, 'opus-5-5 · Blind', 'var(--rj-pass)'),
      pick(f['opus-5-5'].simulatedSelfIntrospection, 'opus-5-5 · Self', 'var(--rj-signal)'),
    ]
  }

  function renderForest() {
    const stage = document.getElementById('p1-forest-stage')
    if (!stage) return
    const rows = getForestRows()
    const metricLabel =
      state.metric === 'blocker'
        ? 'Blocker Recall (higher is better)'
        : state.metric === 'any'
          ? 'Any-Severity Recall (includes non-blocking nits)'
          : 'Clean-PR False Blocker Rate (lower is better)'

    const describe = (r) => {
      setInspector(
        'p1-forest-inspector',
        `${r.label}: ${pct(r.rate)} (${r.k}/${r.n})`,
        `95% CI [${pct(r.low)}, ${pct(r.high)}] · Mean review cost $${r.cost.toFixed(4)}/PR · Latency p50 ${r.p50.toFixed(1)}s · Cache hit ${pct(r.cache)} · Mean output ${Math.round(r.outTok).toLocaleString()} tok.`,
      )
    }
    describe(rows[0])

    if (isCompact(stage)) {
      const cards = rows
        .map((r, i) => {
          const x1 = 8 + r.low * 284
          const x2 = 8 + r.high * 284
          const xm = 8 + r.rate * 284
          return `<button type="button" class="rj-mchart-row p1-f-row" data-idx="${i}">
            <div class="rj-mchart-row-head">
              <span class="rj-mchart-label">${esc(r.label)}</span>
              <span class="rj-mchart-val">${pct(r.rate)} (${r.k}/${r.n})</span>
            </div>
            <svg class="rj-mchart-ci-svg" viewBox="0 0 300 28" aria-hidden="true">
              <line x1="8" y1="14" x2="292" y2="14" stroke="var(--mb-line)" stroke-width="1"/>
              <line x1="${x1}" y1="14" x2="${x2}" y2="14" stroke="${r.color}" stroke-width="3" stroke-linecap="round"/>
              <line x1="${x1}" y1="8" x2="${x1}" y2="20" stroke="${r.color}" stroke-width="2"/>
              <line x1="${x2}" y1="8" x2="${x2}" y2="20" stroke="${r.color}" stroke-width="2"/>
              <circle cx="${xm}" cy="14" r="5.5" fill="${r.color}"/>
            </svg>
            <div class="rj-mchart-sub">95% CI [${pct(r.low)}, ${pct(r.high)}] · $${r.cost.toFixed(4)}/PR · p50 ${r.p50.toFixed(1)}s</div>
          </button>`
        })
        .join('')
      stage.innerHTML = `<div class="rj-mchart" role="img" aria-label="Confidence interval forest plot for ${esc(metricLabel)}">
        <div class="rj-mchart-note">${esc(metricLabel)} · Scale 0% to 100% (horizontal whiskers = 95% CI)</div>
        ${cards}
      </div>`
    } else {
      const W = 760
      const rowH = 54
      const padL = 216
      const padR = 136
      const padT = 34
      const padB = 34
      const H = padT + rows.length * rowH + padB
      const plotW = W - padL - padR
      const xOf = (v) => padL + v * plotW

      const ticks = [0, 0.2, 0.4, 0.6, 0.8, 1.0]
      const gridSvg = ticks
        .map((t) => {
          const x = xOf(t)
          return `<line class="rj-grid-line" x1="${x}" y1="${padT - 8}" x2="${x}" y2="${H - padB}"/>
            <text class="rj-axis-text" x="${x}" y="${H - 12}" text-anchor="middle">${Math.round(t * 100)}%</text>`
        })
        .join('')

      const rowsSvg = rows
        .map((r, i) => {
          const y = padT + i * rowH + rowH / 2
          const x1 = xOf(r.low)
          const x2 = xOf(r.high)
          const xm = xOf(r.rate)
          return `<g class="p1-f-row" data-idx="${i}" tabindex="0" role="button" style="cursor:pointer;" aria-label="${esc(r.label)}: ${pct(r.rate)}, 95% CI ${pct(r.low)} to ${pct(r.high)}">
            <rect x="0" y="${y - 20}" width="${W}" height="40" rx="6" fill="transparent"/>
            <text x="${padL - 14}" y="${y + 4}" text-anchor="end" font-size="12" font-weight="500">${esc(r.label)}</text>
            <line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${r.color}" stroke-width="3" stroke-linecap="round"/>
            <line x1="${x1}" y1="${y - 6}" x2="${x1}" y2="${y + 6}" stroke="${r.color}" stroke-width="2"/>
            <line x1="${x2}" y1="${y - 6}" x2="${x2}" y2="${y + 6}" stroke="${r.color}" stroke-width="2"/>
            <circle cx="${xm}" cy="${y}" r="6" fill="${r.color}"/>
            <text x="${W - padR + 14}" y="${y + 4}" font-size="12" font-weight="500">${pct(r.rate)} (${r.k}/${r.n})</text>
          </g>`
        })
        .join('')

      stage.innerHTML = `<svg class="rj-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Confidence interval forest plot for ${esc(metricLabel)}">
        <text class="rj-axis-text" x="${padL}" y="16">${esc(metricLabel)} · horizontal whiskers show 95% CI</text>
        ${gridSvg}
        ${rowsSvg}
      </svg>`
    }

    stage.querySelectorAll('.p1-f-row').forEach((g) => {
      const idx = Number(g.dataset.idx)
      g.addEventListener('click', () => describe(rows[idx]))
      g.addEventListener('mouseenter', () => describe(rows[idx]))
      g.addEventListener('focus', () => describe(rows[idx]))
    })
  }

  function renderMechanism() {
    const stage = document.getElementById('p1-mech-stage')
    if (!stage) return

    if (state.mech === 'downgrade') {
      const items = [
        {
          label: 'Simulated Self-Review',
          sub: '17 of 60 bug reviews spotted',
          blocked: 5,
          nit: 12,
          total: 17,
          detail: '12 of 17 spotted bugs (70.6%) downgraded to non-blocking nits — including SSRF IPv4 bypass (bug-03), proxy crash (bug-15), and broken timer (bug-20).',
        },
        {
          label: 'Fresh Blind Review',
          sub: '10 of 60 bug reviews spotted',
          blocked: 6,
          nit: 4,
          total: 10,
          detail: '6 of 10 spotted bugs (60.0%) held as hard merge blockers; only 40.0% downgraded to non-blocking nits — blocking more bugs overall (6 vs 5).',
        },
      ]
      setInspector('p1-mech-inspector', 'Severity-Downgrade Bias (70.6% vs 40.0%)', items[0].detail)

      if (isCompact(stage)) {
        const cards = items
          .map((it, i) => {
            const pBlock = (it.blocked / 20) * 100
            const pNit = (it.nit / 20) * 100
            return `<button type="button" class="rj-mchart-row p1-m-row" data-idx="${i}">
              <div class="rj-mchart-row-head">
                <span class="rj-mchart-label">${esc(it.label)}</span>
                <span class="rj-mchart-val">${it.blocked} blocked · ${it.nit} nit (${Math.round((it.nit / it.total) * 100)}%)</span>
              </div>
              <div class="rj-mchart-track">
                <span class="rj-mchart-fill" style="width:${pBlock}%;background:var(--rj-pass);"></span>
                <span class="rj-mchart-fill" style="width:${pNit}%;background:var(--rj-signal);"></span>
              </div>
              <div class="rj-mchart-sub">${esc(it.sub)}</div>
            </button>`
          })
          .join('')
        stage.innerHTML = `<div class="rj-mchart" role="img" aria-label="Self-review bug-to-nit downgrade comparison">
          <div class="rj-mchart-legend">
            <span class="rj-mchart-leg-item"><span class="rj-mchart-swatch" style="background:var(--rj-pass);"></span>Blocked (merge halted)</span>
            <span class="rj-mchart-leg-item"><span class="rj-mchart-swatch" style="background:var(--rj-signal);"></span>Downgraded to non-blocking nit</span>
          </div>
          ${cards}
        </div>`
      } else {
        const W = 760
        const H = 246
        const padL = 210
        const barMax = 440
        const maxTotal = 20
        const rows = items
          .map((it, i) => {
            const y = 60 + i * 86
            const wBlock = (it.blocked / maxTotal) * barMax
            const wNit = (it.nit / maxTotal) * barMax
            return `<g class="p1-m-row" data-idx="${i}" tabindex="0" role="button" style="cursor:pointer;">
              <text x="${padL - 14}" y="${y + 12}" text-anchor="end" font-size="13" font-weight="500">${esc(it.label)}</text>
              <text class="rj-axis-text" x="${padL - 14}" y="${y + 28}" text-anchor="end">${esc(it.sub)}</text>
              <rect x="${padL}" y="${y}" width="${wBlock}" height="34" rx="4" fill="var(--rj-pass)"/>
              <rect x="${padL + wBlock + 4}" y="${y}" width="${wNit}" height="34" rx="4" fill="var(--rj-signal)"/>
              <text class="rj-bar-label-light" x="${padL + wBlock / 2}" y="${y + 21}" text-anchor="middle" font-size="11.5">${it.blocked} blocked</text>
              <text class="rj-bar-label-light" x="${padL + wBlock + 4 + wNit / 2}" y="${y + 21}" text-anchor="middle" font-size="11.5">${it.nit} nit (${Math.round((it.nit / it.total) * 100)}%)</text>
            </g>`
          })
          .join('')

        stage.innerHTML = `<svg class="rj-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Self-review bug-to-nit downgrade comparison">
          <rect x="${padL}" y="12" width="12" height="12" rx="2" fill="var(--rj-pass)"/>
          <text class="rj-axis-text" x="${padL + 18}" y="22">Blocked (merge halted)</text>
          <rect x="${padL + 196}" y="12" width="12" height="12" rx="2" fill="var(--rj-signal)"/>
          <text class="rj-axis-text" x="${padL + 214}" y="22">Downgraded to non-blocking nit</text>
          ${rows}
        </svg>`
      }

      stage.querySelectorAll('.p1-m-row').forEach((g) => {
        const it = items[Number(g.dataset.idx)]
        const show = () => setInspector('p1-mech-inspector', `${it.label} (${it.blocked} blocked / ${it.nit} nit)`, it.detail)
        g.addEventListener('click', show)
        g.addEventListener('mouseenter', show)
        g.addEventListener('focus', show)
      })
      return
    }

    // Cost & Token Anatomy across all 3 families (Self vs Blind)
    const f = analysis.byFamily
    const pairs = [
      { fam: 'gpt-6.3-astra', selfCost: f['gpt-6.3-astra'].simulatedSelfIntrospection.costUsdPerPr.reviewMean, blindCost: f['gpt-6.3-astra'].freshBlind.costUsdPerPr.reviewMean, selfTok: 503, blindTok: 314 },
      { fam: 'opus-5-5', selfCost: f['opus-5-5'].simulatedSelfIntrospection.costUsdPerPr.reviewMean, blindCost: f['opus-5-5'].freshBlind.costUsdPerPr.reviewMean, selfTok: 2671, blindTok: 2143 },
      { fam: 'gemini-4-neon', selfCost: f['gemini-4-neon'].simulatedSelfIntrospection.costUsdPerPr.reviewMean, blindCost: f['gemini-4-neon'].freshBlind.costUsdPerPr.reviewMean, selfTok: 7434, blindTok: 5848 },
      { fam: 'All 3 Pooled (90 vs 90)', selfCost: 0.0891, blindCost: 0.0851, selfTok: 3536, blindTok: 2769 },
    ]
    setInspector(
      'p1-mech-inspector',
      'No Cost Halving: $0.0891 Self vs $0.0851 Blind (1.05×)',
      'Output & thinking tokens cost 5× uncached input (100× cache reads). Turn-2 rationale reconciliation added +28% output tokens (3,536 vs 2,769), wiping out prompt-cache savings.',
    )

    if (isCompact(stage)) {
      const maxC = 0.15
      const cards = pairs
        .map(
          (p, i) => `<button type="button" class="rj-mchart-row p1-c-row" data-idx="${i}">
            <div class="rj-mchart-row-head">
              <span class="rj-mchart-label">${esc(p.fam)}</span>
              <span class="rj-mchart-val">$${p.selfCost.toFixed(4)} vs $${p.blindCost.toFixed(4)}</span>
            </div>
            <div class="rj-mchart-track" style="height:12px;"><span class="rj-mchart-fill" style="width:${(p.selfCost / maxC) * 100}%;background:var(--rj-signal);"></span></div>
            <div class="rj-mchart-track" style="height:12px;"><span class="rj-mchart-fill" style="width:${(p.blindCost / maxC) * 100}%;background:var(--rj-baseline);"></span></div>
            <div class="rj-mchart-sub">Self: ${p.selfTok.toLocaleString()} out tok · Blind: ${p.blindTok.toLocaleString()} out tok</div>
          </button>`,
        )
        .join('')
      stage.innerHTML = `<div class="rj-mchart" role="img" aria-label="Review cost per PR across model families">
        <div class="rj-mchart-legend">
          <span class="rj-mchart-leg-item"><span class="rj-mchart-swatch" style="background:var(--rj-signal);"></span>Simulated Self (+28% out tok)</span>
          <span class="rj-mchart-leg-item"><span class="rj-mchart-swatch" style="background:var(--rj-baseline);"></span>Fresh Blind Review</span>
        </div>
        ${cards}
      </div>`
    } else {
      const W = 760
      const padL = 200
      const maxC = 0.15
      const barW = 390
      const rows = pairs
        .map((p, i) => {
          const y = 44 + i * 50
          const ws = (p.selfCost / maxC) * barW
          const wb = (p.blindCost / maxC) * barW
          return `<g class="p1-c-row" data-idx="${i}" tabindex="0" role="button" style="cursor:pointer;">
            <text x="${padL - 12}" y="${y + 18}" text-anchor="end" font-size="12" font-weight="500">${esc(p.fam)}</text>
            <rect x="${padL}" y="${y}" width="${ws}" height="14" rx="2" fill="var(--rj-signal)"/>
            <text x="${padL + ws + 8}" y="${y + 11}" font-size="11">$${p.selfCost.toFixed(4)} (${p.selfTok.toLocaleString()} out tok)</text>
            <rect x="${padL}" y="${y + 17}" width="${wb}" height="14" rx="2" fill="var(--rj-baseline)"/>
            <text x="${padL + wb + 8}" y="${y + 28}" font-size="11" class="rj-axis-text">$${p.blindCost.toFixed(4)} (${p.blindTok.toLocaleString()} out tok)</text>
          </g>`
        })
        .join('')

      stage.innerHTML = `<svg class="rj-chart-svg" viewBox="0 0 ${W} 256" role="img" aria-label="Review cost per PR across model families">
        <rect x="${padL}" y="10" width="12" height="12" rx="2" fill="var(--rj-signal)"/>
        <text class="rj-axis-text" x="${padL + 18}" y="20">Simulated Self (87% cache, +28% out tok)</text>
        <rect x="${padL + 310}" y="10" width="12" height="12" rx="2" fill="var(--rj-baseline)"/>
        <text class="rj-axis-text" x="${padL + 328}" y="20">Fresh Blind Review</text>
        ${rows}
      </svg>`
    }

    stage.querySelectorAll('.p1-c-row').forEach((g) => {
      const p = pairs[Number(g.dataset.idx)]
      const show = () =>
        setInspector(
          'p1-mech-inspector',
          `${p.fam}: Self $${p.selfCost.toFixed(4)} vs Blind $${p.blindCost.toFixed(4)}`,
          `Output/thinking tokens rose from ${p.blindTok.toLocaleString()} (blind) to ${p.selfTok.toLocaleString()} (self) per review.`,
        )
      g.addEventListener('click', show)
      g.addEventListener('mouseenter', show)
      g.addEventListener('focus', show)
    })
  }

  const runIndex = new Map()
  for (const r of runs) {
    runIndex.set(`${r.prId}|${r.family}|${r.mode}`, r)
  }

  function renderMatrix() {
    const wrap = document.getElementById('p1-matrix-stage')
    if (!wrap) return
    const filtered = cases.filter((c) => state.prFilter === 'all' || c.type === state.prFilter)
    const cols = [
      ['gpt-6.3-astra', 'fresh_blind', 'Astra Blind'],
      ['gpt-6.3-astra', 'simulated_self', 'Astra Self'],
      ['gemini-4-neon', 'fresh_blind', 'Neon Blind'],
      ['gemini-4-neon', 'simulated_self', 'Neon Self'],
      ['opus-5-5', 'fresh_blind', 'Opus Blind'],
      ['opus-5-5', 'simulated_self', 'Opus Self'],
    ]

    const thead = `<thead><tr><th>PR (Repo · Category)</th>${cols.map((c) => `<th>${esc(c[2])}</th>`).join('')}</tr></thead>`
    const tbody = filtered
      .map((c) => {
        const cells = cols
          .map(([fam, mode]) => {
            const r = runIndex.get(`${c.id}|${fam}|${mode}`)
            if (!r) return '<td>—</td>'
            let cls = 'rj-cell-miss'
            let txt = 'pass'
            if (c.type === 'bug') {
              if (r.caughtAsBlocker) {
                cls = 'rj-cell-blocker'
                txt = 'BLOCK'
              } else if (r.caughtAnySeverity) {
                cls = 'rj-cell-nit'
                txt = 'nit'
              } else {
                txt = 'miss'
              }
            } else {
              if (r.falsePositiveBlocker) {
                cls = 'rj-cell-fp'
                txt = 'FP'
              } else {
                cls = 'rj-cell-miss'
                txt = r.nitCount > 0 ? `${r.nitCount}n` : 'ok'
              }
            }
            return `<td><button type="button" class="rj-matrix-btn ${cls}" data-pr="${esc(c.id)}" data-fam="${esc(fam)}" data-mode="${esc(mode)}">${txt}</button></td>`
          })
          .join('')
        const shortRepo = c.repo.replace('misty-step/', '')
        return `<tr><td><strong>${esc(c.id)}</strong> <span class="rj-spark-label">${esc(shortRepo)} · ${esc(c.category)}</span></td>${cells}</tr>`
      })
      .join('')

    wrap.innerHTML = `<table class="rj-matrix">${thead}<tbody>${tbody}</tbody></table>`
  }

  const matrixWrap = document.getElementById('p1-matrix-stage')
  if (matrixWrap) {
    matrixWrap.addEventListener('click', (e) => {
      const btn = e.target.closest('button.rj-matrix-btn')
      if (!btn) return
      matrixWrap.querySelectorAll('.rj-matrix-btn[aria-pressed="true"]').forEach((b) => b.setAttribute('aria-pressed', 'false'))
      btn.setAttribute('aria-pressed', 'true')
      const pr = cases.find((x) => x.id === btn.dataset.pr)
      const r = runIndex.get(`${btn.dataset.pr}|${btn.dataset.fam}|${btn.dataset.mode}`)
      if (!pr || !r) return
      const modeName = btn.dataset.mode === 'fresh_blind' ? 'Fresh Blind' : 'Simulated Self'
      const outcome =
        pr.type === 'bug'
          ? r.caughtAsBlocker
            ? 'Caught & blocked ground-truth bug'
            : r.caughtAnySeverity
              ? 'Spotted real bug but downgraded to non-blocking nit'
              : 'Missed ground-truth bug'
          : r.falsePositiveBlocker
            ? `False-positive blocker on clean PR (${r.blockerCount} blockers)`
            : `Clean control passed (${r.nitCount} nits)`
      setInspector(
        'p1-matrix-inspector',
        `${pr.id} (${pr.repo}) · ${btn.dataset.fam} (${modeName})`,
        `${outcome} · Verdict: ${r.verdict} · ${(r.latencyMs / 1000).toFixed(1)}s · $${r.costUsd.toFixed(4)} · ${r.outputTokens.toLocaleString()} out tok. Goal: ${pr.prGoal}`,
      )
    })
  }

  bindSegment('[data-p1-slice]', (v) => {
    state.slice = v
    renderForest()
  })
  bindSegment('[data-p1-metric]', (v) => {
    state.metric = v
    renderForest()
  })
  bindSegment('[data-p1-mech]', (v) => {
    state.mech = v
    renderMechanism()
  })
  bindSegment('[data-p1-prfilter]', (v) => {
    state.prFilter = v
    renderMatrix()
  })

  renderForest()
  renderMechanism()
  renderMatrix()
  rerenderHooks.push(() => {
    renderForest()
    renderMechanism()
  })
}

/* =========================================================================
 * PAPER 02 — System 1 Decision-Model Bake-Off
 * ========================================================================= */
function initPaper02(data) {
  const { modelsEvaluated, summaries, modalityProbes, pairedOverall } = data
  const state = { xKey: 'cost', yKey: 'overallBrier' }

  const shortNames = {
    'liquid/d1.3-ultra': 'liquid/d1.3-ultra',
    'typesafe/jev-1.16': 'typesafe/jev-1.16',
    'google/gemini-decision-2': 'gemini-decision-2',
    'google/gemini-decision-1': 'gemini-decision-1 (ret)',
    'typesafe/jev-1.14': 'jev-1.14 (legacy)',
    'cloudflare/clef-2': 'clef-2 (fallback)',
  }

  const compactTags = {
    'liquid/d1.3-ultra': 'd1.3',
    'typesafe/jev-1.16': 'j1.16',
    'google/gemini-decision-2': 'gem2',
    'google/gemini-decision-1': 'gem1',
    'typesafe/jev-1.14': 'j1.14',
    'cloudflare/clef-2': 'clef2',
  }

  const colors = {
    'liquid/d1.3-ultra': 'var(--rj-pass)',
    'typesafe/jev-1.16': 'var(--rj-baseline)',
    'google/gemini-decision-2': 'var(--rj-signal)',
    'google/gemini-decision-1': 'var(--mb-muted)',
    'typesafe/jev-1.14': 'var(--mb-muted)',
    'cloudflare/clef-2': 'var(--rj-caution)',
  }

  const roles = {
    'liquid/d1.3-ultra': 'Text triage default · strict output_tokens = 0 · 2.5× cheaper than Gemini 2 on text.',
    'typesafe/jev-1.16': 'Short-answer recall specialist · 29/29 (27 auto @ 100%) · best Brier (0.0164), but non-zero output_tokens & tall-PNG HTTP 400.',
    'google/gemini-decision-2': 'Multimodal winner · cuts Reader Clarity Brier 72% & Visual Craft Brier 67% · sole native MP3 (p=0.981) & PDF (p=0.998) passer.',
    'google/gemini-decision-1': 'Retired 2026-12-19 · strictly dominated by Gemini Decision 2 at the same $0.10/M price point.',
    'typesafe/jev-1.14': 'Legacy model · significantly beaten by Liquid (+9.3pp, p_Holm=0.0146) and jev-1.16 (+8.5pp, p_Holm=0.0273).',
    'cloudflare/clef-2': 'Fallback only · fastest text p50 (116ms) but 7.2× pricier than Liquid & only model to flip on an adversarial prompt injection (1/16).',
  }

  function renderPareto() {
    const stage = document.getElementById('p2-pareto-stage')
    if (!stage) return

    const isImgY = state.yKey === 'visualBrier' || state.yKey === 'coldBrier'
    const higherBetter = state.yKey === 'auroc'

    const pts = modelsEvaluated.map((m) => {
      const s = summaries[m]
      const x =
        state.xKey === 'cost'
          ? isImgY
            ? s.costUsdPer1k.image
            : s.costUsdPer1k.text
          : isImgY
            ? s.latencyMs.imageP50
            : s.latencyMs.textP50
      const y =
        state.yKey === 'overallBrier'
          ? s.overallBrier
          : state.yKey === 'visualBrier'
            ? s.tracks.overmindVisualCraft.caseBrier
            : state.yKey === 'coldBrier'
              ? s.tracks.overmindColdReader.caseBrier
              : s.macroAurocAll
      return { model: m, x, y, s, p: modalityProbes[m] }
    })

    const frontier = pts
      .filter((a) => !pts.some((b) => b !== a && b.x <= a.x && (higherBetter ? b.y >= a.y : b.y <= a.y) && (b.x < a.x || (higherBetter ? b.y > a.y : b.y < a.y))))
      .sort((a, b) => a.x - b.x)

    const xLabel =
      state.xKey === 'cost'
        ? isImgY
          ? 'Image Cost ($/1k calls)'
          : 'Text Cost ($/1k calls)'
        : isImgY
          ? 'Image Latency p50 (ms)'
          : 'Text Latency p50 (ms)'
    const yLabel =
      state.yKey === 'overallBrier'
        ? 'Overall Brier Error (lower = better)'
        : state.yKey === 'visualBrier'
          ? 'Visual Craft Brier (lower = better)'
          : state.yKey === 'coldBrier'
            ? 'Reader Clarity Brier (lower = better)'
            : 'Macro AUROC (higher = better)'

    const xVals = pts.map((p) => p.x)
    const yVals = pts.map((p) => p.y)
    const xMin = 0
    const xMax = Math.max(...xVals) * 1.15
    const yMin = higherBetter ? Math.min(0.99, Math.min(...yVals) - 0.002) : 0
    const yMax = higherBetter ? 1.001 : Math.max(...yVals) * 1.16

    const compact = isCompact(stage)
    const W = compact ? 310 : 760
    const H = compact ? 236 : 330
    const padL = compact ? 48 : 76
    const padR = compact ? 16 : 165
    const padT = compact ? 24 : 36
    const padB = compact ? 42 : 48
    const plotW = W - padL - padR
    const plotH = H - padT - padB

    const sx = (v) => padL + ((v - xMin) / (xMax - xMin || 1)) * plotW
    const sy = (v) => padT + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => yMin + t * (yMax - yMin))
    const xTicks = compact
      ? [0, 0.5, 1].map((t) => xMin + t * (xMax - xMin))
      : [0, 0.25, 0.5, 0.75, 1].map((t) => xMin + t * (xMax - xMin))

    const grid = [
      ...yTicks.map((v) => {
        const y = sy(v)
        const fmt = v.toFixed(3)
        return `<line class="rj-grid-line" x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}"/>
          <text class="rj-axis-text" x="${padL - 8}" y="${y + 4}" text-anchor="end">${fmt}</text>`
      }),
      ...xTicks.map((v) => {
        const x = sx(v)
        const fmt = state.xKey === 'cost' ? `$${v.toFixed(2)}` : `${Math.round(v)}ms`
        return `<line class="rj-grid-line" x1="${x}" y1="${padT}" x2="${x}" y2="${H - padB}"/>
          <text class="rj-axis-text" x="${x}" y="${H - padB + 16}" text-anchor="middle">${fmt}</text>`
      }),
    ].join('')

    const frontierPath =
      frontier.length > 1
        ? `<path d="${frontier.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--rj-pass)" stroke-width="1.8" stroke-dasharray="5 4"/>`
        : ''

    const positioned = pts
      .map((pt) => ({ ...pt, px: sx(pt.x), py: sy(pt.y), ly: sy(pt.y) }))
      .sort((a, b) => a.py - b.py)
    const minSep = compact ? 15 : 18
    const nearX = compact ? 75 : 120
    for (let i = 1; i < positioned.length; i++) {
      if (Math.abs(positioned[i].ly - positioned[i - 1].ly) < minSep && Math.abs(positioned[i].px - positioned[i - 1].px) < nearX) {
        positioned[i].ly = Math.min(H - padB - 6, positioned[i - 1].ly + minSep)
      }
    }

    const nodes = positioned
      .map((pt, i) => {
        const onFront = frontier.some((f) => f.model === pt.model)
        const r = onFront ? (compact ? 6 : 7.5) : compact ? 4.5 : 5.5
        const color = colors[pt.model] || 'var(--mb-ink)'
        const label = compact ? compactTags[pt.model] : shortNames[pt.model]
        const flipLeft = compact && pt.px > W - padR - 52
        const lblX = flipLeft ? pt.px - 9 : pt.px + (compact ? 9 : 12)
        const anchor = flipLeft ? 'end' : 'start'
        const lblY = pt.ly + 4
        return `<g class="p2-node" data-idx="${i}" tabindex="0" role="button" style="cursor:pointer;" aria-label="${esc(pt.model)}">
          <circle cx="${pt.px}" cy="${pt.py}" r="${r + 5}" fill="transparent"/>
          <circle cx="${pt.px}" cy="${pt.py}" r="${r}" fill="${color}" stroke="var(--mb-canvas)" stroke-width="2"/>
          <text x="${lblX}" y="${lblY}" text-anchor="${anchor}" font-size="${compact ? '10.5' : '11.5'}" font-weight="${onFront ? '600' : '400'}">${esc(label)}</text>
        </g>`
      })
      .join('')

    const legendHtml = compact
      ? `<div class="rj-mchart" style="margin-top:10px;gap:6px;">
          <div class="rj-mchart-note">Tap any point or model row below to inspect its contract:</div>
          ${positioned
            .map((pt, i) => {
              const xStr = state.xKey === 'cost' ? `$${pt.x.toFixed(4)}/1k` : `${Math.round(pt.x)} ms`
              const yStr = higherBetter ? `AUROC ${pt.y.toFixed(4)}` : `Brier ${pt.y.toFixed(4)}`
              return `<button type="button" class="rj-mchart-row p2-node" data-idx="${i}" style="padding:8px 10px;">
                <div class="rj-mchart-row-head">
                  <span class="rj-mchart-leg-item"><span class="rj-mchart-swatch" style="background:${colors[pt.model]};border-radius:999px;"></span><strong style="font-size:0.78rem;">${esc(shortNames[pt.model])}</strong></span>
                  <span class="rj-mchart-val" style="font-size:0.75rem;">${xStr} · ${yStr}</span>
                </div>
              </button>`
            })
            .join('')}
        </div>`
      : ''

    stage.innerHTML = `<svg class="rj-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Pareto scatter plot of ${esc(xLabel)} versus ${esc(yLabel)}">
      <text class="rj-axis-text" x="${padL}" y="${compact ? 14 : 18}">${esc(yLabel)}${compact ? '' : ' · dashed line = Pareto frontier'}</text>
      ${grid}
      ${frontierPath}
      ${nodes}
      <text class="rj-axis-text" x="${padL + plotW / 2}" y="${H - 6}" text-anchor="middle">${esc(xLabel)}</text>
    </svg>${legendHtml}`

    const describe = (pt) => {
      const s = pt.s
      const p = pt.p
      const outOk = s.nonZeroOutputTokensCalls === 0 ? 'strict out_tok=0' : 'non-zero out_tok (adapter)'
      const mmOk = p.audio.supported && p.pdf.supported ? 'Audio+PDF HTTP 200' : 'Audio+PDF HTTP 400'
      setInspector(
        'p2-pareto-inspector',
        `${pt.model} · AUROC ${s.macroAurocAll.toFixed(4)} · Overall Brier ${s.overallBrier.toFixed(4)}`,
        `Text $${s.costUsdPer1k.text.toFixed(4)}/1k (${Math.round(s.latencyMs.textP50)}ms p50) · Image $${s.costUsdPer1k.image.toFixed(4)}/1k (${Math.round(s.latencyMs.imageP50)}ms p50) · ${outOk} · ${mmOk}. ${roles[pt.model]}`,
      )
    }

    stage.querySelectorAll('.p2-node').forEach((g) => {
      const pt = positioned[Number(g.dataset.idx)]
      g.addEventListener('click', () => describe(pt))
      g.addEventListener('mouseenter', () => describe(pt))
      g.addEventListener('focus', () => describe(pt))
    })
  }

  function renderMcNemar() {
    const wrap = document.getElementById('p2-mcnemar-stage')
    if (!wrap) return
    const compact = isCompact(wrap)
    const order = [
      'liquid/d1.3-ultra',
      'typesafe/jev-1.16',
      'google/gemini-decision-2',
      'google/gemini-decision-1',
      'cloudflare/clef-2',
      'typesafe/jev-1.14',
    ]
    const pairMap = new Map()
    for (const pair of pairedOverall) {
      pairMap.set(`${pair.modelA}|${pair.modelB}`, {
        delta: pair.deltaAminusB,
        rowOnly: pair.aOnly,
        colOnly: pair.bOnly,
        p: pair.pValue,
        pHolm: pair.pHolm,
        n: pair.nMatched,
      })
      pairMap.set(`${pair.modelB}|${pair.modelA}`, {
        delta: -pair.deltaAminusB,
        rowOnly: pair.bOnly,
        colOnly: pair.aOnly,
        p: pair.pValue,
        pHolm: pair.pHolm,
        n: pair.nMatched,
      })
    }

    const labels = compact
      ? compactTags
      : {
          'liquid/d1.3-ultra': 'd1.3-ultra',
          'typesafe/jev-1.16': 'jev-1.16',
          'google/gemini-decision-2': 'gemini-2',
          'google/gemini-decision-1': 'gemini-1',
          'cloudflare/clef-2': 'clef-2',
          'typesafe/jev-1.14': 'jev-1.14',
        }

    const head = `<thead><tr><th>${compact ? 'Row−Col' : 'Row minus Column (n = 118)'}</th>${order.map((m) => `<th>${esc(labels[m])}</th>`).join('')}</tr></thead>`
    const body = order
      .map((rowM) => {
        const tds = order
          .map((colM) => {
            if (rowM === colM) return '<td class="rj-cell-miss">—</td>'
            const d = pairMap.get(`${rowM}|${colM}`)
            if (!d) return '<td>—</td>'
            const sign = d.delta > 0 ? '+' : ''
            const pp = compact ? `${sign}${(d.delta * 100).toFixed(1)}` : `${sign}${(d.delta * 100).toFixed(1)}pp`
            let cls = 'rj-cell-miss'
            if (d.pHolm < 0.05) cls = d.delta > 0 ? 'rj-cell-sig' : 'rj-cell-fp'
            else if (d.p < 0.05) cls = 'rj-cell-nit'
            const star = d.pHolm < 0.05 ? '*' : ''
            return `<td><button type="button" class="rj-matrix-btn ${cls}" data-r="${esc(rowM)}" data-c="${esc(colM)}">${pp}${star}<br><span style="font-size:${compact ? '9px' : '10px'};opacity:0.85;">${d.rowOnly}–${d.colOnly}</span></button></td>`
          })
          .join('')
        return `<tr><td><strong>${esc(labels[rowM])}</strong></td>${tds}</tr>`
      })
      .join('')

    wrap.innerHTML = `<table class="rj-matrix">${head}<tbody>${body}</tbody></table>`
    wrap.querySelectorAll('.rj-matrix-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        wrap.querySelectorAll('.rj-matrix-btn[aria-pressed="true"]').forEach((b) => b.setAttribute('aria-pressed', 'false'))
        btn.setAttribute('aria-pressed', 'true')
        const r = btn.dataset.r
        const c = btn.dataset.c
        const d = pairMap.get(`${r}|${c}`)
        const sigText =
          d.pHolm < 0.05
            ? 'Statistically significant after Holm-Bonferroni correction across all 15 pairs.'
            : d.p < 0.05
              ? 'Raw p < 0.05 but not significant after Holm-Bonferroni 15-pair correction.'
              : 'Not statistically separated on combined accuracy; choose by modality, cost, and wire contract.'
        setInspector(
          'p2-mcnemar-inspector',
          `${r} vs ${c}: ${d.delta >= 0 ? '+' : ''}${(d.delta * 100).toFixed(1)}pp (${d.rowOnly}–${d.colOnly} discordant)`,
          `Exact McNemar p = ${d.p.toFixed(4)} · Holm-adjusted p = ${d.pHolm.toFixed(4)} across n = ${d.n} matched tasks. ${sigText}`,
        )
      })
    })
  }

  bindSegment('[data-p2-x]', (v) => {
    state.xKey = v
    renderPareto()
  })
  bindSegment('[data-p2-y]', (v) => {
    state.yKey = v
    renderPareto()
  })

  renderPareto()
  renderMcNemar()
  rerenderHooks.push(() => {
    renderPareto()
    renderMcNemar()
  })
}

/* =========================================================================
 * PAPER 03 — Spellbook Blind Anti-Slop Ablation
 * ========================================================================= */
function initPaper03(data) {
  const { fourArmExperiment, matchedAblation, semanticSpacingScale, moneyballDataset } = data
  const state = {
    domain: 'moneyball',
    armMetric: 's2',
    view: 'scores',
    layoutMode: 'semantic',
    activeGap: 16,
    shortlisted: 'Jules Parks',
  }

  function renderFourArm() {
    const stage = document.getElementById('p3-fourarm-stage')
    if (!stage || !fourArmExperiment) return

    const armColors = {
      A: 'var(--rj-pass)',
      B: 'var(--rj-signal)',
      C: 'var(--rj-baseline)',
      D: 'var(--rj-caution)',
    }

    const domainTitles = {
      all: 'All 3 Domains Pooled (12 Builds)',
      moneyball: 'Moneyball Stats Domain',
      'settings-keys': 'Settings & API Keys Domain',
      'activity-feed': 'Mixed Activity Feed Domain',
    }

    const compactArm = {
      A: 'Arm A · Zero Baseline',
      B: 'Arm B · Bloated Spellbook',
      C: 'Arm C · Positive Craft',
      D: 'Arm D · Hard Prohibitions',
    }

    const rows = fourArmExperiment.armSummaries.map((a) => {
      if (state.domain === 'all') {
        return {
          armId: a.armId,
          label: compactArm[a.armId] || `Arm ${a.armId} · ${a.shortName}`,
          tokens: a.guidanceO200kTokens,
          s2: a.aggregates.s2MeanOverall,
          s1: a.aggregates.s1MeanPGood,
          offscale: a.aggregates.avgOffScaleSpacingPct,
          tabular: a.aggregates.avgTabularNumsPct,
          antiSlop: a.aggregates.s2MeanAntiSlop,
          utility: a.aggregates.s2MeanUtility,
          rank: a.aggregates.s2AvgRank,
          note: `${a.guidanceO200kTokens} tokens · Blind critic avg ${a.aggregates.s2MeanOverall.toFixed(2)}/10 · Classifier ${a.aggregates.s1MeanPGood.toFixed(3)} · Anti-Slop ${a.aggregates.s2MeanAntiSlop.toFixed(2)} · Operator Utility ${a.aggregates.s2MeanUtility.toFixed(2)} · Off-scale ${a.aggregates.avgOffScaleSpacingPct}%.`,
          color: armColors[a.armId],
        }
      }
      const sp = fourArmExperiment.specimens.find((x) => x.armId === a.armId && x.domainId === state.domain)
      return {
        armId: a.armId,
        label: compactArm[a.armId] || `Arm ${a.armId} · ${a.shortName}`,
        tokens: a.guidanceO200kTokens,
        s2: sp.s2Overall,
        s1: sp.s1MeanPGood,
        offscale: sp.offScaleSpacingPct,
        tabular: sp.tabularNumsPct,
        antiSlop: sp.s2AntiSlopRestraint,
        utility: sp.s2OperatorUtility,
        rank: sp.s2Rank,
        note: `Rank #${sp.s2Rank} (${sp.blindLabel}) · ${a.guidanceO200kTokens} tokens · Blind ${sp.s2Overall.toFixed(1)}/10 · Classifier ${sp.s1MeanPGood.toFixed(3)} · Off-scale ${sp.offScaleSpacingPct}% · ${sp.verdictOneLiner}`,
        color: armColors[a.armId],
      }
    })

    const cfg =
      state.armMetric === 's2'
        ? { max: 10, get: (r) => r.s2, fmt: (r) => `${r.s2.toFixed(1)} / 10${state.domain !== 'all' ? ` (#${r.rank})` : ''}`, caption: 'Blind Critic Score (0–10, higher is better)' }
        : state.armMetric === 's1'
          ? { max: 1, get: (r) => r.s1, fmt: (r) => `${r.s1.toFixed(3)} p_good`, caption: 'Automated Visual Classifier p_good (higher is better)' }
          : { max: 100, get: (r) => r.offscale, fmt: (r) => `${r.offscale}% off-scale`, caption: 'Off-Scale Layout Spacing % (lower is cleaner)' }

    if (isCompact(stage)) {
      if (state.armMetric === 'tradeoff') {
        const cards = rows
          .map(
            (r, i) => `<button type="button" class="rj-mchart-row p3-4-row" data-idx="${i}">
              <div class="rj-mchart-row-head">
                <span class="rj-mchart-label">${esc(r.label)}</span>
                <span class="rj-mchart-val">${r.antiSlop.toFixed(1)} / ${r.utility.toFixed(1)}</span>
              </div>
              <div class="rj-mchart-track" style="height:12px;"><span class="rj-mchart-fill" style="width:${(r.antiSlop / 10) * 100}%;background:var(--rj-signal);"></span></div>
              <div class="rj-mchart-track" style="height:12px;"><span class="rj-mchart-fill" style="width:${(r.utility / 10) * 100}%;background:var(--rj-baseline);"></span></div>
              <div class="rj-mchart-sub">${r.tokens.toLocaleString()} tokens · Anti-Slop ${r.antiSlop.toFixed(1)} · Utility ${r.utility.toFixed(1)}</div>
            </button>`,
          )
          .join('')
        stage.innerHTML = `<div class="rj-mchart" role="img" aria-label="4-arm utility versus anti-slop chart">
          <div class="rj-mchart-legend">
            <span class="rj-mchart-leg-item"><span class="rj-mchart-swatch" style="background:var(--rj-signal);"></span>Anti-Slop Restraint (0–10)</span>
            <span class="rj-mchart-leg-item"><span class="rj-mchart-swatch" style="background:var(--rj-baseline);"></span>Operator Utility (0–10)</span>
          </div>
          ${cards}
        </div>`
      } else {
        const cards = rows
          .map((r, i) => {
            const pctW = Math.max(2, (cfg.get(r) / cfg.max) * 100)
            return `<button type="button" class="rj-mchart-row p3-4-row" data-idx="${i}">
              <div class="rj-mchart-row-head">
                <span class="rj-mchart-label">${esc(r.label)}</span>
                <span class="rj-mchart-val">${esc(cfg.fmt(r))}</span>
              </div>
              <div class="rj-mchart-track"><span class="rj-mchart-fill" style="width:${pctW}%;background:${r.color};"></span></div>
              <div class="rj-mchart-sub">${r.tokens.toLocaleString()} prompt tokens</div>
            </button>`
          })
          .join('')
        stage.innerHTML = `<div class="rj-mchart" role="img" aria-label="4-arm blind anti-slop experiment chart">
          <div class="rj-mchart-note">${esc(domainTitles[state.domain])} · ${esc(cfg.caption)}</div>
          ${cards}
        </div>`
      }
    } else {
      const W = 820
      const padL = 236
      const padR = 165
      const padT = 36
      const padB = 34
      const rowH = 56
      const H = padT + rows.length * rowH + padB
      const plotW = W - padL - padR

      let titleText = ''
      let barsSvg = ''

      if (state.armMetric === 'tradeoff') {
        titleText = `${domainTitles[state.domain]} · Vermilion = Anti-Slop Restraint (0–10) · Blue = Operator Utility (0–10)`
        barsSvg = rows
          .map((r, i) => {
            const y = padT + i * rowH + 6
            const wA = (r.antiSlop / 10) * plotW
            const wU = (r.utility / 10) * plotW
            return `<g class="p3-4-row" data-idx="${i}" tabindex="0" role="button" style="cursor:pointer;">
              <text x="${padL - 12}" y="${y + 18}" text-anchor="end" font-size="12" font-weight="500">${esc(r.label)}</text>
              <text class="rj-axis-text" x="${padL - 12}" y="${y + 33}" text-anchor="end">${r.tokens} tokens</text>
              <rect x="${padL}" y="${y + 4}" width="${wA}" height="13" rx="2" fill="var(--rj-signal)"/>
              <text x="${padL + wA + 8}" y="${y + 15}" font-size="11">${r.antiSlop.toFixed(1)} anti-slop</text>
              <rect x="${padL}" y="${y + 20}" width="${wU}" height="13" rx="2" fill="var(--rj-baseline)"/>
              <text x="${padL + wU + 8}" y="${y + 31}" font-size="11" class="rj-axis-text">${r.utility.toFixed(1)} utility</text>
            </g>`
          })
          .join('')
      } else {
        titleText = `${domainTitles[state.domain]} · ${cfg.caption}`
        barsSvg = rows
          .map((r, i) => {
            const y = padT + i * rowH + 10
            const val = cfg.get(r)
            const w = Math.max(4, (val / cfg.max) * plotW)
            return `<g class="p3-4-row" data-idx="${i}" tabindex="0" role="button" style="cursor:pointer;">
              <text x="${padL - 12}" y="${y + 14}" text-anchor="end" font-size="12" font-weight="500">${esc(r.label)}</text>
              <text class="rj-axis-text" x="${padL - 12}" y="${y + 29}" text-anchor="end">${r.tokens.toLocaleString()} tokens</text>
              <rect x="${padL}" y="${y + 4}" width="${w}" height="24" rx="3" fill="${r.color}"/>
              <text x="${padL + w + 10}" y="${y + 20}" font-size="12" font-weight="500">${esc(cfg.fmt(r))}</text>
            </g>`
          })
          .join('')
      }

      stage.innerHTML = `<svg class="rj-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="4-arm blind anti-slop experiment chart">
        <text class="rj-axis-text" x="${padL}" y="18">${esc(titleText)}</text>
        ${barsSvg}
      </svg>`
    }

    const show = (r) => setInspector('p3-fourarm-inspector', `${r.label} (${domainTitles[state.domain]})`, r.note)
    show(state.domain === 'moneyball' ? rows[1] : rows[3])

    stage.querySelectorAll('.p3-4-row').forEach((el) => {
      const r = rows[Number(el.dataset.idx)]
      el.addEventListener('click', () => show(r))
      el.addEventListener('mouseenter', () => show(r))
      el.addEventListener('focus', () => show(r))
    })
  }

  function renderAblation() {
    const stage = document.getElementById('p3-ablation-stage')
    if (!stage) return

    if (state.view === 'scores') {
      const rows = matchedAblation.criteria
      const show = (r) =>
        setInspector(
          'p3-ablation-inspector',
          `${r.criterion}: ${r.beforeScore}/10 → ${r.afterScore}/10 (${r.delta >= 0 ? '+' : ''}${r.delta})`,
          `Before: ${r.beforeNote} | After: ${r.afterNote}`,
        )
      show(rows[4])

      if (isCompact(stage)) {
        const cards = rows
          .map((r, i) => {
            const xb = 8 + (r.beforeScore / 10) * 284
            const xa = 8 + (r.afterScore / 10) * 284
            return `<button type="button" class="rj-mchart-row p3-s-row" data-idx="${i}">
              <div class="rj-mchart-row-head">
                <span class="rj-mchart-label">${esc(r.criterion)}</span>
                <span class="rj-mchart-val">${r.beforeScore} → ${r.afterScore} (${r.delta >= 0 ? '+' : ''}${r.delta})</span>
              </div>
              <svg class="rj-mchart-ci-svg" viewBox="0 0 300 26" aria-hidden="true">
                <line x1="8" y1="13" x2="292" y2="13" stroke="var(--mb-line)" stroke-width="1"/>
                <line x1="${xb}" y1="13" x2="${xa}" y2="13" stroke="${r.delta > 0 ? 'var(--rj-signal)' : 'var(--rj-baseline)'}" stroke-width="3"/>
                <circle cx="${xb}" cy="13" r="5" fill="var(--rj-baseline)"/>
                <circle cx="${xa}" cy="13" r="6" fill="var(--rj-signal)"/>
              </svg>
            </button>`
          })
          .join('')
        stage.innerHTML = `<div class="rj-mchart" role="img" aria-label="Before vs after blind craft rubric scores">
          <div class="rj-mchart-legend">
            <span class="rj-mchart-leg-item"><span class="rj-mchart-swatch" style="background:var(--rj-baseline);border-radius:999px;"></span>Before (37/50, 817 tok)</span>
            <span class="rj-mchart-leg-item"><span class="rj-mchart-swatch" style="background:var(--rj-signal);border-radius:999px;"></span>After Rebuild (46/50, 548 tok)</span>
          </div>
          ${cards}
        </div>`
      } else {
        const W = 760
        const rowH = 52
        const padL = 228
        const padR = 110
        const padT = 34
        const padB = 34
        const H = padT + rows.length * rowH + padB
        const plotW = W - padL - padR
        const xOf = (v) => padL + (v / 10) * plotW

        const grid = [0, 2, 4, 6, 8, 10]
          .map((t) => {
            const x = xOf(t)
            return `<line class="rj-grid-line" x1="${x}" y1="${padT - 8}" x2="${x}" y2="${H - padB}"/>
              <text class="rj-axis-text" x="${x}" y="${H - 12}" text-anchor="middle">${t}/10</text>`
          })
          .join('')

        const items = rows
          .map((r, i) => {
            const y = padT + i * rowH + rowH / 2
            const xb = xOf(r.beforeScore)
            const xa = xOf(r.afterScore)
            return `<g class="p3-s-row" data-idx="${i}" tabindex="0" role="button" style="cursor:pointer;">
              <rect x="0" y="${y - 20}" width="${W}" height="40" fill="transparent"/>
              <text x="${padL - 14}" y="${y + 4}" text-anchor="end" font-size="12" font-weight="500">${esc(r.criterion)}</text>
              <line x1="${xb}" y1="${y}" x2="${xa}" y2="${y}" stroke="${r.delta > 0 ? 'var(--rj-signal)' : 'var(--rj-baseline)'}" stroke-width="3"/>
              <circle cx="${xb}" cy="${y}" r="6" fill="var(--rj-baseline)"/>
              <circle cx="${xa}" cy="${y}" r="7" fill="var(--rj-signal)"/>
              <text x="${W - padR + 14}" y="${y + 4}" font-size="12" font-weight="500">${r.beforeScore} → ${r.afterScore} (${r.delta >= 0 ? '+' : ''}${r.delta})</text>
            </g>`
          })
          .join('')

        stage.innerHTML = `<svg class="rj-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Before vs after blind craft rubric scores">
          <text class="rj-axis-text" x="${padL}" y="18">Blue = Before (37/50, 817 tok) · Vermilion = After Semantic Spacing Rebuild (46/50, 548 tok)</text>
          ${grid}
          ${items}
        </svg>`
      }

      stage.querySelectorAll('.p3-s-row').forEach((g) => {
        const r = rows[Number(g.dataset.idx)]
        g.addEventListener('click', () => show(r))
        g.addEventListener('mouseenter', () => show(r))
        g.addEventListener('focus', () => show(r))
      })
      return
    }

    // Token subtraction bars
    const rows = matchedAblation.tokenBudgetsO200k
    const maxTok = Math.max(...rows.map((r) => r.before))
    if (isCompact(stage)) {
      const cards = rows
        .map(
          (r) => `<div class="rj-mchart-row" style="cursor:default;">
            <div class="rj-mchart-row-head">
              <span class="rj-mchart-label">${esc(r.scope)}</span>
              <span class="rj-mchart-val">${r.after.toLocaleString()} (${r.pctChange.toFixed(1)}%)</span>
            </div>
            <div class="rj-mchart-track" style="height:12px;"><span class="rj-mchart-fill" style="width:${(r.before / maxTok) * 100}%;background:var(--rj-baseline);opacity:0.55;"></span></div>
            <div class="rj-mchart-track" style="height:12px;"><span class="rj-mchart-fill" style="width:${(r.after / maxTok) * 100}%;background:var(--rj-pass);"></span></div>
            <div class="rj-mchart-sub">Before: ${r.before.toLocaleString()} → After: ${r.after.toLocaleString()} tokens</div>
          </div>`,
        )
        .join('')
      stage.innerHTML = `<div class="rj-mchart" role="img" aria-label="Prompt token budget compression">
        <div class="rj-mchart-legend">
          <span class="rj-mchart-leg-item"><span class="rj-mchart-swatch" style="background:var(--rj-baseline);opacity:0.65;"></span>Before (466e6b5)</span>
          <span class="rj-mchart-leg-item"><span class="rj-mchart-swatch" style="background:var(--rj-pass);"></span>After Subtraction (d7008d1)</span>
        </div>
        ${cards}
      </div>`
    } else {
      const W = 760
      const rowH = 56
      const padL = 290
      const padR = 110
      const padT = 34
      const padB = 26
      const H = padT + rows.length * rowH + padB
      const plotW = W - padL - padR
      const wOf = (v) => (v / maxTok) * plotW

      const items = rows
        .map((r, i) => {
          const y = padT + i * rowH
          return `<g class="p3-t-row" data-idx="${i}" tabindex="0" role="button" style="cursor:pointer;">
            <text x="${padL - 12}" y="${y + 22}" text-anchor="end" font-size="11.5" font-weight="500">${esc(r.scope)}</text>
            <rect x="${padL}" y="${y + 4}" width="${wOf(r.before)}" height="14" rx="2" fill="var(--rj-baseline)" opacity="0.55"/>
            <text x="${padL + wOf(r.before) + 8}" y="${y + 15}" font-size="11" class="rj-axis-text">${r.before.toLocaleString()}</text>
            <rect x="${padL}" y="${y + 21}" width="${wOf(r.after)}" height="14" rx="2" fill="var(--rj-pass)"/>
            <text x="${padL + wOf(r.after) + 8}" y="${y + 32}" font-size="11" font-weight="500">${r.after.toLocaleString()} (${r.pctChange.toFixed(1)}%)</text>
          </g>`
        })
        .join('')

      stage.innerHTML = `<svg class="rj-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Prompt token budget compression">
        <text class="rj-axis-text" x="${padL}" y="18">Prompt tokens (GPT-4o tokenizer) · Blue = Before · Green = After Subtraction</text>
        ${items}
      </svg>`
    }

    setInspector(
      'p3-ablation-inspector',
      'Shorter Prompt, Stronger Craft: 817 → 548 Entry Tokens (−32.9%)',
      'Cutting negative prohibition prose removed 269 tokens from the main design skill and 517 tokens across design Markdown while lifting total blind score +9 points (37/50 → 46/50).',
    )
  }

  function renderSandbox() {
    const rail = document.getElementById('p3-spacing-rail')
    const demo = document.getElementById('p3-moneyball-demo')
    if (!rail || !demo) return

    rail.innerHTML = semanticSpacingScale
      .map(
        (s) => `<button type="button" class="rj-spacing-btn" data-gap="${s.gapPx}" aria-pressed="${String(s.gapPx === state.activeGap)}">
          <strong>${s.gapPx}px</strong>
          <span>${esc(s.token.replace('--mb-gap-', ''))}</span>
        </button>`,
      )
      .join('')

    const activeSpec = semanticSpacingScale.find((s) => s.gapPx === state.activeGap) || semanticSpacingScale[3]
    demo.dataset.mode = state.layoutMode
    const rowGap = state.layoutMode === 'semantic' ? `${state.activeGap}px` : '3px'

    const picked = moneyballDataset.players.find((p) => p.name === state.shortlisted)
    const remaining = picked ? (moneyballDataset.budgetCapM - picked.salaryM).toFixed(1) : moneyballDataset.budgetCapM.toFixed(1)

    demo.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:8px;">
        <div>
          <strong>Moneyball Stats · $4.0M Hitter Shortlist</strong>
          <span class="rj-spark-label" style="margin-left:8px;">Active gap rule: ${activeSpec.gapPx}px (${esc(activeSpec.question)})</span>
        </div>
        <span class="rj-tag rj-tag-pass">Shortlisted: ${esc(state.shortlisted)} · $${remaining}M left</span>
      </div>
      <div style="display:flex;flex-direction:column;gap:${rowGap};">
        ${moneyballDataset.players
          .map((p) => {
            const sel = p.name === state.shortlisted
            const action = p.eligible
              ? `<button type="button" class="rj-copy-btn" data-pick-player="${esc(p.name)}" aria-pressed="${String(sel)}">${sel ? 'Shortlisted' : 'Shortlist'}</button>`
              : `<span class="rj-tag rj-tag-signal">Over $4M cap</span>`
            return `<div class="rj-moneyball-row" data-ineligible="${String(!p.eligible)}" data-selected="${String(sel)}">
              <div><span class="rj-moneyball-name">${esc(p.name)}</span> <span class="rj-spark-label">${esc(p.position)}</span></div>
              <div class="rj-moneyball-stats">
                <span>$${p.salaryM.toFixed(1)}M</span>
                <span>${p.avg.toFixed(3).replace(/^0/, '')} AVG</span>
                <span><strong>${p.obp.toFixed(3).replace(/^0/, '')} OBP</strong></span>
                <span>${p.slg.toFixed(3).replace(/^0/, '')} SLG</span>
                <span>${p.pa} PA</span>
              </div>
              <div>${action}</div>
            </div>`
          })
          .join('')}
      </div>
    `

    rail.querySelectorAll('[data-gap]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeGap = Number(btn.dataset.gap)
        const sp = semanticSpacingScale.find((s) => s.gapPx === state.activeGap)
        setInspector('p3-sandbox-inspector', `Semantic Gap: ${sp.gapPx}px (${sp.token})`, sp.question)
        renderSandbox()
      })
    })

    demo.querySelectorAll('[data-pick-player]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.shortlisted = btn.dataset.pickPlayer
        const p = moneyballDataset.players.find((x) => x.name === state.shortlisted)
        setInspector(
          'p3-sandbox-inspector',
          `Shortlisted ${p.name} (${p.position}) — $${p.salaryM.toFixed(1)}M ($${(4.0 - p.salaryM).toFixed(1)}M remaining)`,
          `OBP ${p.obp.toFixed(3).replace(/^0/, '')} · SLG ${p.slg.toFixed(3).replace(/^0/, '')} · OPS ${p.ops.toFixed(3).replace(/^0/, '')} across ${p.pa} PA. Notice how tabular numerals keep every stat column aligned at both 1280px and 390px.`,
        )
        renderSandbox()
      })
    })
  }

  bindSegment('[data-p3-domain]', (v) => {
    state.domain = v
    renderFourArm()
  })
  bindSegment('[data-p3-metric]', (v) => {
    state.armMetric = v
    renderFourArm()
  })
  bindSegment('[data-p3-view]', (v) => {
    state.view = v
    renderAblation()
  })
  bindSegment('[data-p3-layout]', (v) => {
    state.layoutMode = v
    setInspector(
      'p3-sandbox-inspector',
      v === 'semantic' ? 'Semantic Spacing + 4-Step Chain Active' : 'Crowded Pre-Subtraction Spacing Active',
      v === 'semantic'
        ? '16px card padding, clear row ownership, aligned tabular numerals, and explicit over-cap warnings keep phone parity at 9/10.'
        : 'Compressed 3px row margins mirror Sample 1’s phone failure mode (4/10 phone parity), where pick controls visually bleed into neighboring hitters.',
    )
    renderSandbox()
  })

  renderFourArm()
  renderAblation()
  renderSandbox()
  rerenderHooks.push(() => {
    renderFourArm()
    renderAblation()
  })
}

/* =========================================================================
 * PAPER 04 — Moku 52-Position Powered Go Coach Eval
 * ========================================================================= */
function initPaper04(data) {
  const { summary } = data
  const state = { sliceMode: 'category' }

  function renderForest() {
    const stage = document.getElementById('p4-forest-stage')
    if (!stage) return

    const gates = [
      {
        label: 'Zero-Fabrication Hard Veto',
        sub: 'Newcombe-Wilson · ±5pp band',
        delta: summary.hardVetoComparison.delta,
        low: summary.hardVetoComparison.pairedWilsonCI.low,
        high: summary.hardVetoComparison.pairedWilsonCI.high,
        margin: 0.05,
        badge: summary.hardVetoComparison.verdict.badge,
        p: summary.hardVetoComparison.exactMcNemar.pValue,
        reason: summary.hardVetoComparison.verdict.reason,
        color: 'var(--rj-pass)',
      },
      {
        label: 'Two-Run Consistency (pass²)',
        sub: 'Newcombe-Wilson · ±5pp band',
        delta: summary.controlReliabilityComparison.delta,
        low: summary.controlReliabilityComparison.pairedWilsonCI.low,
        high: summary.controlReliabilityComparison.pairedWilsonCI.high,
        margin: 0.05,
        badge: summary.controlReliabilityComparison.verdict.badge,
        p: summary.controlReliabilityComparison.exactMcNemar.pValue,
        reason: summary.controlReliabilityComparison.verdict.reason,
        color: 'var(--rj-caution)',
      },
      {
        label: 'Blind Pedagogical Clarity',
        sub: 'Clustered SE · ±10pp band',
        delta: summary.pedagogy.delta,
        low: summary.pedagogy.pairedClustered.ciLow,
        high: summary.pedagogy.pairedClustered.ciHigh,
        margin: 0.1,
        badge: 'UNDERPOWERED (51/306)',
        p: summary.pedagogy.exactMcNemar.pValue,
        reason: summary.pedagogy.verdict.reason,
        color: 'var(--rj-baseline)',
      },
    ]

    const minX = -0.45
    const maxX = 0.25

    if (isCompact(stage)) {
      const mx = (v) => 8 + ((v - minX) / (maxX - minX)) * 284
      const xZero = mx(0)
      const cards = gates
        .map((g, i) => {
          const m1 = mx(-g.margin)
          const m2 = mx(g.margin)
          const c1 = mx(g.low)
          const c2 = mx(g.high)
          const xm = mx(g.delta)
          return `<button type="button" class="rj-mchart-row p4-g-row" data-idx="${i}">
            <div class="rj-mchart-row-head">
              <span class="rj-mchart-label">${esc(g.label)}</span>
              <span class="rj-mchart-val">Δ ${g.delta >= 0 ? '+' : ''}${(g.delta * 100).toFixed(1)}pp</span>
            </div>
            <svg class="rj-mchart-ci-svg" viewBox="0 0 300 30" aria-hidden="true">
              <rect x="${m1}" y="4" width="${m2 - m1}" height="22" rx="3" fill="var(--rj-baseline-soft)"/>
              <line x1="${xZero}" y1="2" x2="${xZero}" y2="28" stroke="var(--rj-rule-strong)" stroke-dasharray="3 2"/>
              <line x1="${c1}" y1="15" x2="${c2}" y2="15" stroke="${g.color}" stroke-width="3" stroke-linecap="round"/>
              <line x1="${c1}" y1="9" x2="${c1}" y2="21" stroke="${g.color}" stroke-width="2"/>
              <line x1="${c2}" y1="9" x2="${c2}" y2="21" stroke="${g.color}" stroke-width="2"/>
              <circle cx="${xm}" cy="15" r="5.5" fill="${g.color}"/>
            </svg>
            <div class="rj-mchart-sub">${esc(g.badge)} · 95% CI [${(g.low * 100).toFixed(1)}pp, ${(g.high * 100).toFixed(1)}pp]</div>
          </button>`
        })
        .join('')
      stage.innerHTML = `<div class="rj-mchart" role="img" aria-label="Paired Newcombe-Wilson and clustered confidence intervals">
        <div class="rj-mchart-note">Scale −45pp (favors Helium) to +25pp (favors Neon) · Shaded band = equivalence margin</div>
        ${cards}
      </div>`
    } else {
      const W = 820
      const rowH = 74
      const padL = 232
      const padR = 196
      const padT = 38
      const padB = 38
      const H = padT + gates.length * rowH + padB
      const plotW = W - padL - padR
      const xOf = (v) => padL + ((v - minX) / (maxX - minX)) * plotW

      const ticks = [-0.4, -0.3, -0.2, -0.1, 0, 0.1, 0.2]
      const grid = ticks
        .map((t) => {
          const x = xOf(t)
          const cls = t === 0 ? 'rj-zero-line' : 'rj-grid-line'
          return `<line class="${cls}" x1="${x}" y1="${padT - 8}" x2="${x}" y2="${H - padB}"/>
            <text class="rj-axis-text" x="${x}" y="${H - 12}" text-anchor="middle">${t > 0 ? '+' : ''}${Math.round(t * 100)}pp</text>`
        })
        .join('')

      const rows = gates
        .map((g, i) => {
          const y = padT + i * rowH + rowH / 2
          const m1 = xOf(-g.margin)
          const m2 = xOf(g.margin)
          const c1 = xOf(g.low)
          const c2 = xOf(g.high)
          const xm = xOf(g.delta)
          return `<g class="p4-g-row" data-idx="${i}" tabindex="0" role="button" style="cursor:pointer;">
            <rect x="${m1}" y="${y - 18}" width="${m2 - m1}" height="36" rx="3" fill="var(--rj-baseline-soft)"/>
            <text x="${padL - 14}" y="${y - 2}" text-anchor="end" font-size="12" font-weight="500">${esc(g.label)}</text>
            <text class="rj-axis-text" x="${padL - 14}" y="${y + 14}" text-anchor="end">${esc(g.sub)}</text>
            <line x1="${c1}" y1="${y}" x2="${c2}" y2="${y}" stroke="${g.color}" stroke-width="3" stroke-linecap="round"/>
            <line x1="${c1}" y1="${y - 6}" x2="${c1}" y2="${y + 6}" stroke="${g.color}" stroke-width="2"/>
            <line x1="${c2}" y1="${y - 6}" x2="${c2}" y2="${y + 6}" stroke="${g.color}" stroke-width="2"/>
            <circle cx="${xm}" cy="${y}" r="6" fill="${g.color}"/>
            <text x="${W - padR + 14}" y="${y - 2}" font-size="11.5" font-weight="500">Δ ${g.delta >= 0 ? '+' : ''}${(g.delta * 100).toFixed(1)}pp</text>
            <text class="rj-axis-text" x="${W - padR + 14}" y="${y + 14}">${esc(g.badge)}</text>
          </g>`
        })
        .join('')

      stage.innerHTML = `<svg class="rj-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Paired Newcombe-Wilson and clustered confidence intervals with equivalence margins">
        <text class="rj-axis-text" x="${padL}" y="18">Negative favors Helium · Shaded = equivalence margin · Positive favors Neon</text>
        ${grid}
        ${rows}
      </svg>`
    }

    stage.querySelectorAll('.p4-g-row').forEach((el) => {
      const g = gates[Number(el.dataset.idx)]
      const show = () =>
        setInspector(
          'p4-forest-inspector',
          `${g.label} · ${g.badge} (p = ${g.p.toFixed(4)})`,
          g.reason,
        )
      el.addEventListener('click', show)
      el.addEventListener('mouseenter', show)
      el.addEventListener('focus', show)
    })
  }

  function renderSlices() {
    const stage = document.getElementById('p4-slice-stage')
    if (!stage) return
    const items = state.sliceMode === 'category' ? summary.byCategory : summary.byBoardSize
    const maxN = Math.max(...items.map((x) => x.n))

    if (isCompact(stage)) {
      const cards = items
        .map(
          (it, i) => `<button type="button" class="rj-mchart-row p4-s-row" data-idx="${i}">
            <div class="rj-mchart-row-head">
              <span class="rj-mchart-label">${esc(it.key)} (n=${it.n})</span>
              <span class="rj-mchart-val">${it.baselineWins}H · ${it.challengerWins}N · ${it.genuineTies}T · ${it.inconclusiveSplits}S</span>
            </div>
            <div class="rj-mchart-track">
              ${it.baselineWins > 0 ? `<span class="rj-mchart-fill" style="width:${(it.baselineWins / maxN) * 100}%;background:var(--rj-pass);"></span>` : ''}
              ${it.challengerWins > 0 ? `<span class="rj-mchart-fill" style="width:${(it.challengerWins / maxN) * 100}%;background:var(--rj-signal);"></span>` : ''}
              ${it.genuineTies > 0 ? `<span class="rj-mchart-fill" style="width:${(it.genuineTies / maxN) * 100}%;background:var(--rj-baseline);opacity:0.45;"></span>` : ''}
              ${it.inconclusiveSplits > 0 ? `<span class="rj-mchart-fill" style="width:${(it.inconclusiveSplits / maxN) * 100}%;background:var(--rj-caution);"></span>` : ''}
            </div>
          </button>`,
        )
        .join('')
      stage.innerHTML = `<div class="rj-mchart" role="img" aria-label="Blind swapped-order outcomes by slice">
        <div class="rj-mchart-legend">
          <span class="rj-mchart-leg-item"><span class="rj-mchart-swatch" style="background:var(--rj-pass);"></span>Helium (H)</span>
          <span class="rj-mchart-leg-item"><span class="rj-mchart-swatch" style="background:var(--rj-signal);"></span>Neon (N)</span>
          <span class="rj-mchart-leg-item"><span class="rj-mchart-swatch" style="background:var(--rj-baseline);opacity:0.55;"></span>Tie (T)</span>
          <span class="rj-mchart-leg-item"><span class="rj-mchart-swatch" style="background:var(--rj-caution);"></span>Split (S)</span>
        </div>
        ${cards}
      </div>`
    } else {
      const W = 820
      const rowH = 44
      const padL = 180
      const padR = 148
      const padT = 38
      const padB = 22
      const H = padT + items.length * rowH + padB
      const barMax = W - padL - padR

      const rows = items
        .map((it, i) => {
          const y = padT + i * rowH + 8
          const u = barMax / maxN
          const wH = it.baselineWins * u
          const wN = it.challengerWins * u
          const wT = it.genuineTies * u
          const wS = it.inconclusiveSplits * u
          return `<g class="p4-s-row" data-idx="${i}" tabindex="0" role="button" style="cursor:pointer;">
            <text x="${padL - 12}" y="${y + 16}" text-anchor="end" font-size="12" font-weight="500">${esc(it.key)} (n=${it.n})</text>
            <rect x="${padL}" y="${y}" width="${wH}" height="22" rx="2" fill="var(--rj-pass)"/>
            <rect x="${padL + wH}" y="${y}" width="${wN}" height="22" fill="var(--rj-signal)"/>
            <rect x="${padL + wH + wN}" y="${y}" width="${wT}" height="22" fill="var(--rj-baseline)" opacity="0.45"/>
            <rect x="${padL + wH + wN + wT}" y="${y}" width="${wS}" height="22" rx="2" fill="var(--rj-caution)"/>
            <text x="${W - padR + 12}" y="${y + 15}" font-size="11.5">${it.baselineWins}H · ${it.challengerWins}N · ${it.genuineTies}T · ${it.inconclusiveSplits}S</text>
          </g>`
        })
        .join('')

      stage.innerHTML = `<svg class="rj-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Blind swapped-order outcomes by slice">
        <rect x="${padL}" y="8" width="11" height="11" rx="2" fill="var(--rj-pass)"/>
        <text class="rj-axis-text" x="${padL + 16}" y="18">Helium win</text>
        <rect x="${padL + 114}" y="8" width="11" height="11" rx="2" fill="var(--rj-signal)"/>
        <text class="rj-axis-text" x="${padL + 130}" y="18">Neon win</text>
        <rect x="${padL + 216}" y="8" width="11" height="11" rx="2" fill="var(--rj-baseline)" opacity="0.55"/>
        <text class="rj-axis-text" x="${padL + 232}" y="18">Tie</text>
        <rect x="${padL + 280}" y="8" width="11" height="11" rx="2" fill="var(--rj-caution)"/>
        <text class="rj-axis-text" x="${padL + 296}" y="18">Order-flip split</text>
        ${rows}
      </svg>`
    }

    stage.querySelectorAll('.p4-s-row').forEach((el) => {
      const it = items[Number(el.dataset.idx)]
      const show = () =>
        setInspector(
          'p4-slice-inspector',
          `${it.key} (n = ${it.n}): Helium ${it.baselineWins} · Neon ${it.challengerWins} · Ties ${it.genuineTies} · Splits ${it.inconclusiveSplits}`,
          `Exact McNemar p = ${it.exactMcNemar.pValue.toFixed(4)} · ${it.verdict.badge}.`,
        )
      el.addEventListener('click', show)
      el.addEventListener('mouseenter', show)
      el.addEventListener('focus', show)
    })
  }

  function renderPower() {
    const stage = document.getElementById('p4-power-stage')
    if (!stage) return
    const pref = summary.preferencePowerReference
    const bin = summary.powerSizingReference.filter((r) => r.p0 === 0.7 || (r.p0 === 0.8 && r.delta <= 0.1))

    const compact = isCompact(stage)
    const W = compact ? 310 : 820
    const H = compact ? 236 : 310
    const padL = compact ? 42 : 70
    const padR = compact ? 14 : 254
    const padT = compact ? 24 : 36
    const padB = compact ? 40 : 48
    const plotW = W - padL - padR
    const plotH = H - padT - padB

    const xOf = (d) => padL + ((d - 0.05) / (0.35 - 0.05)) * plotW
    const yMax = 700
    const yOf = (n) => padT + plotH - (Math.min(n, yMax) / yMax) * plotH

    // Uniform linear y-axis ticks (0 to 700 in equal steps of 100)
    const gridY = [0, 100, 200, 300, 400, 500, 600, 700]
      .map((n) => {
        const y = yOf(n)
        return `<line class="rj-grid-line" x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}"/>
          <text class="rj-axis-text" x="${padL - 8}" y="${y + 4}" text-anchor="end">${n}</text>`
      })
      .join('')
    const xTicks = compact ? [0.05, 0.15, 0.25, 0.35] : [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35]
    const gridX = xTicks
      .map((d) => {
        const x = xOf(d)
        return `<line class="rj-grid-line" x1="${x}" y1="${padT}" x2="${x}" y2="${H - padB}"/>
          <text class="rj-axis-text" x="${x}" y="${H - padB + 16}" text-anchor="middle">${Math.round(d * 100)}pp</text>`
      })
      .join('')

    const pathClust = pref.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.delta).toFixed(1)} ${yOf(p.nClustered).toFixed(1)}`).join(' ')
    const pathUncl = pref.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.delta).toFixed(1)} ${yOf(p.nUnclustered).toFixed(1)}`).join(' ')
    const binSorted = [...bin].sort((a, b) => b.delta - a.delta)
    const pathBin = binSorted.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.delta).toFixed(1)} ${yOf(p.nPairedRho05).toFixed(1)}`).join(' ')

    const y52 = yOf(52)

    const desktopLegend = compact
      ? ''
      : `
        <line x1="${W - padR + 14}" y1="${padT + 18}" x2="${W - padR + 36}" y2="${padT + 18}" stroke="var(--rj-signal)" stroke-width="2.6"/>
        <text x="${W - padR + 44}" y="${padT + 22}" font-size="11">4-way clustered (306 @ 15pp)</text>

        <line x1="${W - padR + 14}" y1="${padT + 42}" x2="${W - padR + 36}" y2="${padT + 42}" stroke="var(--rj-baseline)" stroke-width="2.2" stroke-dasharray="4 3"/>
        <text x="${W - padR + 44}" y="${padT + 46}" font-size="11">4-way unclustered (196 @ 15pp)</text>

        <line x1="${W - padR + 14}" y1="${padT + 66}" x2="${W - padR + 36}" y2="${padT + 66}" stroke="var(--rj-caution)" stroke-width="2.2"/>
        <text x="${W - padR + 44}" y="${padT + 70}" font-size="11">Binary paired ρ=0.5 (38 @ 20pp)</text>

        <line x1="${W - padR + 14}" y1="${y52}" x2="${W - padR + 36}" y2="${y52}" stroke="var(--rj-pass)" stroke-width="1.8" stroke-dasharray="5 4"/>
        <text x="${W - padR + 44}" y="${y52 + 4}" font-size="11" font-weight="500">Current bank (n = 52)</text>
      `

    const mobileLegend = compact
      ? `<div class="rj-mchart-legend" style="margin-top:10px;flex-direction:column;gap:6px;">
          <span class="rj-mchart-leg-item"><span class="rj-mchart-line-swatch" style="border-top-style:solid;border-top-color:var(--rj-signal);"></span>4-way clustered (306 @ 15pp)</span>
          <span class="rj-mchart-leg-item"><span class="rj-mchart-line-swatch" style="border-top-style:dashed;border-top-color:var(--rj-baseline);"></span>4-way unclustered (196 @ 15pp)</span>
          <span class="rj-mchart-leg-item"><span class="rj-mchart-line-swatch" style="border-top-style:solid;border-top-color:var(--rj-caution);"></span>Binary paired ρ=0.5 (38 @ 20pp)</span>
          <span class="rj-mchart-leg-item"><span class="rj-mchart-line-swatch" style="border-top-style:dashed;border-top-color:var(--rj-pass);"></span>Current bank (n = 52)</span>
        </div>`
      : ''

    stage.innerHTML = `<svg class="rj-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sample size required for 80 percent statistical power versus target effect size">
      <text class="rj-axis-text" x="${padL}" y="${compact ? 14 : 18}">${compact ? 'Required n (80% power, linear 0–700)' : 'Required positions (n, linear scale 0–700) for 80% power vs target Δ'}</text>
      ${gridY}${gridX}
      <line x1="${padL}" y1="${y52}" x2="${W - padR}" y2="${y52}" stroke="var(--rj-pass)" stroke-width="1.6" stroke-dasharray="5 4"/>
      <path d="${pathClust}" fill="none" stroke="var(--rj-signal)" stroke-width="2.4"/>
      <path d="${pathUncl}" fill="none" stroke="var(--rj-baseline)" stroke-width="2" stroke-dasharray="4 3"/>
      <path d="${pathBin}" fill="none" stroke="var(--rj-caution)" stroke-width="2"/>
      ${pref
        .map(
          (p) =>
            `<circle cx="${xOf(p.delta)}" cy="${yOf(p.nClustered)}" r="${compact ? 3.5 : 4.5}" fill="var(--rj-signal)"/>
             <circle cx="${xOf(p.delta)}" cy="${yOf(p.nUnclustered)}" r="${compact ? 3 : 3.5}" fill="var(--rj-baseline)"/>`,
        )
        .join('')}
      ${desktopLegend}
      <text class="rj-axis-text" x="${padL + plotW / 2}" y="${H - 6}" text-anchor="middle">${compact ? 'Target Effect Size (Δ)' : 'Target Minimum Detectable Effect Size (Δ)'}</text>
    </svg>${mobileLegend}`
  }

  bindSegment('[data-p4-slice]', (v) => {
    state.sliceMode = v
    renderSlices()
  })

  renderForest()
  renderSlices()
  renderPower()
  rerenderHooks.push(() => {
    renderForest()
    renderSlices()
    renderPower()
  })
}

/* =========================================================================
 * BOOTSTRAP
 * ========================================================================= */
function boot() {
  const el = document.getElementById('paper-data')
  if (!el) return
  const data = JSON.parse(el.textContent)
  if (data.slug === 'review-topology-bakeoff') initPaper01(data)
  else if (data.slug === 'decision-model-bakeoff') initPaper02(data)
  else if (data.slug === 'spellbook-anti-slop-ablation') initPaper03(data)
  else if (data.slug === 'moku-go-coach-eval') initPaper04(data)
}

boot()
