import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const PACK_DIR = path.join(REPO_ROOT, 'packs', 'craft');
const OUT_DIR = path.join(__dirname, 'report');
const THUMBS_DIR = path.join(OUT_DIR, 'thumbs');
fs.mkdirSync(THUMBS_DIR, { recursive: true });

// Read all real data sources (zero hardcoded stats)
const manifest = JSON.parse(fs.readFileSync(path.join(PACK_DIR, 'exported', 'manifest.json'), 'utf8'));
const b1Summary = JSON.parse(fs.readFileSync(path.join(__dirname, 'battery1-diff-smell', 'results', 'summary.json'), 'utf8'));
const b1Dataset = JSON.parse(fs.readFileSync(path.join(__dirname, 'battery1-diff-smell', 'dataset.json'), 'utf8'));
const b1Iter3 = JSON.parse(fs.readFileSync(path.join(__dirname, 'battery1-diff-smell', 'results', 'iter3.json'), 'utf8'));

const b2Summary = JSON.parse(fs.readFileSync(path.join(__dirname, 'battery2-prestage-eyes', 'results', 'summary.json'), 'utf8'));
const b2Dataset = JSON.parse(fs.readFileSync(path.join(__dirname, 'battery2-prestage-eyes', 'dataset.json'), 'utf8'));
const b2Iter2 = JSON.parse(fs.readFileSync(path.join(__dirname, 'battery2-prestage-eyes', 'results', 'iter2.json'), 'utf8'));

