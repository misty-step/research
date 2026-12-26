const THEME_KEY = 'mb-frontier-synthesis-theme';
const MODES = ['system', 'light', 'dark'];

const THEME_ICONS = {
  system: '<rect x="2.5" y="3.5" width="15" height="10.5" rx="1.8" stroke="currentColor" stroke-width="1.6"/><path d="M7 16.5h6M10 14v2.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  light: '<circle cx="10" cy="10" r="3.4" stroke="currentColor" stroke-width="1.6"/><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  dark: '<path d="M15.6 12.6A6.5 6.5 0 0 1 7.4 4.4a6.5 6.5 0 1 0 8.2 8.2Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>'
};

function resolveTheme(mode) {
  if (mode === 'light' || mode === 'dark') return mode;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyTheme(mode) {
  const resolved = resolveTheme(mode);
  document.documentElement.dataset.themeMode = mode;
  document.documentElement.dataset.resolvedTheme = resolved;
  const btn = document.getElementById('theme-toggle');
  if (btn) {
    const label = mode.charAt(0).toUpperCase() + mode.slice(1);
    btn.setAttribute('aria-label', `Theme: ${label}`);
    btn.setAttribute('title', `Theme: ${label} (click to cycle)`);
    const svg = btn.querySelector('svg');
    if (svg) svg.innerHTML = THEME_ICONS[mode];
  }
}

function initTheme() {
  let mode = 'system';
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (MODES.includes(saved)) mode = saved;
  } catch {}
  applyTheme(mode);

  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  mq.addEventListener('change', () => {
    if (document.documentElement.dataset.themeMode === 'system') applyTheme('system');
  });

  const btn = document.getElementById('theme-toggle');
  if (btn) {
    btn.addEventListener('click', () => {
      const cur = document.documentElement.dataset.themeMode || 'system';
      const next = MODES[(MODES.indexOf(cur) + 1) % MODES.length];
      try { localStorage.setItem(THEME_KEY, next); } catch {}
      applyTheme(next);
    });
  }
}

/* Interactive Chart Data (100% matched to telemetry.json) */
const CHART_VIEWS = {
  split: {
    title: 'Overmind live change jobs: pre-write recon vs. post-first-edit execution',
    legend: [
      { color: 'var(--surface-3)', label: 'Pre-first-edit recon steps' },
      { color: 'var(--sig-blue)', label: 'Post-first-edit steps (Prewalk surface)' },
      { color: 'var(--sig-amber)', label: 'Late-write engine (low Prewalk ROI)' }
    ],
    rows: [
      {
        name: 'Claude Opus 5.6',
        sub: 'n=36 w/ write · 295.3 avg steps · $1.69/run',
        type: 'split',
        pre: 27.1,
        post: 72.9,
        postClass: 'post-high',
        val: '72.9% post',
        valSub: '1st write @ step 63.0'
      },
      {
        name: 'GPT-6.3 Astra',
        sub: 'n=85 w/ write · 157.1 avg steps · 8.13M cached',
        type: 'split',
        pre: 43.2,
        post: 56.8,
        postClass: 'post-high',
        val: '56.8% post',
        valSub: '1st write @ step 57.8'
      },
      {
        name: 'Gemini 4 Neon',
        sub: 'n=46 w/ write · 63.7 avg steps · 0% check fail',
        type: 'split',
        pre: 84.5,
        post: 15.5,
        postClass: 'post-low',
        val: '15.5% post',
        valSub: '1st write @ step 50.6'
      }
    ],
    callout: '<strong>Takeaway:</strong> True Stencil /prewalk only saves big where post-first-edit execution dominates (Opus 5.6: 72.9%, GPT-6.3 Astra: 56.8%), not late-writing Gemini 4 Neon (15.5%). Meanwhile, <strong>all three spend 50–63 steps on pre-edit recon</strong> — the exact surface attacked for $0.00 by deterministic load-time repo/test context injection.'
  },
  stencil: {
    title: 'Stencil SWE-Bench Pro receipts: /plan costs +14% more, /prewalk cuts cost 39–47%',
    legend: [
      { color: 'var(--sig-red)', label: '/plan two-reader trap (+14% cost)' },
      { color: 'var(--sig-green)', label: '/prewalk warm mid-trajectory swap' },
      { color: 'var(--sig-blue)', label: 'Frontier solo baseline' }
    ],
    rows: [
      { name: 'Opus 4.8 + /plan (Flash 3.5)', sub: '84.6% pass · 12.7 min · 72% cheat', pct: 100, cls: 'bar-red', val: '$3.18 / task', valSub: '+14% vs solo' },
      { name: 'Opus 4.8 solo', sub: '85.0% pass · 10.1 min · 44% cheat', pct: 87.4, cls: 'bar-blue', val: '$2.78 / task', valSub: 'baseline' },
      { name: 'Opus 4.8 + /prewalk (Flash 3.5)', sub: '78.0% pass · 6.7 min · 13% cheat (-3.4x)', pct: 45.9, cls: 'bar-green', val: '$1.46 / task', valSub: '-47% vs solo' },
      { name: 'GPT-5.6 Sol solo', sub: '88.0% pass · 6.2 min · 95% cheat', pct: 53.8, cls: 'bar-blue', val: '$1.71 / task', valSub: 'baseline' },
      { name: 'GPT-5.6 Sol + /prewalk (Luna)', sub: '85.0% pass (97% Sol) · 5.0 min · 70% cheat', pct: 32.7, cls: 'bar-green', val: '$1.04 / task', valSub: '-39% vs solo' },
      { name: 'GPT-5.6 Luna solo', sub: '77.0% pass · 9.5 min · 100% cheat', pct: 18.9, cls: 'bar-muted', val: '$0.60 / task', valSub: '-11pp vs Sol' }
    ],
    callout: '<strong>Why /plan failed:</strong> Writing a 2K plan postcard forces the cheap executor to re-read the entire codebase from scratch. Because 91% of Stencil tokens (and <strong>99.35% of Overmind tokens</strong>) are input/cached reads, two-reader handoffs duplicate the bill instead of cutting it.'
  },
  failures: {
    title: 'Real Overmind run interruptions across 2,545 runs (why Upgrade #1 ranks first)',
    legend: [
      { color: 'var(--sig-red)', label: 'Harness / auth / stream reliability failure' },
      { color: 'var(--sig-amber)', label: 'Quota exhaustion or routing mismatch' }
    ],
    rows: [
      { name: 'Antigravity sign-in refusal', sub: 'gemini-4-neon · harness auth', pct: 100, cls: 'bar-red', val: '685 runs', valSub: '26.9% of all runs' },
      { name: 'Claude weekly limit hit', sub: 'opus-5.6 (259) + sonnet-5.6 (27)', pct: 41.8, cls: 'bar-amber', val: '286 runs', valSub: '11.2% of all runs' },
      { name: 'Untracked record rejection', sub: 'gemini-4-neon (195) + codex (4)', pct: 29.2, cls: 'bar-red', val: '200 runs', valSub: '7.9% of all runs' },
      { name: 'Antigravity silent stop', sub: 'stopped before finishing answer', pct: 20.9, cls: 'bar-red', val: '143 runs', valSub: '5.6% of all runs' },
      { name: 'DeepSeek truncated paid answer', sub: 'openrouter SSE / stream break', pct: 5.5, cls: 'bar-red', val: '38 runs', valSub: '41.3% of DeepSeek' },
      { name: 'DeepSeek sub-refill preemption', sub: 'preempted mid-run by sub recovery', pct: 5.5, cls: 'bar-amber', val: '38 runs', valSub: '41.3% of DeepSeek' },
      { name: 'Machine silent >3 min', sub: 'Boat / runner heartbeat timeout', pct: 4.7, cls: 'bar-red', val: '32 runs', valSub: 'infra timeout' },
      { name: 'Codex invoked with Opus model', sub: 'invalid model-engine pairing', pct: 3.4, cls: 'bar-amber', val: '23 runs', valSub: 'routing bug' }
    ],
    callout: '<strong>Why Uber log-papercut + Warp Efficiency Scorers beat everything else:</strong> Nearly half of all Overmind runs hit repeatable harness, auth, routing, or environment friction — yet agents have no studio-wide verb to file structured papercuts and no post-run scorer clustering waste into runner PRs.'
  }
};

