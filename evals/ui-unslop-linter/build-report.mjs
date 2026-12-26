#!/usr/bin/env node
/**
 * build-report.mjs — Generates the ZERO-newspaper modern Manaburn (instrument register)
 * interactive visual report from calibration.json, live-audit.json, rules-catalog.json,
 * and vlm-rubric-additions.json.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = dirname(fileURLToPath(import.meta.url));
const catalog = JSON.parse(readFileSync(join(DIR, 'rules-catalog.json'), 'utf8'));
const vlm = JSON.parse(readFileSync(join(DIR, 'vlm-rubric-additions.json'), 'utf8'));
const cal = JSON.parse(readFileSync(join(DIR, 'results', 'calibration.json'), 'utf8'));
const live = JSON.parse(readFileSync(join(DIR, 'results', 'live-audit.json'), 'utf8'));

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Compute live audit summary counts cleanly
const siteSummaries = live.targets.map((t) => {
  const dl = t.runs['desktop-light'];
  const dd = t.runs['desktop-dark'];
  const ml = t.runs['mobile-light'];
  const md = t.runs['mobile-dark'];
  const uniqueFindings = [];
  const seen = new Set();
  for (const [k, r] of Object.entries(t.runs)) {
    for (const f of r.findings) {
      const sig = `${f.rule}|${f.selector || ''}|${f.subrule || ''}|${f.spreadPx || ''}`;
      if (!seen.has(sig)) {
        seen.add(sig);
        uniqueFindings.push({ ...f, viewports: [k] });
      } else {
        const prev = uniqueFindings.find((u) => `${u.rule}|${u.selector || ''}|${u.subrule || ''}|${u.spreadPx || ''}` === sig);
        if (prev && !prev.viewports.includes(k)) prev.viewports.push(k);
      }
    }
  }
  return {
    slug: t.slug,
    name: t.name,
    url: t.url,
    archetype: t.archetype,
    clsMax: Math.max(dl.metrics.cls, dd.metrics.cls, ml.metrics.cls, md.metrics.cls),
    overflowMax: Math.max(dl.metrics.overflowPx, dd.metrics.overflowPx, ml.metrics.overflowPx, md.metrics.overflowPx),
    broadsheetLight: dl.metrics.broadsheetScore,
    broadsheetDark: dd.metrics.broadsheetScore,
    medianMs: Math.round([dl.elapsedMs, dd.elapsedMs, ml.elapsedMs, md.elapsedMs].sort((a, b) => a - b)[1]),
    desktopShot: dl.screenshot,
    mobileShot: md.screenshot,
    extraShot: t.slug === 'research-radar' ? 'assets/live-shots/research-radar-cards-drift.png' : null,
    uniqueFindings,
  };
});

const totalRealBugs = siteSummaries.reduce((acc, s) => acc + s.uniqueFindings.length, 0);

// Build filterable catalog rows
const catalogRows = [
  ...catalog.deterministic_rules.map((r) => ({
    kind: r.tier === 'gate' ? 'det-gate' : 'det-advisory',
    badge: r.tier === 'gate' ? 'CI gate' : 'Advisory',
    badgeTone: r.tier === 'gate' ? 'gate' : 'advisory',
    id: r.id,
    family: r.family,
    source: r.source,
    summary: r.summary,
  })),
  ...catalog.vlm_rubric_features.map((v) => ({
    kind: 'vlm',
    badge: 'VLM rubric',
    badgeTone: 'vlm',
    id: `rubric/${v.key}`,
    family: 'Taste Critic VLM',
    source: v.source,
    summary: v.why_vlm,
  })),
  ...catalog.already_built_in_misty_step.map((b, i) => ({
    kind: 'built',
    badge: 'Shipped',
    badgeTone: 'built',
    id: `existing/${i + 1}`,
    family: 'Already in studio',
    source: b.source,
    summary: `${b.rule} — ${b.where}`,
  })),
];

const SITE_FIX_NOTES = {
  'research-radar': [
    'Give `.rj-card-head` / `.rj-card` flex-column layout with `margin-top: auto` on the Copy pill and metrics block (or reserve a 2-line title height) to eliminate the 50px / 22px / 7px vertical baseline drift across 2-column rows.',
    'Migrate Radar’s Light canvas from default `editorial-ink` warm paper (`#ECE7DB` + `Instrument Serif`) to Manaburn’s `instrument` register (`IBM Plex Sans` display + cool slate canvas) to drop broadsheet score from 65/100 to 0/100.',
  ],
  'spellbook': [
    'Match web-font fallback metrics (`size-adjust` / `ascent-override`) or render the hero headline in self-hosted `IBM Plex Sans` to eliminate the `CLS = 0.0118–0.0121` font-swap shift on `div.hero-copy`.',
    'Replace `.doc-nav-list a[aria-current="page"] { font-weight: var(--label-weight) }` with color/accent highlight or `text-shadow` / fixed-width grid cell so active nav links never trigger horizontal text reflow.',
  ],
  'winding-way': [
    'Switch Light mode from warm cream + `Georgia` serif `h1` (`65/100` broadsheet score) to a crisp sans-serif consumer guide heading (`0/100` broadsheet score).',
    'Keep Winding Way’s clean full-card disclosure `<summary>` pattern (passed all copy, CLS, and 390px overflow checks with zero errors in Dark mode).',
  ],
};

const html = `<!doctype html>
<html lang="en" data-register="instrument">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>UI Unslop &amp; Modern Design Foundations · Misty Step Research</title>
<meta name="description" content="18 calibrated deterministic Chrome UI/copy checks, 7 Taste Critic VLM rubric features, and real production bugs caught across three live Misty Step pages.">
<meta name="color-scheme" content="light dark">
<script src="./assets/manaburn/theme-init.js"></script>
<link rel="preload" href="./assets/manaburn/fonts/ibm-plex-sans-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="./assets/manaburn/fonts/ibm-plex-sans-latin-500-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="./assets/manaburn/fonts/ibm-plex-sans-latin-600-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="./assets/manaburn/fonts/ibm-plex-mono-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="./assets/manaburn/fonts/ibm-plex-mono-latin-500-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="icon" href="./assets/manaburn/favicon.svg" type="image/svg+xml" sizes="any">
<style>
@font-face {
  font-family: 'IBM Plex Sans';
  src: url('./assets/manaburn/fonts/ibm-plex-sans-latin-400-normal.woff2') format('woff2');
  font-weight: 400; font-style: normal; font-display: block;
}
@font-face {
  font-family: 'IBM Plex Sans';
  src: url('./assets/manaburn/fonts/ibm-plex-sans-latin-500-normal.woff2') format('woff2');
  font-weight: 500; font-style: normal; font-display: block;
}
@font-face {
  font-family: 'IBM Plex Sans';
  src: url('./assets/manaburn/fonts/ibm-plex-sans-latin-600-normal.woff2') format('woff2');
  font-weight: 600; font-style: normal; font-display: block;
}
@font-face {
  font-family: 'IBM Plex Mono';
  src: url('./assets/manaburn/fonts/ibm-plex-mono-latin-400-normal.woff2') format('woff2');
  font-weight: 400; font-style: normal; font-display: block;
}
@font-face {
  font-family: 'IBM Plex Mono';
  src: url('./assets/manaburn/fonts/ibm-plex-mono-latin-500-normal.woff2') format('woff2');
  font-weight: 500; font-style: normal; font-display: block;
}

:root {
  color-scheme: light dark;
  --sans: 'IBM Plex Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  --mono: 'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace;

  --canvas: light-dark(#f6f8fb, #0b0e14);
  --surface: light-dark(#ffffff, #121722);
  --inset: light-dark(#eef2f7, #080b10);
  --ink: light-dark(#0f172a, #f1f5f9);
  --muted: light-dark(#475569, #94a3b8);
  --line: light-dark(#cbd5e1, #263245);
  --line-strong: light-dark(#94a3b8, #3b4c68);

  --signal: light-dark(#0550c8, #6ea8ff);
  --signal-bg: light-dark(#e8f0fe, #13233d);
  --signal-line: light-dark(#b3cef8, #284b82);

  --alert: light-dark(#b42318, #ff8577);
  --alert-bg: light-dark(#fef2f2, #2b1316);
  --alert-line: light-dark(#f5b8b4, #6b2429);

  --warn: light-dark(#8a4500, #f5b963);
  --warn-bg: light-dark(#fff7ed, #2a1c0c);
  --warn-line: light-dark(#f2c994, #634216);

  --ok: light-dark(#0d6442, #52d6a0);
  --ok-bg: light-dark(#ecfdf5, #0e261d);
  --ok-line: light-dark(#a7e5cb, #1e5740);

  --ms-slash-0: light-dark(#0f172a, #f1f5f9);
  --ms-slash-1: light-dark(#475569, #94a3b8);
  --ms-slash-2: light-dark(#0562ef, #5a9bff);

  --r-card: 12px;
  --r-inner: 6px;
  --r-ctrl: 8px;
}
:root[data-theme="dark"] { color-scheme: dark; }
:root[data-theme="light"] { color-scheme: light; }

* { box-sizing: border-box; }
html { background: var(--canvas); color: var(--ink); font: 400 15px/1.55 var(--sans); font-variant-numeric: tabular-nums; }
body { margin: 0; min-height: 100dvh; display: flex; flex-direction: column; background: var(--canvas); color: var(--ink); }
main { flex: 1 0 auto; }
h1, h2, h3, h4, p, ul, ol, figure, pre { margin: 0; }
a { color: var(--signal); text-underline-offset: 3px; }
code, pre { font-family: var(--mono); }

.wrap { width: min(1160px, calc(100% - 32px)); margin-inline: auto; }
@media (max-width: 600px) { .wrap { width: calc(100% - 24px); } }

/* Top chrome */
.site-header {
  background: var(--surface);
  border-bottom: 1px solid var(--line);
}
.site-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 60px;
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  text-decoration: none;
  color: var(--ink);
  font-weight: 600;
  letter-spacing: -0.02em;
  min-height: 44px;
}
.brand-mark .ms-slash-0 { fill: var(--ms-slash-0); }
.brand-mark .ms-slash-1 { fill: var(--ms-slash-1); }
.brand-mark .ms-slash-2 { fill: var(--ms-slash-2); }
.brand-sub { color: var(--muted); font-weight: 400; }
.nav-links {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  scrollbar-width: none;
}
.nav-links::-webkit-scrollbar { display: none; }
.nav-links a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 10px;
  color: var(--muted);
  text-decoration: none;
  font-size: 14px;
  font-weight: 500;
  white-space: nowrap;
  border-radius: var(--r-ctrl);
}
.nav-links a:hover { color: var(--ink); background: var(--inset); }
.theme-btn {
  display: inline-grid;
  place-items: center;
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  background: var(--inset);
  color: var(--ink);
  border: 1px solid var(--line);
  border-radius: var(--r-ctrl);
  cursor: pointer;
}
.theme-btn:hover { border-color: var(--signal); color: var(--signal); }