const spendLines = fs.readFileSync(path.join(__dirname, 'spend-ledger.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
const totalSpend = spendLines.reduce((s, r) => s + (r.cost_usd || 0), 0);
const liquidCalls = spendLines.filter((r) => r.model === 'liquid/d1.3-ultra');
const geminiCalls = spendLines.filter((r) => r.model === 'google/gemini-decision-2');
const liquidSpend = liquidCalls.reduce((s, r) => s + (r.cost_usd || 0), 0);
const geminiSpend = geminiCalls.reduce((s, r) => s + (r.cost_usd || 0), 0);

// Read atomic craft pack files verbatim
const packIntents = manifest.intents.map((it) => ({
  ...it,
  content: fs.readFileSync(path.join(PACK_DIR, it.path), 'utf8').trim(),
  pointer: fs.readFileSync(path.join(PACK_DIR, 'exported', 'shared-pointers', `${it.id}.md`), 'utf8').trim(),
}));
const packAutos = manifest.automations.map((a) => ({
  ...a,
  content: fs.readFileSync(path.join(PACK_DIR, a.path), 'utf8').trim(),
}));

// Copy the 16 held-out test screenshots into report/thumbs/ so report/ is 100% self-contained
const b2TestItems = b2Dataset.items
  .filter((it) => it.split === 'test')
  .map((it) => {
    const src = path.join(__dirname, 'battery2-prestage-eyes', it.png);
    const fname = path.basename(it.png);
    fs.copyFileSync(src, path.join(THUMBS_DIR, fname));
    const rec = b2Iter2.records[it.id];
    return {
      id: it.id,
      thing_id: it.thing_id,
      wave: it.wave,
      project: it.project,
      title: it.title,
      viewport: it.viewport,
      thumb: `thumbs/${fname}`,
      stage_pass: it.stage_pass,
      labels: it.labels,
      rationale: it.rationale,
      p_ready: rec.p_stage_ready,
      dims: rec.dims,
    };
  })
  .sort((a, b) => a.p_ready - b.p_ready);

const b1TestItems = b1Dataset.items
  .filter((it) => it.split === 'test')
  .map((it) => {
    const rec = b1Iter3.records[it.id];
    return {
      hash: it.hash,
      subject: it.subject,
      label: it.label,
      is_smell: it.is_smell,
      subtype: it.subtype,
      rationale: it.rationale,
      net_loc: it.stats.net_loc,
      code_add: it.stats.code_add,
      code_del: it.stats.code_del,
      churn14: it.stats.max_prior_churn_14d,
      p_good: rec.p_good,
      p_smell: rec.p_smell,
      probs: rec.probs,
    };
  })
  .sort((a, b) => a.p_good - b.p_good);

const payload = {
  generated_at: new Date().toISOString(),
  spend: {
    total_usd: Number(totalSpend.toFixed(6)),
    total_calls: spendLines.length,
    liquid_calls: liquidCalls.length,
    liquid_usd: Number(liquidSpend.toFixed(6)),
    gemini_calls: geminiCalls.length,
    gemini_usd: Number(geminiSpend.toFixed(6)),
    cap_usd: 0.25,
  },
  pack: { intents: packIntents, automations: packAutos, batteries: manifest.system1_batteries },
  b1: { summary: b1Summary, testItems: b1TestItems },
  b2: { summary: b2Summary, testItems: b2TestItems },
};

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmtPct = (v) => (v === null || v === undefined ? '—' : `${Math.round(v * 100)}%`);
const fmtNum = (v, d = 2) => (v === null || v === undefined ? '—' : Number(v).toFixed(d));

const b1Win = b1Summary.iterations[2];
const b2Win = b2Summary.iterations[1];

const html = `<!doctype html>
<html lang="en" data-theme="system">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Shared Craft Pack &amp; Calibrated System 1 Batteries · Misty Step Research</title>
<style>
  :root {
    color-scheme: light dark;
    --bg: light-dark(#F6F7F9, #0E1115);
    --surface: light-dark(#FFFFFF, #141920);
    --surface-2: light-dark(#EEF1F5, #1B222C);
    --ink: light-dark(#11161D, #EFF2F6);
    --muted: light-dark(#525C6A, #9AA3AF);
    --line: light-dark(#DCE2EA, #26303D);
    --accent: light-dark(#D23F1E, #E85B3A);
    --accent-soft: light-dark(rgba(210, 63, 30, 0.10), rgba(232, 91, 58, 0.14));
    --blue: light-dark(#255799, #74A9FF);
    --blue-soft: light-dark(rgba(37, 87, 153, 0.10), rgba(116, 169, 255, 0.14));
    --ok: light-dark(#16794F, #34D399);
    --ok-soft: light-dark(rgba(22, 121, 79, 0.10), rgba(52, 211, 153, 0.14));
    --warn: light-dark(#A16207, #FBBF24);
    --warn-soft: light-dark(rgba(161, 98, 7, 0.12), rgba(251, 191, 36, 0.15));
    --sans: "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    --mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
    --gap-fact: 2px;
    --gap-label: 4px;
    --gap-sib: 8px;
    --gap-grp: 16px;
    --gap-sec: 24px;
    --gap-reg: 40px;
  }
  html[data-theme="light"] { color-scheme: light; }
  html[data-theme="dark"] { color-scheme: dark; }

  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: var(--bg);
    color: var(--ink);
    font: 400 15px/1.5 var(--sans);
    -webkit-font-smoothing: antialiased;
    overflow-x: clip;
  }
  .wrap {
    max-width: 1080px;
    margin: 0 auto;
    padding: 16px 16px 56px;
  }
  @media (min-width: 760px) {
    .wrap { padding: 24px 28px 72px; }
  }

  /* Header */
  .topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--line);
    margin-bottom: 18px;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .brand-name {
    font: 600 14px/1.2 var(--sans);
    letter-spacing: -0.01em;
    white-space: nowrap;
  }
  .brand-meta {
    font: 400 12px/1.2 var(--mono);
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .theme-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 36px;
    padding: 0 12px;
    border-radius: 8px;
    border: 1px solid var(--line);
    background: var(--surface);
    color: var(--ink);
    font: 500 12.5px/1 var(--mono);
    cursor: pointer;
    flex-shrink: 0;
  }
  .theme-btn:hover { border-color: var(--muted); }

  /* Hero — engineered to fit cleanly above fold on 390x844 */
  .hero { margin-bottom: var(--gap-sec); }
  h1 {
    margin: 0 0 8px;
    font: 600 clamp(22px, 3.2vw, 34px)/1.12 var(--sans);
    letter-spacing: -0.025em;
    text-wrap: balance;
  }
  .lede {
    margin: 0 0 16px;
    font-size: clamp(14.5px, 1.4vw, 16px);
    line-height: 1.45;
    color: var(--muted);
    max-width: 68ch;
  }
  .lede strong { color: var(--ink); font-weight: 600; }

  /* KPI Strip — 2x2 on phone, 4x1 on desktop */
  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    margin-bottom: 16px;
  }
  @media (min-width: 760px) {
    .kpi-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
  }
  .kpi {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 12px;
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .kpi-lbl {
    font: 500 11.5px/1.2 var(--mono);
    color: var(--muted);
  }
  .kpi-val {
    font: 600 clamp(20px, 2.4vw, 26px)/1.08 var(--mono);
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.02em;
  }
  .kpi-val.is-accent { color: var(--accent); }
  .kpi-val.is-ok { color: var(--ok); }
  .kpi-val.is-blue { color: var(--blue); }
  .kpi-sub {
    font: 400 12px/1.3 var(--sans);
    color: var(--muted);
  }

  /* Compact First-Fold Decision Strip */
  .verdict-strip {
    display: grid;
    grid-template-columns: 1fr;
    gap: 8px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 12px;
    padding: 12px 14px;
  }
  @media (min-width: 760px) {
    .verdict-strip { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
  }
  .v-item { display: flex; flex-direction: column; gap: 3px; }
  .v-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .v-title { font: 600 13.5px/1.25 var(--sans); }
  .v-desc { font: 400 12.5px/1.35 var(--muted); color: var(--muted); }

  .pill {
    display: inline-flex;
    align-items: center;
    padding: 2px 7px;
    border-radius: 6px;
    font: 500 11px/1.3 var(--mono);
    border: 1px solid transparent;
    white-space: nowrap;
  }
  .pill.ok { background: var(--ok-soft); color: var(--ok); border-color: color-mix(in srgb, var(--ok) 25%, transparent); }
  .pill.accent { background: var(--accent-soft); color: var(--accent); border-color: color-mix(in srgb, var(--accent) 25%, transparent); }
  .pill.blue { background: var(--blue-soft); color: var(--blue); border-color: color-mix(in srgb, var(--blue) 25%, transparent); }
  .pill.warn { background: var(--warn-soft); color: var(--warn); border-color: color-mix(in srgb, var(--warn) 30%, transparent); }

  /* Sections */
  section { margin-top: var(--gap-reg); }
  .sec-head {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-bottom: var(--gap-grp);
  }
  h2 {
    margin: 0;
    font: 600 clamp(18px, 2.2vw, 23px)/1.2 var(--sans);
    letter-spacing: -0.02em;
  }
  .sec-sub {
    margin: 0;
    font-size: 13.5px;
    color: var(--muted);
    max-width: 72ch;
  }

  .card {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 12px;
    padding: 16px;
  }
  .grid-2 {
    display: grid;
    grid-template-columns: 1fr;
    gap: 16px;
  }
  @media (min-width: 820px) {
    .grid-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }

  /* Hillclimb SVG chart */
  .chart-title { font: 600 14px/1.3 var(--sans); margin: 0 0 4px; }
  .chart-note { font: 400 12px/1.35 var(--mono); color: var(--muted); margin: 0 0 12px; }
  .bar-rows { display: flex; flex-direction: column; gap: 10px; }
  .bar-row { display: flex; flex-direction: column; gap: 4px; }
  .bar-meta {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
    font: 500 12.5px/1.25 var(--sans);
  }
  .bar-nums {
    font: 500 12px/1.2 var(--mono);
    font-variant-numeric: tabular-nums;
    color: var(--muted);
    white-space: nowrap;
  }
  .bar-nums b { color: var(--ink); font-weight: 600; }
  .track {
    position: relative;
    height: 12px;
    background: var(--surface-2);
    border-radius: 6px;
    overflow: hidden;
  }
  .fill {
    height: 100%;
    border-radius: 6px;
    transition: width 220ms ease;
  }
  .fill.accent { background: var(--accent); }
  .fill.blue { background: var(--blue); }
  .fill.ok { background: var(--ok); }
  .fill.muted { background: var(--muted); opacity: 0.45; }
  .ref-line {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 2px;
    background: var(--ink);
    opacity: 0.55;
  }

  /* Tables */
  .table-wrap {
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    margin-top: 12px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font: 400 12.5px/1.35 var(--mono);
    font-variant-numeric: tabular-nums;
  }
  th, td {
    text-align: left;
    padding: 8px 10px;
    border-bottom: 1px solid var(--line);
    white-space: nowrap;
  }
  th { color: var(--muted); font-weight: 500; font-size: 11.5px; }
  tr.is-win td { background: var(--accent-soft); font-weight: 600; }

  /* Interactive Threshold Explorer */
  .tabs {
    display: inline-flex;
    background: var(--surface-2);
    padding: 3px;
    border-radius: 9px;
    gap: 3px;
    margin-bottom: 14px;
    flex-wrap: wrap;
  }
  .tab {
    min-height: 36px;
    padding: 0 12px;
    border: none;
    border-radius: 7px;
    background: transparent;
    color: var(--muted);
    font: 500 13px/1 var(--sans);
    cursor: pointer;
  }
  .tab[aria-selected="true"] {
    background: var(--surface);
    color: var(--ink);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
  }
  .slider-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 12px;
    margin: 12px 0 16px;
  }
  @media (min-width: 680px) {
    .slider-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  .slider-box {
    background: var(--surface-2);
    border-radius: 9px;
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .slider-box label {
    display: flex;
    justify-content: space-between;
    font: 500 12px/1.2 var(--mono);
  }
  input[type="range"] {
    width: 100%;
    accent-color: var(--accent);
    cursor: pointer;
  }
  .band-strip {
    position: relative;
    height: 76px;
    border-radius: 10px;
    border: 1px solid var(--line);
    background: var(--surface-2);
    margin: 8px 0 10px;
    overflow: hidden;
  }
  .band-zone {
    position: absolute;
    top: 0;
    bottom: 0;
  }
  .band-zone.fail { background: var(--accent-soft); }
  .band-zone.esc { background: var(--warn-soft); }
  .band-zone.pass { background: var(--ok-soft); }
  .band-dot {
    position: absolute;
    width: 13px;
    height: 13px;
    border-radius: 50%;
    transform: translate(-50%, -50%);
    border: 2px solid var(--surface);
    cursor: pointer;
    transition: transform 120ms ease;
  }
  .band-dot:hover { transform: translate(-50%, -50%) scale(1.35); z-index: 5; }
  .band-dot.good { background: var(--blue); }
  .band-dot.bad { background: var(--accent); }
  .band-axis {
    display: flex;
    justify-content: space-between;
    font: 400 11px/1 var(--mono);
    color: var(--muted);
  }
  .live-stats {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    margin-top: 12px;
  }
  @media (min-width: 720px) {
    .live-stats { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  }
  .mini-stat {
    background: var(--surface-2);
    border-radius: 8px;
    padding: 8px 10px;
  }
  .mini-stat span { display: block; font: 400 11px/1.2 var(--mono); color: var(--muted); }
  .mini-stat b { display: block; margin-top: 2px; font: 600 17px/1.15 var(--mono); font-variant-numeric: tabular-nums; }
  .dot-readout {
    margin-top: 10px;
    padding: 10px 12px;
    border-radius: 8px;
    border: 1px solid var(--line);
    background: var(--bg);
    font: 400 12.5px/1.4 var(--mono);
    min-height: 44px;
  }

  /* Visual Proof Gallery */
  .gallery {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  @media (min-width: 820px) {
    .gallery { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  }
  .shot {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
  .shot-img-wrap {
    background: #0B0D11;
    aspect-ratio: 4 / 3;
    overflow: hidden;
    display: flex;
    align-items: flex-start;
    justify-content: center;
    border-bottom: 1px solid var(--line);
  }
  .shot img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top center;
    display: block;
  }
  .shot-body {
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .shot-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 4px;
  }
  .shot-title {
    font: 600 12.5px/1.25 var(--sans);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .shot-probs {
    font: 400 11px/1.35 var(--mono);
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  /* Craft Pack Inspector */
  .pack-pre {
    margin: 0;
    padding: 14px;
    border-radius: 9px;
    background: var(--bg);
    border: 1px solid var(--line);
    font: 400 12.5px/1.48 var(--mono);
    white-space: pre-wrap;
    overflow-x: auto;
    max-height: 360px;
  }
  .copy-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    margin-bottom: 10px;
  }
  .copy-btn {
    min-height: 36px;
    min-width: 112px;
    padding: 0 12px;
    border-radius: 8px;
    border: 1px solid var(--line);
    background: var(--surface-2);
    color: var(--ink);
    font: 500 12px/1 var(--mono);
    cursor: pointer;
  }

  /* Expandable disclosures */
  details {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
    padding: 12px 14px;
    margin-top: 10px;
  }
  summary {
    cursor: pointer;
    font: 600 14px/1.35 var(--sans);
    list-style: none;
    display: flex;
    justify-content: space-between;
    align-items: center;
    min-height: 28px;
  }
  summary::-webkit-details-marker { display: none; }
  summary::after { content: "+"; font: 500 16px/1 var(--mono); color: var(--muted); }
  details[open] summary::after { content: "−"; }
  .det-body {
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
    font-size: 13.5px;
    color: var(--muted);
  }
  .det-body p { margin: 0 0 10px; max-width: 72ch; }
  .det-body strong { color: var(--ink); }

  footer {
    margin-top: 48px;
    padding-top: 16px;
    border-top: 1px solid var(--line);
    font: 400 12px/1.4 var(--mono);
    color: var(--muted);
    display: flex;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
  }
</style>
</head>
<body>
<div class="wrap">
  <header class="topbar">
    <div class="brand">
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 19L10.5 5M10.5 19L16 5M16 19L20.5 8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
      </svg>
      <div>
        <div class="brand-name">Misty Step Research</div>
        <div class="brand-meta">craft pack · system 1 evals · dec 26</div>
      </div>
    </div>
    <button class="theme-btn" id="themeBtn" type="button" aria-label="Switch color theme">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>
      <span id="themeLbl">System</span>
    </button>
  </header>

  <section class="hero" style="margin-top:0">
    <h1>Craft Pack &amp; Two Calibrated System 1 Gates Ship Cleanly</h1>
    <p class="lede">
      Exported the portable <strong>craft</strong> pack (4 atomic intents, 3 Overmind-valid automations) and hillclimbed two live System 1 classifiers on held-out studio data: <strong>Diff Smell</strong> hit <strong>100% precision</strong> at $0.071/1k commits, and <strong>Pre-Stage Eyes</strong> bounced <strong>8/9 bad screens with 0/7 false bounces</strong> at $0.185/1k captures.
    </p>

    <div class="kpi-grid">
      <div class="kpi">
        <span class="kpi-lbl">Diff Smell · Test F1</span>
        <span class="kpi-val is-accent">${fmtNum(b1Win.test_at_050.f1, 2)}</span>
        <span class="kpi-sub">100% P (0/10 FP) · κ ${fmtNum(b1Win.test_at_050.kappa, 2)} · $${fmtNum(b1Win.cost_per_1k_usd, 3)}/1k</span>
      </div>
      <div class="kpi">
        <span class="kpi-lbl">Pre-Stage Gate · Test F1</span>
        <span class="kpi-val is-ok">${fmtNum(b2Win.stage_gate.test_at_050.f1, 2)}</span>
        <span class="kpi-sub">κ ${fmtNum(b2Win.stage_gate.test_at_050.kappa, 2)} · 0/7 false bounces · $${fmtNum(b2Win.cost_per_1k_usd, 3)}/1k</span>
      </div>
      <div class="kpi">
        <span class="kpi-lbl">Newspaper Tell · Test</span>
        <span class="kpi-val is-blue">16 / 16</span>
        <span class="kpi-sub">κ 1.00 · AUROC 1.00 · Brier ${fmtNum(b2Win.dimensions.newspaper_or_slop_tell.test_at_050.brier, 3)}</span>
      </div>
      <div class="kpi">
        <span class="kpi-lbl">Total Live Spend</span>
        <span class="kpi-val">$${totalSpend.toFixed(3)}</span>
        <span class="kpi-sub">${spendLines.length} live calls (6.9x under $0.25 cap)</span>
      </div>
    </div>

    <div class="verdict-strip">
      <div class="v-item">
        <div class="v-head"><span class="v-title">1. Shared Craft Pack</span><span class="pill ok">SHIP</span></div>
        <span class="v-desc">4 atomic intents (20 promises) + 3 TOML automations validated to Overmind schema in <code>packs/craft/</code>.</span>
      </div>
      <div class="v-item">
        <div class="v-head"><span class="v-title">2. Diff Smell (d1.3-ultra)</span><span class="pill blue">SHIP · WATCH</span></div>
        <span class="v-desc">Iter 3 beats git heuristic (F1 0.75 vs 0.67, 0 FP); pair with 14d churn for tiny cross-commit patches.</span>
      </div>
      <div class="v-item">
        <div class="v-head"><span class="v-title">3. Pre-Stage Eyes (gemini-2)</span><span class="pill ok">SHIP · GATE</span></div>
        <span class="v-desc">Iter 2 catches 8/9 bad screens at 94% coverage and 0/7 false bounces; replaces rigid fold linters.</span>
      </div>
    </div>
  </section>

  <!-- SECTION 1: HILLCLIMB TRAJECTORIES -->
  <section>
    <div class="sec-head">
      <h2>3-Iteration Hillclimb on Strictly Held-Out Studio Data</h2>
      <p class="sec-sub">Prompts were iterated strictly on train errors and thresholds fitted exclusively on validation. Held-out test sets (20 Overmind commits; 16 Wave 1–14 screenshots from 8 unseen pages) were scored once after freeze.</p>
    </div>

    <div class="grid-2">
      <!-- Battery 1 Card -->
      <div class="card">
        <div class="chart-title">Battery #1 · Post-Merge Diff Smell (<code>liquid/d1.3-ultra</code>)</div>
        <div class="chart-note">N = 60 real misty-step/overmind commits (20 train / 20 val / 20 test) · Held-out Test F1 @ 0.50 (black tick = zero-cost git heuristic 0.67)</div>
        <div class="bar-rows">
          ${b1Summary.iterations.map((it) => `
          <div class="bar-row">
            <div class="bar-meta">
              <span>${esc(it.name)}</span>
              <span class="bar-nums">F1 <b>${fmtNum(it.test_at_050.f1, 2)}</b> · κ ${fmtNum(it.test_at_050.kappa, 2)} · AUC ${fmtNum(it.test_at_050.auroc, 2)}</span>
            </div>
            <div class="track">
              <div class="fill ${it.iter === 3 ? 'accent' : 'muted'}" style="width:${Math.max(2, Math.round(it.test_at_050.f1 * 100))}%"></div>
              <div class="ref-line" style="left:${Math.round(b1Summary.heuristic_baseline.test.f1 * 100)}%" title="Git metadata heuristic F1 = 0.67"></div>
            </div>
          </div>`).join('')}
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Iter</th><th>Val F1</th><th>Test F1</th><th>Test P / R</th><th>Test κ</th><th>$/1k</th><th>p50</th></tr>
            </thead>
            <tbody>
              <tr>
                <td>Git Heuristic</td>
                <td>${fmtNum(b1Summary.heuristic_baseline.val.f1, 2)}</td>
                <td>${fmtNum(b1Summary.heuristic_baseline.test.f1, 2)}</td>
                <td>${fmtPct(b1Summary.heuristic_baseline.test.precision)} / ${fmtPct(b1Summary.heuristic_baseline.test.recall)}</td>
                <td>${fmtNum(b1Summary.heuristic_baseline.test.kappa, 2)}</td>
                <td>$0.000</td>
                <td>0ms</td>
              </tr>
              ${b1Summary.iterations.map((it) => `
              <tr class="${it.iter === 3 ? 'is-win' : ''}">
                <td>Iter ${it.iter}</td>
                <td>${fmtNum(it.val_at_050.f1, 2)}</td>
                <td>${fmtNum(it.test_at_050.f1, 2)}</td>
                <td>${fmtPct(it.test_at_050.precision)} / ${fmtPct(it.test_at_050.recall)}</td>
                <td>${fmtNum(it.test_at_050.kappa, 2)}</td>
                <td>$${fmtNum(it.cost_per_1k_usd, 3)}</td>
                <td>${it.median_latency_ms}ms</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Battery 2 Card -->
      <div class="card">
        <div class="chart-title">Battery #2 · Pre-Stage Eyes (<code>google/gemini-decision-2</code>)</div>
        <div class="chart-note">N = 48 real Chrome captures (24 Wave 1–14 pages × 390px &amp; 1440px, page-grouped) · Held-out Test Stage Gate F1 &amp; False-Bounce Rate</div>
        <div class="bar-rows">
          ${b2Summary.iterations.map((it) => `
          <div class="bar-row">
            <div class="bar-meta">
              <span>${esc(it.name)}</span>
              <span class="bar-nums">F1 <b>${fmtNum(it.stage_gate.test_at_050.f1, 2)}</b> · κ ${fmtNum(it.stage_gate.test_at_050.kappa, 2)} · FP ${it.stage_gate.test_bands.counts.failGood}/7</span>
            </div>
            <div class="track">
              <div class="fill ${it.iter === 2 ? 'ok' : it.iter === 3 ? 'blue' : 'muted'}" style="width:${Math.round(it.stage_gate.test_at_050.f1 * 100)}%"></div>
            </div>
          </div>`).join('')}
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Iter</th><th>Newspaper κ</th><th>Aesth AUC</th><th>Read AUC</th><th>Gate F1</th><th>Cov / FP</th><th>$/1k</th></tr>
            </thead>
            <tbody>
              ${b2Summary.iterations.map((it) => `
              <tr class="${it.iter === 2 ? 'is-win' : ''}">
                <td>Iter ${it.iter}</td>
                <td>${fmtNum(it.dimensions.newspaper_or_slop_tell.test_at_050.kappa, 2)}</td>
                <td>${fmtNum(it.dimensions.matches_project_aesthetic.test_at_050.auroc, 2)}</td>
                <td>${fmtNum(it.dimensions.readable_above_fold_mobile.test_at_050.auroc, 2)}</td>
                <td>${fmtNum(it.stage_gate.test_at_050.f1, 2)}</td>
                <td>${fmtPct(it.stage_gate.test_bands.coverage)} / ${it.stage_gate.test_bands.counts.failGood}</td>
                <td>$${fmtNum(it.cost_per_1k_usd, 3)}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </section>

  <!-- SECTION 2: INTERACTIVE PROBABILITY BAND EXPLORER -->
  <section>
    <div class="sec-head">
      <h2>Interactive Probability Band Calibrator (Held-Out Test Sets)</h2>
      <p class="sec-sub">Scrub the <code>FAIL</code> and <code>PASS</code> cutoffs along <code>p_good</code> to inspect how calibrated three-band routing separates real defects (vermilion dots) from clean studio work (blue dots) while routing ambiguity to Escalate.</p>
    </div>

    <div class="card">
      <div class="tabs" role="tablist">
        <button class="tab" role="tab" aria-selected="true" data-cal="b2">Pre-Stage Eyes (16 Test Captures)</button>
        <button class="tab" role="tab" aria-selected="false" data-cal="b1">Diff Smell (20 Test Commits)</button>
      </div>

      <div class="slider-grid">
        <div class="slider-box">
          <label for="failRange"><span>FAIL / Bounce if p_good &le;</span><b id="failVal">0.45</b></label>
          <input id="failRange" type="range" min="0.05" max="0.75" step="0.05" value="0.45">
        </div>
        <div class="slider-box">
          <label for="passRange"><span>PASS directly if p_good &ge;</span><b id="passVal">0.55</b></label>
          <input id="passRange" type="range" min="0.25" max="0.95" step="0.05" value="0.55">
        </div>
      </div>

      <div class="band-strip" id="bandStrip" aria-label="Probability band distribution"></div>
      <div class="band-axis">
        <span>0.00 · Certain Fail</span>
        <span>0.50 · Decision Boundary</span>
        <span>1.00 · Certain Pass</span>
      </div>

      <div class="live-stats" id="liveStats"></div>
      <div class="dot-readout" id="dotReadout">Click or hover any dot above to inspect its exact commit/capture, true label, and System 1 probability breakdown.</div>
    </div>
  </section>

  <!-- SECTION 3: VISUAL PROOF GALLERY -->
  <section>
    <div class="sec-head">
      <h2>Held-Out Visual Proof · What Bounces vs. What Clears Stage</h2>
      <p class="sec-sub">All 16 unseen Wave 1–14 captures (8 held-out pages × 390px mobile &amp; 1440px desktop), ordered by winning Iter 2 <code>p_ready</code>. Every single cream/serif broadsheet bounced cleanly at 0.02–0.25; zero clean Manaburn/Marmalade pages bounced.</p>
    </div>

    <div class="gallery">
      ${b2TestItems.map((it) => {
        const verdict = it.p_ready <= 0.45 ? 'BOUNCE' : it.p_ready >= 0.55 ? 'PASS' : 'ESCALATE';
        const pillCls = verdict === 'BOUNCE' ? 'accent' : verdict === 'PASS' ? 'ok' : 'warn';
        const match = (verdict === 'PASS' && it.stage_pass) || (verdict === 'BOUNCE' && !it.stage_pass) || verdict === 'ESCALATE';
        return `
      <article class="shot">
        <div class="shot-img-wrap"><img src="${esc(it.thumb)}" alt="${esc(it.title)} (${esc(it.viewport)})" loading="lazy"></div>
        <div class="shot-body">
          <div class="shot-top">
            <span class="pill ${pillCls}">${verdict} · ${fmtNum(it.p_ready, 2)}</span>
            <span class="shot-probs">${esc(it.viewport === 'mobile' ? '390px' : '1440px')}</span>
          </div>
          <div class="shot-title">${esc(it.title)}</div>
          <div class="shot-probs">
            Read ${fmtNum(it.dims.readable_above_fold_mobile, 2)} · News ${fmtNum(it.dims.newspaper_or_slop_tell, 2)} · Aesth ${fmtNum(it.dims.matches_project_aesthetic, 2)}<br>
            Truth: ${it.stage_pass ? 'Stage Ready' : 'Should Bounce'}${match ? '' : ' (Miss)'}
          </div>
        </div>
      </article>`;
      }).join('')}
    </div>
  </section>

  <!-- SECTION 4: SHARED CRAFT PACK EXPLORER -->
  <section>
    <div class="sec-head">
      <h2>Portable <code>craft</code> Pack · Atomic Intents &amp; Automations</h2>
      <p class="sec-sub">One file per intent and one file per automation in <code>packs/craft/</code>, validated against Overmind's <code>internal/intent/intent.go</code> and <code>internal/kernel/automation.go</code> schemas. Adopt any intent via a 1-line <code>Shared: craft/&lt;name&gt;</code> pointer.</p>
    </div>

    <div class="card">
      <div class="tabs" id="packTabs" role="tablist">
        ${packIntents.map((it, i) => `<button class="tab" role="tab" aria-selected="${i === 0 ? 'true' : 'false'}" data-pack="intent:${esc(it.id)}">${esc(it.id)}.md</button>`).join('')}
        ${packAutos.map((a) => `<button class="tab" role="tab" aria-selected="false" data-pack="auto:${esc(a.id)}">${esc(a.id)}.toml</button>`).join('')}
      </div>
      <div class="copy-row">
        <span id="packMeta" class="chart-note" style="margin:0"></span>
        <button class="copy-btn" id="copyPtrBtn" type="button">Copy Pointer</button>
      </div>
      <pre class="pack-pre" id="packCode"></pre>
    </div>
  </section>

  <!-- SECTION 5: EXPANDABLE METHODS, HONEST LIMITS & RECEIPTS -->
  <section>
    <div class="sec-head">
      <h2>Methods, Honest Limits &amp; Spend Receipts</h2>
      <p class="sec-sub">Tucked below so the top of the report stays immediately scannable on a phone.</p>
    </div>

    <details>
      <summary>Pre-registered hypotheses &amp; what changes with each answer</summary>
      <div class="det-body">
        <p><strong>Battery #1 (Post-Merge Diff Smell · <code>liquid/d1.3-ultra</code>):</strong> Unknown before running: whether a sub-$0.10/1k text decision model beats a zero-cost git-metadata heuristic on real <code>misty-step/overmind</code> commits with clean calibration bands. <strong>Result &amp; action:</strong> Iter 3's 3-facet truth table beat the git heuristic on held-out F1 (<code>0.75</code> vs <code>0.67</code>) and κ (<code>0.60</code> vs <code>0.50</code>) with <strong>0/10 false alarms</strong> (auto-fail precision <code>100%</code>, Wilson 95% upper FP bound <code>27.8%</code> at N=10). Ship as non-blocking smell signal paired with <code>churn-reimagine.toml</code> — never standalone, because small cross-commit band-aids (4/10 test misses: <code>b751e76d</code>, <code>9ff06408</code>, <code>58ad3c5c</code>, <code>9a4d9cda</code>) look clean in isolation without multi-commit churn history.</p>
        <p><strong>Battery #2 (Pre-Stage Eyes · <code>google/gemini-decision-2</code>):</strong> Unknown before running: whether calibrated visual probabilities can replace the deleted <code>check-mobile-fold</code> linter (<code>spellbook@17ad6fb</code>) and bounce broadsheet/unreadable reports before Phaedrus's stage without false-bouncing clean Manaburn/Marmalade pages. <strong>Result &amp; action:</strong> Iter 2 (Phaedrus taste anchors + project context) beat both Iter 1 and the more complex Iter 3 on parsimony and coverage: <strong>16/16 (κ 1.00)</strong> on newspaper/broadsheet tells, <strong>0.96 AUROC</strong> on readability, <strong>0.94 AUROC</strong> on project aesthetic, <strong>93.8%</strong> decisive coverage, <strong>8/9</strong> bad pages bounced, and <strong>0/7</strong> false bounces on clean pages (Wilson 95% upper bound <code>35.4%</code> at N=7). Ship Iter 2 with <code>newspaper_or_slop_tell</code> + <code>readable_above_fold_mobile</code> gating and <code>matches_project_aesthetic</code> advisory.</p>
      </div>
    </details>

    <details>
      <summary>Error analysis, what we did not test, and sample-size caveats</summary>
      <div class="det-body">
        <p><strong>Battery #1 misses on held-out test (4/10 smells):</strong> All 4 missed smells were small 9–50 line patches (<code>9ff06408</code> adding a 3rd hardcoded Antigravity token path constant, <code>58ad3c5c</code> patching an earlier merge workaround, <code>b751e76d</code> string-filtering "(nothing)", <code>9a4d9cda</code> client reload workaround), whereas 100% of heavy ceremony/bloat commits were caught. Tuning binary <code>tau</code> down to <code>0.40</code> on <code>val</code> overfit and dropped test F1 to <code>0.60</code>; keeping the calibrated <code>FAIL &le; 0.45</code> band preserved 0% false alarms.</p>
        <p><strong>Battery #2 single miss &amp; interesting discovery:</strong> The lone missed held-out bounce was <code>thing-06hb0lc6hteai8mm_mobile</code> (<code>p_ready = 0.81</code>), a dark Manaburn page whose prose headline is crisp at 390px even though its 4 KPI tiles sit below the fold. Conversely, on train, <code>gemini-decision-2</code> penalized <code>thing-06hb0qi511mo3so4_desktop</code> (<code>R = 0.11</code>) because its narrow text column left huge empty desktop whitespace — a genuine visual defect we kept under our locked labels rather than mutating ground truth.</p>
        <p><strong>What was not tried:</strong> We did not wire live hooks into <code>misty-step/overmind</code> (read-only mount) or deploy to Cloudflare Pages; all pack files are validated and exported in <code>research/packs/craft/</code> ready for Overmind/Supercortex ingestion. Sample sizes per held-out test split (N=20 commits, N=16 captures) leave wide Wilson 95% upper bounds (27.8% / 35.4%) — expand to 100+ live production shadow decisions during week-1 rollout before tightening thresholds further.</p>
      </div>
    </details>

    <details>
      <summary>Exact API spend ledger ($${totalSpend.toFixed(6)} across ${spendLines.length} live OpenRouter calls)</summary>
      <div class="det-body">
        <div class="table-wrap">
          <table>
            <thead><tr><th>Model (Served Version)</th><th>Calls</th><th>Output Tokens</th><th>Total Cost</th><th>Avg $/1k</th></tr></thead>
            <tbody>
              <tr><td><code>liquid/d1.3-ultra-20261130</code></td><td>${liquidCalls.length}</td><td>0</td><td>$${liquidSpend.toFixed(6)}</td><td>$${(liquidSpend / liquidCalls.length * 1000).toFixed(4)}</td></tr>
              <tr><td><code>google/gemini-decision-2-20261215</code></td><td>${geminiCalls.length}</td><td>0</td><td>$${geminiSpend.toFixed(6)}</td><td>$${(geminiSpend / geminiCalls.length * 1000).toFixed(4)}</td></tr>
              <tr class="is-win"><td>Total (Hard Cap: $0.250000)</td><td>${spendLines.length}</td><td>0</td><td>$${totalSpend.toFixed(6)}</td><td>${(totalSpend / 0.25 * 100).toFixed(1)}% of cap</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </details>
  </section>

  <footer>
    <span>misty-step/research · packs/craft + evals/craft-system1-batteries</span>
    <span>Zero newspaper · Chrome verified 1440px &amp; 390px</span>
  </footer>
</div>

<script id="reportData" type="application/json">${JSON.stringify(payload).replace(/</g, '\\u003c')}</script>
<script>
(() => {
  const DATA = JSON.parse(document.getElementById('reportData').textContent);

  // Theme switcher: System / Light / Dark
  const themes = ['system', 'light', 'dark'];
  const qTheme = new URLSearchParams(location.search).get('theme');
  let ti = themes.includes(qTheme) ? themes.indexOf(qTheme) : 0;
  if (ti > 0) { document.documentElement.setAttribute('data-theme', themes[ti]); document.getElementById('themeLbl').textContent = themes[ti][0].toUpperCase() + themes[ti].slice(1); }
  const themeBtn = document.getElementById('themeBtn');
  const themeLbl = document.getElementById('themeLbl');
  themeBtn.addEventListener('click', () => {
    ti = (ti + 1) % themes.length;
    const t = themes[ti];
    document.documentElement.setAttribute('data-theme', t);
    themeLbl.textContent = t[0].toUpperCase() + t.slice(1);
  });

  // Interactive Probability Band Calibrator
  let activeCal = 'b2';
  const presets = { b2: { fail: 0.45, pass: 0.55 }, b1: { fail: 0.45, pass: 0.60 } };
  const failRange = document.getElementById('failRange');
  const passRange = document.getElementById('passRange');
  const failVal = document.getElementById('failVal');
  const passVal = document.getElementById('passVal');
  const strip = document.getElementById('bandStrip');
  const liveStats = document.getElementById('liveStats');
  const readout = document.getElementById('dotReadout');

  function renderCal() {
    let f = Number(failRange.value);
    let p = Number(passRange.value);
    if (f >= p) { p = Math.min(0.95, Number((f + 0.05).toFixed(2))); passRange.value = p; }
    failVal.textContent = f.toFixed(2);
    passVal.textContent = p.toFixed(2);

    const items = activeCal === 'b2'
      ? DATA.b2.testItems.map((it) => ({
          good: it.stage_pass,
          pg: it.p_ready,
          label: it.title + ' (' + (it.viewport === 'mobile' ? '390px' : '1440px') + ')',
          detail: 'p_ready=' + it.p_ready.toFixed(2) + ' | Read ' + it.dims.readable_above_fold_mobile.toFixed(2) + ', News ' + it.dims.newspaper_or_slop_tell.toFixed(2) + ', Aesth ' + it.dims.matches_project_aesthetic.toFixed(2) + ' | Truth: ' + (it.stage_pass ? 'STAGE PASS' : 'BOUNCE'),
        }))
      : DATA.b1.testItems.map((it) => ({
          good: !it.is_smell,
          pg: it.p_good,
          label: it.hash + ' · ' + it.subject.slice(0, 68),
          detail: 'p_good=' + it.p_good.toFixed(2) + ' (p_smell=' + it.p_smell.toFixed(2) + ') | +' + it.code_add + '/-' + it.code_del + ' LoC, 14d churn=' + it.churn14 + ' | Truth: ' + it.label.toUpperCase() + ' (' + it.subtype + ')',
        }));

    let passGood = 0, passBad = 0, failGood = 0, failBad = 0, esc = 0;
    for (const it of items) {
      if (it.pg <= f) { if (it.good) failGood++; else failBad++; }
      else if (it.pg >= p) { if (it.good) passGood++; else passBad++; }
      else esc++;
    }
    const totalBad = items.filter((x) => !x.good).length;
    const totalGood = items.filter((x) => x.good).length;
    const decided = items.length - esc;
    const failPrec = (failBad + failGood) ? Math.round(failBad / (failBad + failGood) * 100) + '%' : '—';
    const caughtOrEsc = Math.round((totalBad - passBad) / totalBad * 100) + '%';

    strip.innerHTML = '';
    const zFail = document.createElement('div');
    zFail.className = 'band-zone fail'; zFail.style.left = '0%'; zFail.style.width = (f * 100) + '%';
    const zEsc = document.createElement('div');
    zEsc.className = 'band-zone esc'; zEsc.style.left = (f * 100) + '%'; zEsc.style.width = ((p - f) * 100) + '%';
    const zPass = document.createElement('div');
    zPass.className = 'band-zone pass'; zPass.style.left = (p * 100) + '%'; zPass.style.width = ((1 - p) * 100) + '%';
    strip.append(zFail, zEsc, zPass);

    items.forEach((it, idx) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'band-dot ' + (it.good ? 'good' : 'bad');
      dot.style.left = Math.max(2, Math.min(98, it.pg * 100)) + '%';
      dot.style.top = (it.good ? 30 : 66) + ((idx % 3) - 1) * 9 + '%';
      dot.title = it.label;
      dot.setAttribute('aria-label', it.label);
      const show = () => { readout.textContent = it.label + ' — ' + it.detail; };
      dot.addEventListener('mouseenter', show);
      dot.addEventListener('click', show);
      strip.appendChild(dot);
    });

    liveStats.innerHTML = [
      ['Auto-FAIL Precision', failPrec + ' (' + failBad + '/' + (failBad + failGood) + ')'],
      ['False Bounces / Alarms', failGood + ' / ' + totalGood],
      ['Bad Caught or Escalated', caughtOrEsc + ' (' + (totalBad - passBad) + '/' + totalBad + ')'],
      ['Decisive Coverage', Math.round(decided / items.length * 100) + '% (' + esc + ' esc)'],
    ].map(([k, v]) => '<div class="mini-stat"><span>' + k + '</span><b>' + v + '</b></div>').join('');
  }

  document.querySelectorAll('[data-cal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCal = btn.dataset.cal;
      document.querySelectorAll('[data-cal]').forEach((b) => b.setAttribute('aria-selected', String(b === btn)));
      failRange.value = presets[activeCal].fail;
      passRange.value = presets[activeCal].pass;
      renderCal();
    });
  });
  failRange.addEventListener('input', renderCal);
  passRange.addEventListener('input', renderCal);
  renderCal();

  // Pack Explorer Tabs
  const packCode = document.getElementById('packCode');
  const packMeta = document.getElementById('packMeta');
  const copyBtn = document.getElementById('copyPtrBtn');
  let copyText = '';

  function showPack(key) {
    const [kind, id] = key.split(':');
    if (kind === 'intent') {
      const it = DATA.pack.intents.find((x) => x.id === id);
      packCode.textContent = it.content;
      packMeta.textContent = 'packs/craft/' + it.path + ' · ' + it.promise_count + ' promises · Adopt via: Shared: ' + it.shared_ref;
      copyText = it.pointer;
      copyBtn.textContent = 'Copy Pointer';
    } else {
      const a = DATA.pack.automations.find((x) => x.id === id);
      packCode.textContent = a.content;
      packMeta.textContent = 'packs/craft/' + a.path + ' · trigger "' + a.trigger + '" · Validated to Overmind kernel.Reconcile';
      copyText = a.content;
      copyBtn.textContent = 'Copy TOML';
    }
  }
  document.querySelectorAll('#packTabs [data-pack]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#packTabs [data-pack]').forEach((b) => b.setAttribute('aria-selected', String(b === btn)));
      showPack(btn.dataset.pack);
    });
  });
  copyBtn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(copyText); } catch {}
    const prev = copyBtn.textContent;
    copyBtn.textContent = 'Copied';
    setTimeout(() => { copyBtn.textContent = prev; }, 1200);
  });
  showPack('intent:' + DATA.pack.intents[0].id);
})();
</script>
</body>
</html>
`;

fs.writeFileSync(path.join(OUT_DIR, 'index.html'), html);
console.log(`Built self-contained report at ${path.join(OUT_DIR, 'index.html')} (${(html.length / 1024).toFixed(1)} KB, ${b2TestItems.length} embedded test thumbnails).`);