function renderChart(viewKey) {
  const data = CHART_VIEWS[viewKey];
  const host = document.getElementById('chart-stage');
  if (!data || !host) return;

  const legendHtml = data.legend.map(l =>
    `<span class="legend-item"><span class="legend-swatch" style="background:${l.color}"></span>${l.label}</span>`
  ).join('');

  const rowsHtml = data.rows.map(r => {
    let trackInner = '';
    if (r.type === 'split') {
      const preLbl = r.pre >= 18 ? `${r.pre}%` : '';
      const postLbl = r.post >= 18 ? `${r.post}%` : '';
      trackInner = `
        <div class="bar-seg pre" style="width:${r.pre}%">${preLbl}</div>
        <div class="bar-seg ${r.postClass}" style="width:${r.post}%">${postLbl}</div>
      `;
    } else {
      const barCls = r.cls === 'bar-amber' ? 'post-low' : r.cls;
      trackInner = `<div class="bar-seg ${barCls}" style="width:${Math.max(4, r.pct)}%"></div>`;
    }
    return `
      <div class="bar-row">
        <div class="bar-meta">
          <span class="bar-name">${r.name}</span>
          <span class="bar-sub">${r.sub}</span>
        </div>
        <div class="bar-track" role="img" aria-label="${r.name}: ${r.val}">${trackInner}</div>
        <div class="bar-val">${r.val}<small>${r.valSub}</small></div>
      </div>
    `;
  }).join('');

  host.innerHTML = `
    <div class="chart-caption">
      <h3>${data.title}</h3>
      <div class="chart-legend">${legendHtml}</div>
    </div>
    <div class="bar-rows">${rowsHtml}</div>
    <div class="verdict-callout">${data.callout}</div>
  `;
}

function initCharts() {
  const buttons = document.querySelectorAll('[data-chart-tab]');
  buttons.forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.chartTab;
      buttons.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      renderChart(key);
    });
  });
  renderChart('split');
}

function initUpgradeCards() {
  const cards = document.querySelectorAll('.upgrade-card');
  cards.forEach(card => {
    const btn = card.querySelector('.upgrade-summary');
    if (!btn) return;
    btn.addEventListener('click', () => {
      const open = card.dataset.open === 'true';
      card.dataset.open = String(!open);
      btn.setAttribute('aria-expanded', String(!open));
    });
  });

  const filters = document.querySelectorAll('[data-upgrade-filter]');
  filters.forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.upgradeFilter;
      filters.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      cards.forEach(c => {
        const tags = (c.dataset.tags || '').split(',');
        c.hidden = mode !== 'all' && !tags.includes(mode);
      });
    });
  });
}

function initSourceFilters() {
  const buttons = document.querySelectorAll('[data-source-filter]');
  const cards = document.querySelectorAll('.source-card');
  buttons.forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.sourceFilter;
      buttons.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      cards.forEach(c => {
        const cats = (c.dataset.cats || '').split(',');
        c.hidden = mode !== 'all' && !cats.includes(mode);
      });
    });
  });
}

initTheme();
initCharts();
initUpgradeCards();
initSourceFilters();