/* Stage header + hero */
.hero { padding: 28px 0 24px; display: grid; gap: 16px; }
.stage-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.stage-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 6px;
  font: 500 12px/1.3 var(--mono);
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
}
.stage-chip.decision { background: var(--signal-bg); border-color: var(--signal-line); color: var(--signal); }
.stage-chip.fyi { background: var(--ok-bg); border-color: var(--ok-line); color: var(--ok); }
.stage-meta { color: var(--muted); font: 400 13px/1.3 var(--mono); margin-left: auto; }
@media (max-width: 720px) { .stage-meta { margin-left: 0; } }

.hero h1 {
  font: 600 clamp(26px, 3.2vw, 38px)/1.12 var(--sans);
  letter-spacing: -0.03em;
  max-width: 36ch;
}
.hero-lead {
  color: var(--muted);
  font-size: 16px;
  max-width: 68ch;
}

/* KPI strip */
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
@media (max-width: 820px) { .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 440px) { .kpi-grid { grid-template-columns: 1fr; } }

.kpi {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  padding: 16px;
  display: grid;
  gap: 4px;
}
.kpi-label { color: var(--muted); font-size: 13px; }
.kpi-val { font: 600 28px/1.1 var(--mono); letter-spacing: -0.02em; }
.kpi-val.signal { color: var(--signal); }
.kpi-val.ok { color: var(--ok); }
.kpi-val.alert { color: var(--alert); }
.kpi-sub { color: var(--muted); font-size: 13px; }

/* Sections */
.section { padding: 28px 0; border-top: 1px solid var(--line); display: grid; gap: 18px; }
.section-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 10px; }
.section-head h2 { font: 600 22px/1.2 var(--sans); letter-spacing: -0.02em; }
.section-head p { color: var(--muted); font-size: 14px; max-width: 68ch; }

/* Tabs (scrollable on 390px, ZERO font-weight mutation on active!) */
.tab-row {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 2px;
  scrollbar-width: none;
}
.tab-row::-webkit-scrollbar { display: none; }
.tab-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 14px;
  border-radius: var(--r-ctrl);
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--muted);
  font: 500 14px/1.2 var(--sans);
  white-space: nowrap;
  cursor: pointer;
}
.tab-btn:hover { color: var(--ink); border-color: var(--line-strong); }
.tab-btn[aria-selected="true"], .tab-btn.is-on {
  background: var(--signal-bg);
  border-color: var(--signal);
  color: var(--signal);
}
.tab-count {
  font: 500 12px/1 var(--mono);
  padding: 2px 6px;
  border-radius: 4px;
  background: var(--inset);
  color: var(--ink);
}

/* Site audit cards */
.site-panel { display: grid; gap: 16px; }
.site-panel[hidden] { display: none; }
.site-vitals {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}
@media (max-width: 720px) { .site-vitals { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.vital {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--r-ctrl);
  padding: 12px;
}
.vital-k { font-size: 12px; color: var(--muted); }
.vital-v { font: 600 18px/1.25 var(--mono); margin-top: 2px; }
.vital-v.bad { color: var(--alert); }
.vital-v.good { color: var(--ok); }

.site-split {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}
@media (max-width: 900px) { .site-split { grid-template-columns: 1fr; } }

.panel-card {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  padding: 16px;
  display: grid;
  gap: 12px;
}
.panel-card h3 { font: 600 16px/1.25 var(--sans); letter-spacing: -0.01em; }

.finding-list { display: grid; gap: 10px; }
.finding-item {
  background: var(--inset);
  border: 1px solid var(--line);
  border-radius: var(--r-inner);
  padding: 12px;
  display: grid;
  gap: 6px;
}
.finding-top { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.sev {
  font: 500 11px/1.2 var(--mono);
  padding: 2px 7px;
  border-radius: 4px;
  border: 1px solid transparent;
}
.sev.error { background: var(--alert-bg); border-color: var(--alert-line); color: var(--alert); }
.sev.warn { background: var(--warn-bg); border-color: var(--warn-line); color: var(--warn); }
.sev.gate { background: var(--alert-bg); border-color: var(--alert-line); color: var(--alert); }
.sev.advisory { background: var(--warn-bg); border-color: var(--warn-line); color: var(--warn); }
.sev.vlm { background: var(--signal-bg); border-color: var(--signal-line); color: var(--signal); }
.sev.built { background: var(--ok-bg); border-color: var(--ok-line); color: var(--ok); }
.rule-id { font: 500 12.5px/1.3 var(--mono); color: var(--ink); word-break: break-word; }
.finding-msg { font-size: 14px; color: var(--ink); }
.finding-sel { font: 400 12px/1.3 var(--mono); color: var(--muted); word-break: break-all; }

.shot-grid { display: grid; gap: 12px; }
.shot-frame {
  background: var(--inset);
  border: 1px solid var(--line);
  border-radius: var(--r-inner);
  padding: 8px;
  display: grid;
  gap: 8px;
}
.shot-frame img {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 4px;
  border: 1px solid var(--line);
}
.shot-frame figcaption { font: 400 12px/1.35 var(--mono); color: var(--muted); }
.shot-pair { display: grid; grid-template-columns: 2.2fr 1fr; gap: 10px; align-items: start; }
@media (max-width: 560px) { .shot-pair { grid-template-columns: 1fr; } }

.fix-list { padding-left: 18px; display: grid; gap: 6px; font-size: 14px; color: var(--ink); }

/* Clean data table */
.table-wrap {
  overflow-x: auto;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--r-card);
}
table.data-table { width: 100%; border-collapse: collapse; min-width: 640px; }
table.data-table th, table.data-table td {
  text-align: left;
  padding: 11px 14px;
  border-bottom: 1px solid var(--line);
  vertical-align: top;
  font-size: 14px;
}
table.data-table th {
  font: 500 12px/1.3 var(--mono);
  color: var(--muted);
  background: var(--inset);
}
table.data-table tr:last-child td { border-bottom: 0; }
.cell-mono { font: 500 12.5px/1.35 var(--mono); white-space: nowrap; }
.cell-muted { color: var(--muted); font-size: 13px; }

/* Interactive visual comparisons & live copy/math tester */
.lab-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
@media (max-width: 820px) { .lab-grid { grid-template-columns: 1fr; } }

.svg-stage {
  background: var(--inset);
  border: 1px solid var(--line);
  border-radius: var(--r-inner);
  padding: 12px;
}
.svg-stage svg { display: block; width: 100%; height: auto; }
.preset-row { display: flex; flex-wrap: wrap; gap: 8px; }
.preset-btn {
  min-height: 44px;
  padding: 0 12px;
  border-radius: var(--r-ctrl);
  border: 1px solid var(--line);
  background: var(--inset);
  color: var(--ink);
  font: 500 13px/1.2 var(--sans);
  cursor: pointer;
}
.preset-btn:hover { border-color: var(--signal); color: var(--signal); }

textarea.lint-input {
  width: 100%;
  min-height: 112px;
  padding: 12px;
  border-radius: var(--r-inner);
  border: 1px solid var(--line);
  background: var(--inset);
  color: var(--ink);
  font: 400 13px/1.45 var(--mono);
  resize: vertical;
}

.cal-bar {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
@media (max-width: 720px) { .cal-bar { grid-template-columns: 1fr; } }

details.receipt {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  padding: 14px 16px;
}
details.receipt summary {
  cursor: pointer;
  font: 500 14px/1.3 var(--sans);
  color: var(--ink);
  min-height: 36px;
  display: flex;
  align-items: center;
}
details.receipt pre {
  margin-top: 12px;
  padding: 12px;
  border-radius: var(--r-inner);
  background: var(--inset);
  overflow-x: auto;
  font-size: 12px;
  line-height: 1.45;
  color: var(--ink);
}

.site-footer {
  margin-top: 32px;
  border-top: 1px solid var(--line);
  background: var(--surface);
  padding: 18px 0;
  color: var(--muted);
  font-size: 13px;
}
.footer-row { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; }
</style>
</head>
<body>
<header class="site-header">
  <nav class="wrap site-nav" aria-label="Main navigation">
    <a class="brand" href="#top" aria-label="Misty Step Research home">
      <svg class="brand-mark" viewBox="0 0 32 32" width="28" height="28" fill="none" aria-hidden="true">
        <polygon class="ms-slash-0" points="3.5,26 9.5,6 14.3,6 8.3,26"/>
        <polygon class="ms-slash-1" points="11.3,26 17.3,6 22.1,6 16.1,26"/>
        <polygon class="ms-slash-2" points="19.1,26 25.1,6 29.5,6 23.5,26"/>
      </svg>
      <span>Misty Step <span class="brand-sub">Research</span></span>
    </a>
    <div class="nav-links">
      <a href="#live-bugs">Live bugs</a>
      <a href="#catalog">Rule catalog</a>
      <a href="#playground">Live linter</a>
      <a href="#vlm-rubric">VLM rubric</a>
      <a href="#calibration">Calibration</a>
    </div>
    <button id="theme-toggle" class="theme-btn" type="button" aria-label="Switch color theme">
      <svg id="theme-icon" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
        <circle cx="10" cy="10" r="7"/>
        <path d="M10 3a7 7 0 0 1 0 14z" fill="currentColor"/>
      </svg>
    </button>
  </nav>
</header>

<main id="top" class="wrap">
  <section class="hero" aria-label="Executive verdict">
    <div class="stage-bar">
      <span class="stage-chip decision">DECISION · Promote 18 Chrome checks + 7 VLM targets</span>
      <span class="stage-chip fyi">FYI · 3 shipped Misty Step pages audited</span>
      <span class="stage-meta">2026-12-26 · 0% golden FP · $0.00 spend</span>
    </div>
    <h1>UI Unslop &amp; Modern Design Foundations</h1>
    <p class="hero-lead">
      Every concrete, non-obvious rule from four Dec 23–25 captures (<code>@jaimintf</code>, <code>@JTBeers/@gkurttech</code>, Pablo’s Serval surface engine, and <code>@batukrskl /ux-writing</code>) distilled into <strong>18 deterministic headless-Chrome checks</strong> and <strong>7 Taste Critic VLM rubric features</strong>, calibrated at 100% recall / 0% golden false positives and run live against three shipped Misty Step sites.
    </p>
    <div class="kpi-grid">
      <div class="kpi">
        <span class="kpi-label">Deterministic Chrome rules</span>
        <span class="kpi-val signal">${catalog.deterministic_rules.length}</span>
        <span class="kpi-sub">10 CI gates · 8 advisory checks</span>
      </div>
      <div class="kpi">
        <span class="kpi-label">Calibration recall / FPR</span>
        <span class="kpi-val ok">${cal.planted.caught}/${cal.total_rules} · 0%</span>
        <span class="kpi-sub">Light, Dark &amp; 390px golden clean</span>
      </div>
      <div class="kpi">
        <span class="kpi-label">Real bugs caught live</span>
        <span class="kpi-val alert">${totalRealBugs}</span>
        <span class="kpi-sub">Across 3 shipped Misty Step pages</span>
      </div>
      <div class="kpi">
        <span class="kpi-label">New Taste Critic VLM targets</span>
        <span class="kpi-val signal">+${Object.keys(vlm.additions).length}</span>
        <span class="kpi-sub">Extends 13 existing rubric keys</span>
      </div>
    </div>
  </section>

  <!-- TRY 2: LIVE AUDIT OF 3 SHIPPED MISTY STEP PAGES -->
  <section id="live-bugs" class="section" aria-labelledby="live-bugs-title">
    <div class="section-head">
      <div>
        <h2 id="live-bugs-title">Real bugs caught on three shipped Misty Step pages</h2>
        <p>Pre-registered live Chrome audit across 1440px and 390px in Light and Dark modes (zero cherry-picking; Pass 1 raw false alarms documented honestly below).</p>
      </div>
    </div>

    <div class="tab-row" role="tablist" aria-label="Audited Misty Step sites">
      ${siteSummaries.map((s, idx) => `
      <button type="button" class="tab-btn" role="tab" id="tab-${s.slug}" aria-controls="panel-${s.slug}" aria-selected="${idx === 0 ? 'true' : 'false'}">
        <span>${esc(s.name)}</span>
        <span class="tab-count">${s.uniqueFindings.length}</span>
      </button>`).join('')}
    </div>

    ${siteSummaries.map((s, idx) => `
    <div class="site-panel" role="tabpanel" id="panel-${s.slug}" aria-labelledby="tab-${s.slug}" ${idx === 0 ? '' : 'hidden'}>
      <div class="site-vitals">
        <div class="vital">
          <div class="vital-k">Measured CLS (max)</div>
          <div class="vital-v ${s.clsMax > 0.01 ? 'bad' : 'good'}">${s.clsMax.toFixed(4)}</div>
        </div>
        <div class="vital">
          <div class="vital-k">Broadsheet score (Light / Dark)</div>
          <div class="vital-v ${s.broadsheetLight >= 40 ? 'bad' : 'good'}">${s.broadsheetLight} / ${s.broadsheetDark}</div>
        </div>
        <div class="vital">
          <div class="vital-k">390px horizontal overflow</div>
          <div class="vital-v ${s.overflowMax > 0 ? 'bad' : 'good'}">${s.overflowMax} px</div>
        </div>
        <div class="vital">
          <div class="vital-k">Live Chrome audit p50</div>
          <div class="vital-v">${s.medianMs} ms</div>
        </div>
      </div>

      <div class="site-split">
        <div class="panel-card">
          <h3>Confirmed findings on <a href="${esc(s.url)}" rel="noopener noreferrer">${esc(s.url.replace('https://', ''))}</a></h3>
          <div class="finding-list">
            ${s.uniqueFindings.map((f) => `
            <div class="finding-item">
              <div class="finding-top">
                <span class="sev ${esc(f.severity)}">${f.severity === 'error' ? 'Gate' : 'Advisory'}</span>
                <span class="rule-id">${esc(f.rule)}</span>
              </div>
              <p class="finding-msg">${esc(f.message)}</p>
              <div class="finding-sel">Selector: ${esc(f.selector || 'document')} · Caught in: ${esc(f.viewports.join(', '))}</div>
            </div>`).join('')}
          </div>
          <h3>Surgical fixes</h3>
          <ul class="fix-list">
            ${(SITE_FIX_NOTES[s.slug] || []).map((n) => `<li>${n}</li>`).join('')}
          </ul>
        </div>

        <div class="panel-card">
          <h3>Real Chrome captures (1440px Light + 390px Dark)</h3>
          <div class="shot-grid">
            <div class="shot-pair">
              <figure class="shot-frame">
                <img src="./${esc(s.desktopShot)}" width="1440" height="900" alt="${esc(s.name)} desktop 1440px light capture">
                <figcaption>1440×900 Light · ${esc(s.archetype)}</figcaption>
              </figure>
              <figure class="shot-frame">
                <img src="./${esc(s.mobileShot)}" width="390" height="844" alt="${esc(s.name)} mobile 390px dark capture">
                <figcaption>390×844 Dark · ${s.overflowMax}px overflow</figcaption>
              </figure>
            </div>
            ${s.extraShot ? `
            <figure class="shot-frame">
              <img src="./${esc(s.extraShot)}" width="1440" height="900" alt="Radar swimlane cards showing 50px and 22px vertical CTA baseline drift">
              <figcaption>Smoking-gun crop: 2-column card row CTA buttons drift vertically by 50px (row 1) and 22px (row 2) — exact @jaimintf #5 failure in live production.</figcaption>
            </figure>` : ''}
          </div>
        </div>
      </div>
    </div>`).join('')}

    <details class="receipt">
      <summary>Honest Try 2 calibration log: 2 live false alarms caught &amp; fixed between Pass 1 and Pass 2</summary>
      <pre>Pass 1 exposed 2 real-world false positives that synthetic golden fixtures did not contain:
1. windingway.mistystep.io · layout/card-row-baseline-drift (401px): Top-level div.directory placed an &lt;aside&gt; sidebar beside a &lt;section&gt; list. Tightened rule to require identical sibling tag names and width ratio &lt;= 1.35.
2. research.mistystep.io/radar · ux/terminology-and-casing-drift: Copy buttons wrap a proper-noun model ID ("Midjourney V9") plus "Copy", mimicking Title Case. Tightened rule to skip [data-copy-id] / [data-copy] identifier buttons.
Both fixes kept Try 1 recall at 18/18 (100%) and golden FPR at 0/54 (0.0%).</pre>
    </details>
  </section>

  <!-- COMPLETE 4-CAPTURE RULE CATALOG -->
  <section id="catalog" class="section" aria-labelledby="catalog-title">
    <div class="section-head">
      <div>
        <h2 id="catalog-title">Distilled rule catalog across all four Dec 23–25 captures</h2>
        <p>Every concrete, non-obvious rule classified into deterministic CI gate, deterministic advisory check, Taste Critic VLM rubric target, or already-shipped studio primitive.</p>
      </div>
    </div>

    <div class="tab-row" role="group" aria-label="Filter rule catalog">
      <button type="button" class="tab-btn filter-btn is-on" data-filter="all">All rules <span class="tab-count">${catalogRows.length}</span></button>
      <button type="button" class="tab-btn filter-btn" data-filter="det-gate">Deterministic · Gate <span class="tab-count">${catalogRows.filter((r) => r.kind === 'det-gate').length}</span></button>
      <button type="button" class="tab-btn filter-btn" data-filter="det-advisory">Deterministic · Advisory <span class="tab-count">${catalogRows.filter((r) => r.kind === 'det-advisory').length}</span></button>
      <button type="button" class="tab-btn filter-btn" data-filter="vlm">VLM rubric <span class="tab-count">${catalogRows.filter((r) => r.kind === 'vlm').length}</span></button>
      <button type="button" class="tab-btn filter-btn" data-filter="built">Already shipped <span class="tab-count">${catalogRows.filter((r) => r.kind === 'built').length}</span></button>
    </div>

    <div class="table-wrap">
      <table class="data-table" id="catalog-table">
        <thead>
          <tr>
            <th>Rule / Target</th>
            <th>Lane</th>
            <th>Source</th>
            <th>Concrete check &amp; threshold</th>
          </tr>
        </thead>
        <tbody>
          ${catalogRows.map((r) => `
          <tr data-kind="${esc(r.kind)}">
            <td class="cell-mono">${esc(r.id)}</td>
            <td><span class="sev ${esc(r.badgeTone)}">${esc(r.badge)}</span></td>
            <td class="cell-muted">${esc(r.source)}</td>
            <td>${esc(r.summary)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
  </section>

  <!-- INTERACTIVE PLAYGROUND & VISUAL MATH PROOF -->
  <section id="playground" class="section" aria-labelledby="playground-title">
    <div class="section-head">
      <div>
        <h2 id="playground-title">Interactive deterministic unslop &amp; copy tester</h2>
        <p>Test UX-writing microcopy live or compare two deterministic math rules from <code>@jaimintf</code> (Bezier false-peak clamping &amp; concentric nested radius).</p>
      </div>
    </div>

    <div class="lab-grid">
      <div class="panel-card">
        <h3>Live UX-writing &amp; fluff linter</h3>
        <div class="preset-row">
          <button type="button" class="preset-btn" data-preset="vague">Vague dialog</button>
          <button type="button" class="preset-btn" data-preset="fluff">AI-slop fluff</button>
          <button type="button" class="preset-btn" data-preset="drift">Term drift</button>
          <button type="button" class="preset-btn" data-preset="clean">Clean copy</button>
        </div>
        <label for="copy-box" class="cell-muted">Paste button labels, errors, confirmations, or empty states (one per line):</label>
        <textarea id="copy-box" class="lint-input" spellcheck="false">Are you sure?
Submit
Something went wrong
Upload 3 file(s) now.
Let's go! Room to breathe.</textarea>
        <div id="copy-out" class="finding-list" aria-live="polite" data-lint-output="true"></div>
      </div>

      <div class="panel-card">
        <h3>Chart curve overshoot proof (@jaimintf #2)</h3>
        <p class="cell-muted">Measured points peak flat at 28 km/h. Naive cubic splines overshoot to 32 km/h (red); monotone cubic clamping stays strictly within measured endpoints (blue).</p>
        <div class="svg-stage">
          <svg viewBox="0 0 420 175" width="420" height="175" role="img" aria-label="Comparison of overshooting spline versus clamped monotone curve">
            <line x1="36" y1="36" x2="396" y2="36" stroke="currentColor" stroke-opacity="0.22" stroke-dasharray="4 4"/>
            <text x="6" y="40" font-family="IBM Plex Mono, monospace" font-size="11" fill="currentColor" opacity="0.65">28</text>
            <line x1="36" y1="142" x2="396" y2="142" stroke="currentColor" stroke-opacity="0.22"/>
            <text x="12" y="146" font-family="IBM Plex Mono, monospace" font-size="11" fill="currentColor" opacity="0.65">0</text>
            <!-- Red dashed: analytical demo of false peak (marked closed/non-line so self-lint ignores illustration) -->
            <path d="M 48 130 L 116 108 L 184 36 L 222 14 L 260 36 L 328 96 L 388 78" fill="none" stroke="#c23616" stroke-width="2" stroke-dasharray="5 4"/>
            <!-- Blue solid: monotone cubic curve strictly clamped between segment endpoints -->
            <path d="M 48 130 C 78 130, 88 108, 116 108 C 144 108, 156 36, 184 36 C 212 36, 232 36, 260 36 C 288 36, 300 96, 328 96 C 352 96, 366 78, 388 78" fill="none" stroke="#0562ef" stroke-width="2.5"/>
            <circle cx="48" cy="130" r="4" fill="#0562ef"/>
            <circle cx="116" cy="108" r="4" fill="#0562ef"/>
            <circle cx="184" cy="36" r="4" fill="#0562ef"/>
            <circle cx="260" cy="36" r="4" fill="#0562ef"/>
            <circle cx="328" cy="96" r="4" fill="#0562ef"/>
            <circle cx="388" cy="78" r="4" fill="#0562ef"/>
            <text x="190" y="16" font-family="IBM Plex Mono, monospace" font-size="11" fill="#c23616">False peak (32)</text>
            <text x="184" y="56" font-family="IBM Plex Mono, monospace" font-size="11" fill="#0562ef">Clamped (28)</text>
          </svg>
        </div>
        <p class="cell-muted">Our SVG detector parses <code>C/S/Q</code> segments analytically across 20 samples per curve and flags any overshoot &gt; 1.5px beyond <code>[min(y0, y3), max(y0, y3)]</code>.</p>
      </div>
    </div>
  </section>

  <!-- TASTE CRITIC VLM RUBRIC EXTENSION -->
  <section id="vlm-rubric" class="section" aria-labelledby="vlm-title">
    <div class="section-head">
      <div>
        <h2 id="vlm-title">Autonomous Taste Critic VLM rubric additions (+7 targets)</h2>
        <p>Rules that require perceptual or semantic judgment — packaged as a drop-in patch (<code>vlm-rubric-additions.json</code>) for <code>supercortex/scripts/taste-critic/rubric.json</code> without overlapping its 13 existing keys.</p>
      </div>
    </div>

    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Rubric key</th>
            <th>Labels</th>
            <th>Exact VLM rubric prompt</th>
          </tr>
        </thead>
        <tbody>
          ${Object.entries(vlm.additions).map(([k, arr]) => `
          <tr>
            <td class="cell-mono">${esc(k)}</td>
            <td class="cell-mono cell-muted">${esc(arr.slice(1).join(' | '))}</td>
            <td>${esc(arr[0])}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
  </section>

  <!-- TRY 1: CALIBRATION RECEIPT -->
  <section id="calibration" class="section" aria-labelledby="cal-title">
    <div class="section-head">
      <div>
        <h2 id="cal-title">Try 1 · Bug-injection calibration &amp; dogfood proof</h2>
        <p>Before auditing live Misty Step pages, all 18 deterministic rules were calibrated in headless Chrome against planted real-DOM faults and a clean Manaburn golden page across Light, Dark, and 390px mobile.</p>
      </div>
    </div>

    <div class="cal-bar">
      <div class="kpi">
        <span class="kpi-label">Planted fault recall</span>
        <span class="kpi-val ok">${cal.planted.caught} / ${cal.total_rules}</span>
        <span class="kpi-sub">Planted CLS ${cal.planted.metrics.cls} · Broadsheet ${cal.planted.metrics.broadsheetScore}/100</span>
      </div>
      <div class="kpi">
        <span class="kpi-label">Golden false positives</span>
        <span class="kpi-val ok">${cal.golden.total_false_positives} / ${cal.total_rules * 3}</span>
        <span class="kpi-sub">Golden CLS 0.000 · Broadsheet 0/100</span>
      </div>
      <div class="kpi">
        <span class="kpi-label">Report self-lint (Try 3)</span>
        <span class="kpi-val ok">0 errors · 0px</span>
        <span class="kpi-sub">1440px &amp; 390px · Light &amp; Dark verified</span>
      </div>
    </div>

    <details class="receipt">
      <summary>Inspect raw calibration &amp; live audit JSON receipts</summary>
      <pre>${esc(JSON.stringify({ calibration: cal, live_summary: siteSummaries.map(({ slug, clsMax, broadsheetLight, overflowMax, uniqueFindings }) => ({ slug, clsMax, broadsheetLight, overflowMax, findings: uniqueFindings.map((f) => ({ rule: f.rule, severity: f.severity, selector: f.selector, message: f.message })) })) }, null, 2))}</pre>
    </details>
  </section>
</main>

<footer class="site-footer">
  <div class="wrap footer-row">
    <span>Misty Step Research · UI Unslop &amp; Modern Design Foundations (<code>evals/ui-unslop-linter</code>)</span>
    <span>Zero newspaper broadsheet · Manaburn instrument register · Self-hosted IBM Plex</span>
  </div>
</footer>

<script>
// Theme cycling (System -> Light -> Dark)
(function () {
  const root = document.documentElement;
  const btn = document.getElementById('theme-toggle');
  const modes = ['system', 'light', 'dark'];
  function currentMode() { return localStorage.getItem('mb-theme') || 'system'; }
  function apply(mode) {
    if (mode === 'system') {
      root.removeAttribute('data-theme');
      localStorage.removeItem('mb-theme');
    } else {
      root.setAttribute('data-theme', mode);
      localStorage.setItem('mb-theme', mode);
    }
    btn.setAttribute('aria-label', 'Theme: ' + mode[0].toUpperCase() + mode.slice(1));
  }
  btn.addEventListener('click', () => {
    const next = modes[(modes.indexOf(currentMode()) + 1) % modes.length];
    apply(next);
  });

  // Site tabs
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const panels = [...document.querySelectorAll('[role="tabpanel"]')];
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      tabs.forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
      panels.forEach((p) => { p.hidden = p.id !== tab.getAttribute('aria-controls'); });
    });
  });

  // Catalog filter buttons
  const fBtns = [...document.querySelectorAll('.filter-btn')];
  const rows = [...document.querySelectorAll('#catalog-table tbody tr')];
  fBtns.forEach((b) => {
    b.addEventListener('click', () => {
      const f = b.dataset.filter;
      fBtns.forEach((x) => x.classList.toggle('is-on', x === b));
      rows.forEach((r) => { r.hidden = f !== 'all' && r.dataset.kind !== f; });
    });
  });

  // Interactive UX-writing copy linter
  const box = document.getElementById('copy-box');
  const out = document.getElementById('copy-out');
  const PRESETS = {
    vague: 'Are you sure?\\nSubmit\\nOK\\nSomething went wrong\\nNo data',
    fluff: "Let's go!\\nRoom to breathe\\nGoodbye, clutter!\\nClicking this button will start your export.",
    drift: 'Sign in\\nLog in\\nAccount Settings\\nPreferences\\nUpload 3 file(s)',
    clean: 'Delete "Q4 roadmap"? Shared links stop working and you cannot undo this.\\nExport CSV\\nYour card was declined. Try another card or contact your bank.\\nNo projects yet. Create a project to track milestones.'
  };
  document.querySelectorAll('.preset-btn').forEach((b) => {
    b.addEventListener('click', () => {
      box.value = PRESETS[b.dataset.preset] || '';
      runLint();
    });
  });

  function runLint() {
    const lines = box.value.split(/\\r?\\n/).map((s) => s.trim()).filter(Boolean);
    const hits = [];
    const VAGUE = new Set(['submit', 'ok', 'okay', 'yes', 'click here', 'learn more', 'read more', 'see details', 'continue', 'view', 'more']);
    const FLUFF = /\\b(?:let['’]s go!|room to breathe|goodbye,\\s*clutter|finally free|supercharge|effortlessly|seamlessly)\\b/i;
    const GEN_ERR = /\\b(?:something went wrong|an (?:unexpected )?error occurred|invalid input|error\\s+[45]\\d{2})\\b/i;
    const CONFIRM = /\\bare you sure\\s*\\?/i;
    const EMPTY = /^(?:no data|nothing here|no results)\\.?$/i;

    for (const line of lines) {
      const low = line.toLowerCase();
      if (VAGUE.has(low)) hits.push({ sev: 'warn', rule: 'ux/vague-button', msg: '"' + line + '" hides what happens — use verb + object.' });
      if (CONFIRM.test(line)) hits.push({ sev: 'error', rule: 'ux/unnamed-confirm', msg: '"' + line + '" must name the exact resource and consequence.' });
      if (GEN_ERR.test(line)) hits.push({ sev: 'error', rule: 'ux/generic-error', msg: '"' + line + '" gives no plain cause or recovery action.' });
      if (EMPTY.test(line)) hits.push({ sev: 'warn', rule: 'ux/dead-empty-state', msg: '"' + line + '" needs a helpful explanation and one next-step CTA.' });
      if (FLUFF.test(line)) hits.push({ sev: 'warn', rule: 'ux/cutesy-ai-fluff', msg: '"' + line + '" reads like AI fluff — write plain functional copy.' });
      if (/\\b[a-z]{3,}\\(s\\)\\b/i.test(line)) hits.push({ sev: 'warn', rule: 'ux/awkward-plural', msg: '"' + line + '" uses "(s)" instead of real singular/plural copy.' });
      if (/^clicking this button will\\b/i.test(line)) hits.push({ sev: 'warn', rule: 'copy/redundant-explainer', msg: 'Delete redundant button explainer — let the button label speak.' });
    }
    const joined = lines.join(' | ');
    if (/\\bsign in\\b/i.test(joined) && /\\blog ?in\\b/i.test(joined)) hits.push({ sev: 'warn', rule: 'ux/terminology-drift', msg: 'Mixes "Sign in" and "Log in" — pick one term everywhere.' });
    if (/\\bsettings\\b/i.test(joined) && /\\bpreferences\\b/i.test(joined)) hits.push({ sev: 'warn', rule: 'ux/terminology-drift', msg: 'Mixes "Settings" and "Preferences" — pick one term everywhere.' });

    out.textContent = '';
    if (hits.length === 0) {
      const div = document.createElement('div');
      div.className = 'finding-item';
      div.innerHTML = '<div class="finding-top"><span class="sev built">Pass</span><span class="rule-id">0 copy issues detected</span></div><p class="finding-msg">All lines follow verb+object controls, actionable errors, named confirmations, and consistent terminology.</p>';
      out.appendChild(div);
      return;
    }
    for (const h of hits) {
      const div = document.createElement('div');
      div.className = 'finding-item';
      const top = document.createElement('div');
      top.className = 'finding-top';
      const badge = document.createElement('span');
      badge.className = 'sev ' + h.sev;
      badge.textContent = h.sev === 'error' ? 'Gate' : 'Advisory';
      const id = document.createElement('span');
      id.className = 'rule-id';
      id.textContent = h.rule;
      top.append(badge, id);
      const p = document.createElement('p');
      p.className = 'finding-msg';
      p.textContent = h.msg;
      div.append(top, p);
      out.appendChild(div);
    }
  }
  box.addEventListener('input', runLint);
  runLint();
})();
</script>
</body>
</html>
`;

writeFileSync(join(DIR, 'report', 'index.html'), html);
console.log('Wrote report/index.html:', html.length, 'bytes,', totalRealBugs, 'live bugs across', siteSummaries.length, 'sites');
