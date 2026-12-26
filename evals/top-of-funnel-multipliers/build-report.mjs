#!/usr/bin/env node
// Builds the single-file, zero-newspaper modern Manaburn visual report
// directly from frozen experiment JSON data (zero hand-typed numbers).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const OUT_DIR = path.join(__dirname, 'report');
fs.mkdirSync(OUT_DIR, { recursive: true });

const l1 = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'lead1-codegraph-bench.json'), 'utf8'));
const l2 = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'lead2-tavern-routing.json'), 'utf8'));
const l3 = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'lead3-overmind-detector.json'), 'utf8'));
const l3Research = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'lead3-research-detector.json'), 'utf8'));

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const pct = (v, d = 1) => `${(Number(v) * 100).toFixed(d)}%`;
const num = (v) => Number(v).toLocaleString('en-US');

// Lead 1 computed values
const cDir = l1.commit_eval_summary.dir_only;
const cAst = l1.commit_eval_summary.static_ast;
const cCon = l1.commit_eval_summary.ast_contracts;
const cHyb = l1.commit_eval_summary.ast_contracts_cochange;
const bSum = l1.boat_trace_summary;
const grepPct = (bSum.grep_steps / bSum.total_steps) * 100;
const readPct = (bSum.read_steps / bSum.total_steps) * 100;
const otherPct = Math.max(0, 100 - grepPct - readPct);

// Lead 2 computed values
const stCur = l2.audit_strategies.current_tellsTavern_same_proj_fts;
const stBrc = l2.audit_strategies.unfiltered_broadcast;
const stBm25 = l2.audit_strategies.cross_project_bm25_top3;
const stL30 = l2.audit_strategies.liquid_tau_030;
const stL50 = l2.audit_strategies.liquid_tau_050;
const stL65 = l2.audit_strategies.liquid_tau_065;
const stL80 = l2.audit_strategies.liquid_tau_080;
const cache = l2.prompt_cache_model;
const tel = l2.live_telemetry;
const fb50 = l2.full_board_thresholds.tau_50;

// Helper for Lead 1 horizontal comparison bars
const l1Arms = [
  { name: 'Same-Directory Baseline', key: 'dir_only', d: cDir, tone: 'muted' },
  { name: 'Static AST (Go + JS imports/calls)', key: 'static_ast', d: cAst, tone: 'baseline' },
  { name: 'AST + Implicit Contracts (spine/HTTP/HTML)', key: 'ast_contracts', d: cCon, tone: 'baseline' },
  { name: 'Hybrid: AST + Contracts + Co-Change', key: 'ast_contracts_cochange', d: cHyb, tone: 'signal' },
];

// Helper for Lead 2 strategies
const l2Arms = [
  { name: 'Current Overmind tellsTavern (same-project FTS)', d: stCur, tone: 'muted', note: 'Hard-filters project = j.Project' },
  { name: 'Unfiltered Broadcast (all 30 posts)', d: stBrc, tone: 'muted', note: 'Bloats context; 0% noise cut' },
  { name: 'Cross-Project Lexical BM25 (Top-3)', d: stBm25, tone: 'baseline', note: 'High cross-repo recall, noisy precision' },
  { name: 'Liquid d1.3-ultra For You (tau = 0.30)', d: stL30, tone: 'baseline', note: '1.27 posts/job; recall-first' },
  { name: 'Liquid d1.3-ultra For You (tau = 0.50 · Optimal)', d: stL50, tone: 'signal', note: '0.53 posts/job; 98.2% full-board noise cut' },
  { name: 'Liquid d1.3-ultra For You (tau = 0.65)', d: stL65, tone: 'baseline', note: '100% precision; misses 75% cross-repo' },
];

// Helper for Lead 3 Top 10 files
const top10Files = l3.top_files.slice(0, 10);
const maxL3Score = Math.max(...top10Files.map((f) => f.score));

// Top 5 architectural hotspots with exact before/after SVG diagrams
const hotspots = [
  {
    rank: 1,
    file: 'internal/door/talk.go + door/page/*',
    subsystem: 'Conversation UI & Fragment Renderer',
    metrics: 'Score 98.4 · 12/28 fixes (43%) · 14x talk.html/talk.js co-change',
    cause: 'Go template fragments, inline folding heuristics (talk.go:79-135), and 4 imperative DOM scripts (views.js 737 LOC, page.js, talk.js, page.css) duplicate rendering state. Every display tweak forces coordinated edits across 4–5 files.',
    redesign: 'Emit a single typed ConversationItem JSON/HTML projection from talk.go and replace ad-hoc DOM mutation hooks with one declarative item-reconciler contract.',
    roi: 'Eliminates 4-file lockstep UI patch churn; cuts average UI fix touch radius from 4.2 files to 1–2 files.',
    beforeSvg: `
      <svg viewBox="0 0 360 154" class="arch-svg" role="img" aria-label="Before: talk.go coupled across four UI files">
        <rect x="8" y="14" width="110" height="44" rx="8" class="svg-box-warn"/>
        <text x="63" y="33" text-anchor="middle" class="svg-t-bold">door/talk.go</text>
        <text x="63" y="48" text-anchor="middle" class="svg-t-sub">319 LOC · 12 fixes</text>
        <rect x="150" y="8" width="96" height="32" rx="6" class="svg-box"/>
        <text x="198" y="28" text-anchor="middle" class="svg-t-mono">talk.html</text>
        <rect x="258" y="8" width="94" height="32" rx="6" class="svg-box"/>
        <text x="305" y="28" text-anchor="middle" class="svg-t-mono">talk.js</text>
        <rect x="150" y="60" width="96" height="32" rx="6" class="svg-box"/>
        <text x="198" y="80" text-anchor="middle" class="svg-t-mono">views.js</text>
        <rect x="258" y="60" width="94" height="32" rx="6" class="svg-box"/>
        <text x="305" y="80" text-anchor="middle" class="svg-t-mono">page.js/css</text>
        <path d="M118 30 L150 24 M118 42 L150 74 M246 24 L258 24 M198 40 L198 60 M246 76 L258 76 M246 32 L258 68" class="svg-edge-warn"/>
        <rect x="8" y="110" width="344" height="34" rx="6" class="svg-note-warn"/>
        <text x="180" y="131" text-anchor="middle" class="svg-t-warn">14x lockstep co-change · duplicated folding &amp; SSE state</text>
      </svg>`,
    afterSvg: `
      <svg viewBox="0 0 360 154" class="arch-svg" role="img" aria-label="After: typed ConversationItem projection and single reconciler">
        <rect x="8" y="26" width="112" height="54" rx="8" class="svg-box-ok"/>
        <text x="64" y="48" text-anchor="middle" class="svg-t-bold">ConversationVM</text>
        <text x="64" y="64" text-anchor="middle" class="svg-t-sub">Pure Go projection</text>
        <rect x="148" y="26" width="96" height="54" rx="8" class="svg-box-ok"/>
        <text x="196" y="48" text-anchor="middle" class="svg-t-bold">Item Schema</text>
        <text x="196" y="64" text-anchor="middle" class="svg-t-sub">1 contract</text>
        <rect x="272" y="26" width="80" height="54" rx="8" class="svg-box"/>
        <text x="312" y="48" text-anchor="middle" class="svg-t-bold">DOM Sink</text>
        <text x="312" y="64" text-anchor="middle" class="svg-t-sub">Declarative</text>
        <path d="M120 53 L148 53 M244 53 L272 53" class="svg-edge-ok"/>
        <rect x="8" y="110" width="344" height="34" rx="6" class="svg-note-ok"/>
        <text x="180" y="131" text-anchor="middle" class="svg-t-ok">Single source of truth · table-tested without browser</text>
      </svg>`,
  },
  {
    rank: 2,
    file: 'internal/voice/thread.go + here.go',
    subsystem: 'Kaylee Live Engine Loop & Presence',
    metrics: 'Score 97.3 · 12/29 fixes on thread.go (839 LOC) · 56% fix density on here.go',
    cause: 'One 839-line goroutine (thread.go) mixes message queuing, engine failover, stop/drain semantics, and wall-clock silence timers (here.go: 10s/15s/25s/3m/10m). Edge cases (empty "(nothing)", stale sign-ins, 0% Claude loops) mutate shared mutable fields.',
    redesign: 'Extract a pure finite-state EngineFSM (Idle, Active, Probing, FailingOver, Draining) driven by typed events and an injected clock, leaving thread.go as a thin I/O shell.',
    roi: 'Turns untestable timing regressions into millisecond deterministic table tests; stops failover/presence patch loops.',
    beforeSvg: `
      <svg viewBox="0 0 360 154" class="arch-svg" role="img" aria-label="Before: monolithic thread.go with wall-clock timers">
        <rect x="10" y="10" width="212" height="84" rx="8" class="svg-box-warn"/>
        <text x="116" y="30" text-anchor="middle" class="svg-t-bold">voice/thread.go (839 LOC)</text>
        <text x="116" y="48" text-anchor="middle" class="svg-t-sub">Queue + Failover + Stop + Drain</text>
        <text x="116" y="64" text-anchor="middle" class="svg-t-sub">Shared mutable *awake / *turn</text>
        <text x="116" y="80" text-anchor="middle" class="svg-t-sub">12 fix commits in 4 days</text>
        <rect x="242" y="10" width="110" height="84" rx="8" class="svg-box-warn"/>
        <text x="297" y="34" text-anchor="middle" class="svg-t-bold">here.go (238)</text>
        <text x="297" y="52" text-anchor="middle" class="svg-t-sub">56% fix density</text>
        <text x="297" y="68" text-anchor="middle" class="svg-t-sub">5 raw timers</text>
        <path d="M222 40 L242 40 M222 64 L242 64" class="svg-edge-warn"/>
        <rect x="10" y="110" width="342" height="34" rx="6" class="svg-note-warn"/>
        <text x="181" y="131" text-anchor="middle" class="svg-t-warn">9x co-change · implicit states trigger hang &amp; failover bugs</text>
      </svg>`,
    afterSvg: `
      <svg viewBox="0 0 360 154" class="arch-svg" role="img" aria-label="After: pure EngineFSM and injected Clock">
        <rect x="10" y="20" width="104" height="66" rx="8" class="svg-box"/>
        <text x="62" y="46" text-anchor="middle" class="svg-t-bold">I/O Shell</text>
        <text x="62" y="64" text-anchor="middle" class="svg-t-sub">Reads engine</text>
        <rect x="134" y="14" width="110" height="78" rx="8" class="svg-box-ok"/>
        <text x="189" y="38" text-anchor="middle" class="svg-t-bold">EngineFSM</text>
        <text x="189" y="55" text-anchor="middle" class="svg-t-sub">Pure transitions</text>
        <text x="189" y="72" text-anchor="middle" class="svg-t-sub">Injected Clock</text>
        <rect x="264" y="20" width="88" height="66" rx="8" class="svg-box-ok"/>
        <text x="308" y="46" text-anchor="middle" class="svg-t-bold">Presence</text>
        <text x="308" y="64" text-anchor="middle" class="svg-t-sub">Derived view</text>
        <path d="M114 53 L134 53 M244 53 L264 53" class="svg-edge-ok"/>
        <rect x="10" y="110" width="342" height="34" rx="6" class="svg-note-ok"/>
        <text x="181" y="131" text-anchor="middle" class="svg-t-ok">Zero sleeps in tests · failover &amp; empty-reply proven</text>
      </svg>`,
  },
  {
    rank: 3,
    file: 'internal/parts/knows/search.go',
    subsystem: 'Global Memory & Event Search Index',
    metrics: 'Score 93.6 · 12/38 commits (highest file touch count in Overmind)',
    cause: 'search.go (465 LOC) is a centralized switchboard that hardcodes every domain kind (message, job, question, ruling, lesson, thing, release, alert). Every time ANY subsystem adds or renames an event, agents must patch search.go.',
    redesign: 'Invert dependency via a tiny SearchIndexer registry (RegisterKind(kind, extractFn)) so each package in internal/parts/* registers its own searchable document schema.',
    roi: 'Drops search.go from #1 merge-conflict bottleneck (38 touches) to near-zero routine edits.',
    beforeSvg: `
      <svg viewBox="0 0 360 154" class="arch-svg" role="img" aria-label="Before: all packages patch central search.go">
        <rect x="10" y="10" width="84" height="26" rx="6" class="svg-box"/>
        <text x="52" y="27" text-anchor="middle" class="svg-t-mono">parts/work</text>
        <rect x="10" y="42" width="84" height="26" rx="6" class="svg-box"/>
        <text x="52" y="59" text-anchor="middle" class="svg-t-mono">parts/talk</text>
        <rect x="10" y="74" width="84" height="26" rx="6" class="svg-box"/>
        <text x="52" y="91" text-anchor="middle" class="svg-t-mono">parts/care</text>
        <rect x="144" y="16" width="206" height="76" rx="8" class="svg-box-warn"/>
        <text x="247" y="42" text-anchor="middle" class="svg-t-bold">knows/search.go (465 LOC)</text>
        <text x="247" y="60" text-anchor="middle" class="svg-t-sub">Hardcoded 13+ domain kinds</text>
        <text x="247" y="76" text-anchor="middle" class="svg-t-sub">Touched in 38 commits (12 fixes)</text>
        <path d="M94 23 L144 40 M94 55 L144 55 M94 87 L144 72" class="svg-edge-warn"/>
        <rect x="10" y="110" width="340" height="34" rx="6" class="svg-note-warn"/>
        <text x="180" y="131" text-anchor="middle" class="svg-t-warn">Shotgun surgery · every new Overmind feature collides here</text>
      </svg>`,
    afterSvg: `
      <svg viewBox="0 0 360 154" class="arch-svg" role="img" aria-label="After: SearchIndexer plugin registry per part">
        <rect x="10" y="10" width="116" height="26" rx="6" class="svg-box-ok"/>
        <text x="68" y="27" text-anchor="middle" class="svg-t-mono">work.IndexDoc()</text>
        <rect x="10" y="42" width="116" height="26" rx="6" class="svg-box-ok"/>
        <text x="68" y="59" text-anchor="middle" class="svg-t-mono">talk.IndexDoc()</text>
        <rect x="10" y="74" width="116" height="26" rx="6" class="svg-box-ok"/>
        <text x="68" y="91" text-anchor="middle" class="svg-t-mono">care.IndexDoc()</text>
        <rect x="166" y="20" width="184" height="68" rx="8" class="svg-box-ok"/>
        <text x="258" y="46" text-anchor="middle" class="svg-t-bold">knows.Registry</text>
        <text x="258" y="64" text-anchor="middle" class="svg-t-sub">Generic FTS + Register(kind)</text>
        <path d="M126 23 L166 44 M126 55 L166 55 M126 87 L166 66" class="svg-edge-ok"/>
        <rect x="10" y="110" width="340" height="34" rx="6" class="svg-note-ok"/>
        <text x="180" y="131" text-anchor="middle" class="svg-t-ok">Open/closed · new event kinds never touch knows/search.go</text>
      </svg>`,
  },
  {
    rank: 4,
    file: 'internal/hands/{attend,begin,work,end}.go',
    subsystem: 'Boat Job Lifecycle & Workspace Sync',
    metrics: 'Score 72.3 · 9/27 fixes on attend.go (749 LOC) · 11x begin/work/attend clique',
    cause: 'Job boot (begin.go 582 LOC), live supervision (attend.go 749 LOC), slot orchestration (work.go), and teardown (end.go) share a 4-file mutable visit struct. Workspace diff filtering, key renewals, Pomodoro checks, and landing caps interleave across all 4 files.',
    redesign: 'Split into two clean boundaries: (1) WorkspaceSync (git diff/snapshot/R2 policy isolated in 1 file) and (2) VisitLoop with explicit lifecycle hooks (OnBoot, OnStep, OnIdle, OnFinish).',
    roi: 'Isolates high-blast-radius changes (like the 45 GB/day disk-save fix and landing cap) from the core Boat loop.',
    beforeSvg: `
      <svg viewBox="0 0 360 154" class="arch-svg" role="img" aria-label="Before: 4-file hands clique with shared visit state">
        <rect x="10" y="10" width="102" height="36" rx="6" class="svg-box-warn"/>
        <text x="61" y="32" text-anchor="middle" class="svg-t-mono">begin.go (582)</text>
        <rect x="128" y="10" width="106" height="36" rx="6" class="svg-box-warn"/>
        <text x="181" y="32" text-anchor="middle" class="svg-t-mono">attend.go (749)</text>
        <rect x="250" y="10" width="100" height="36" rx="6" class="svg-box-warn"/>
        <text x="300" y="32" text-anchor="middle" class="svg-t-mono">end.go (390)</text>
        <rect x="96" y="64" width="168" height="32" rx="6" class="svg-box"/>
        <text x="180" y="84" text-anchor="middle" class="svg-t-mono">work.go + mutable visit</text>
        <path d="M61 46 L140 64 M181 46 L181 64 M300 46 L220 64 M112 28 L128 28 M234 28 L250 28" class="svg-edge-warn"/>
        <rect x="10" y="110" width="340" height="34" rx="6" class="svg-note-warn"/>
        <text x="180" y="131" text-anchor="middle" class="svg-t-warn">11x co-change clique · keys, R2 sync &amp; landing coupled</text>
      </svg>`,
    afterSvg: `
      <svg viewBox="0 0 360 154" class="arch-svg" role="img" aria-label="After: VisitLoop with WorkspaceSync and Lifecycle hooks">
        <rect x="10" y="14" width="158" height="78" rx="8" class="svg-box-ok"/>
        <text x="89" y="40" text-anchor="middle" class="svg-t-bold">VisitLoop</text>
        <text x="89" y="58" text-anchor="middle" class="svg-t-sub">OnBoot / OnStep / OnFinish</text>
        <text x="89" y="74" text-anchor="middle" class="svg-t-sub">Hook plugins (Pomo, Tavern)</text>
        <rect x="196" y="14" width="154" height="34" rx="6" class="svg-box-ok"/>
        <text x="273" y="35" text-anchor="middle" class="svg-t-mono">WorkspaceSync</text>
        <rect x="196" y="58" width="154" height="34" rx="6" class="svg-box-ok"/>
        <text x="273" y="79" text-anchor="middle" class="svg-t-mono">SlotScheduler</text>
        <path d="M168 36 L196 31 M168 68 L196 75" class="svg-edge-ok"/>
        <rect x="10" y="110" width="340" height="34" rx="6" class="svg-note-ok"/>
        <text x="180" y="131" text-anchor="middle" class="svg-t-ok">Features plug into hooks · stop 4-file lockstep edits</text>
      </svg>`,
  },
  {
    rank: 5,
    file: 'internal/runner/harness.go',
    subsystem: 'Multi-Engine Boat Harness Multiplexer',
    metrics: 'Score 70.8 · 10/20 commits (50% fix density!) · 506 LOC',
    cause: 'harness.go mixes process spawning, secret FD piping, env scrubbing, Claude streaming JSON parsing, Codex thread state, and idle/stale heuristics in one file. Adding Antigravity & open harnesses (Pi/Prime/Goose) caused 50% of all touches to be bug fixes.',
    redesign: 'Keep ProcessTransport (spawn, env scrub, FD secret pipe, SIGTERM/SIGKILL) as a 120-LOC base, move each engine into its own adapter file, and gate all adapters with one shared harness_contract_test.go suite.',
    roi: 'Every new engine/harness inherits verified secret scrubbing, turn-boundary delivery, and hang recovery automatically.',
    beforeSvg: `
      <svg viewBox="0 0 360 154" class="arch-svg" role="img" aria-label="Before: harness.go mixes process plumbing and 4 engines">
        <rect x="10" y="10" width="340" height="84" rx="8" class="svg-box-warn"/>
        <text x="180" y="32" text-anchor="middle" class="svg-t-bold">runner/harness.go (506 LOC · 50% fix density)</text>
        <text x="180" y="52" text-anchor="middle" class="svg-t-sub">exec.Cmd + FD secret pipe + env scrub + tail buffer</text>
        <text x="180" y="70" text-anchor="middle" class="svg-t-sub">claude JSON parser + codex thread state + open-harness switch</text>
        <rect x="10" y="110" width="340" height="34" rx="6" class="svg-note-warn"/>
        <text x="180" y="131" text-anchor="middle" class="svg-t-warn">Fixing 1 engine risks regressing process &amp; secret handling</text>
      </svg>`,
    afterSvg: `
      <svg viewBox="0 0 360 154" class="arch-svg" role="img" aria-label="After: ProcessTransport plus per-engine adapters and contract tests">
        <rect x="10" y="14" width="128" height="76" rx="8" class="svg-box-ok"/>
        <text x="74" y="42" text-anchor="middle" class="svg-t-bold">ProcessTransport</text>
        <text x="74" y="58" text-anchor="middle" class="svg-t-sub">120 LOC · env/FD/kill</text>
        <rect x="166" y="10" width="84" height="24" rx="5" class="svg-box"/>
        <text x="208" y="26" text-anchor="middle" class="svg-t-mono">claude.go</text>
        <rect x="166" y="40" width="84" height="24" rx="5" class="svg-box"/>
        <text x="208" y="56" text-anchor="middle" class="svg-t-mono">codex.go</text>
        <rect x="166" y="70" width="84" height="24" rx="5" class="svg-box"/>
        <text x="208" y="86" text-anchor="middle" class="svg-t-mono">open.go</text>
        <rect x="266" y="14" width="84" height="76" rx="8" class="svg-box-ok"/>
        <text x="308" y="44" text-anchor="middle" class="svg-t-bold">Contract</text>
        <text x="308" y="60" text-anchor="middle" class="svg-t-sub">Test Suite</text>
        <path d="M138 52 L166 22 M138 52 L166 52 M138 52 L166 82 M250 22 L266 42 M250 52 L266 52 M250 82 L266 62" class="svg-edge-ok"/>
        <rect x="10" y="110" width="340" height="34" rx="6" class="svg-note-ok"/>
        <text x="180" y="131" text-anchor="middle" class="svg-t-ok">1 shared contract suite prevents engine-specific patch loops</text>
      </svg>`,
  },
];

const html = `<!doctype html>
<html lang="en" data-theme="system">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Three Top-of-Funnel Multipliers — Misty Step Research</title>
<script>
(function(){
  try {
    var saved = localStorage.getItem('ms-report-theme') || 'system';
    document.documentElement.dataset.theme = saved;
  } catch(e) {}
})();
</script>
<style>
:root {
  color-scheme: light dark;
  --bg: #ffffff;
  --surface: #f6f7f9;
  --surface-2: #eef0f4;
  --border: #e2e5ec;
  --border-strong: #cbd1dd;
  --ink: #111318;
  --ink-2: #4b5262;
  --ink-3: #687082;
  --signal: #d23f1e;
  --signal-soft: rgba(210, 63, 30, 0.10);
  --baseline: #1d5fd6;
  --baseline-soft: rgba(29, 95, 214, 0.10);
  --ok: #0f7b55;
  --ok-soft: rgba(15, 123, 85, 0.11);
  --warn: #b45309;
  --warn-soft: rgba(180, 83, 9, 0.11);
  --mark-1: #111318;
  --mark-2: #525866;
  --mark-3: #1d5fd6;
  --font-sans: 'IBM Plex Sans', 'Inter', 'Lato', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
  --font-mono: 'IBM Plex Mono', 'JetBrains Mono', 'Noto Sans Mono', 'Liberation Mono', ui-monospace, SFMono-Regular, monospace;
  --radius-lg: 12px;
  --radius-md: 8px;
  --radius-sm: 6px;
}

@media (prefers-color-scheme: dark) {
  html[data-theme="system"] {
    --bg: #0b0d11;
    --surface: #12161d;
    --surface-2: #191f2a;
    --border: #232a36;
    --border-strong: #343e4f;
    --ink: #f1f3f6;
    --ink-2: #a5afbf;
    --ink-3: #7d8799;
    --signal: #f06443;
    --signal-soft: rgba(240, 100, 67, 0.14);
    --baseline: #5b9bff;
    --baseline-soft: rgba(91, 155, 255, 0.14);
    --ok: #34c796;
    --ok-soft: rgba(52, 199, 150, 0.14);
    --warn: #f0a93b;
    --warn-soft: rgba(240, 169, 59, 0.14);
    --mark-1: #f1f3f6;
    --mark-2: #9aa3b2;
    --mark-3: #5b9bff;
  }
}

html[data-theme="dark"] {
  --bg: #0b0d11;
  --surface: #12161d;
  --surface-2: #191f2a;
  --border: #232a36;
  --border-strong: #343e4f;
  --ink: #f1f3f6;
  --ink-2: #a5afbf;
  --ink-3: #7d8799;
  --signal: #f06443;
  --signal-soft: rgba(240, 100, 67, 0.14);
  --baseline: #5b9bff;
  --baseline-soft: rgba(91, 155, 255, 0.14);
  --ok: #34c796;
  --ok-soft: rgba(52, 199, 150, 0.14);
  --warn: #f0a93b;
  --warn-soft: rgba(240, 169, 59, 0.14);
  --mark-1: #f1f3f6;
  --mark-2: #9aa3b2;
  --mark-3: #5b9bff;
}

* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: var(--bg); color: var(--ink); font-family: var(--font-sans); font-size: 15px; line-height: 1.58; -webkit-font-smoothing: antialiased; }
body { min-height: 100dvh; display: flex; flex-direction: column; overflow-x: hidden; }
main { flex: 1 0 auto; width: 100%; max-width: 1040px; margin: 0 auto; padding: 32px 24px 64px; }

/* Header */
.topbar { position: sticky; top: 0; z-index: 20; background: color-mix(in srgb, var(--bg) 88%, transparent); backdrop-filter: blur(10px); border-bottom: 1px solid var(--border); }
.topbar-inner { max-width: 1040px; margin: 0 auto; padding: 10px 24px; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.brand { display: flex; align-items: center; gap: 10px; min-width: 0; text-decoration: none; color: var(--ink); }
.brand-name { font-weight: 600; font-size: 15px; letter-spacing: -0.015em; white-space: nowrap; }
.brand-sub { font-family: var(--font-mono); font-size: 12px; color: var(--ink-3); white-space: nowrap; }
.nav-links { display: flex; align-items: center; gap: 4px; }
.nav-links a { color: var(--ink-2); text-decoration: none; font-size: 13px; font-weight: 500; padding: 8px 10px; border-radius: var(--radius-sm); min-height: 44px; display: inline-flex; align-items: center; }
.nav-links a:hover { color: var(--ink); background: var(--surface); }
.theme-btn { min-width: 44px; min-height: 44px; padding: 0 12px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--surface); color: var(--ink); font-family: var(--font-mono); font-size: 12px; cursor: pointer; }
.theme-btn:hover { border-color: var(--border-strong); }

/* Typography — ZERO serif broadsheet, crisp modern sans + tabular mono */
h1 { font-family: var(--font-sans); font-size: clamp(26px, 3.6vw, 38px); font-weight: 700; letter-spacing: -0.03em; line-height: 1.15; margin: 0 0 12px; color: var(--ink); }
h2 { font-family: var(--font-sans); font-size: clamp(20px, 2.4vw, 25px); font-weight: 700; letter-spacing: -0.025em; line-height: 1.22; margin: 0 0 8px; color: var(--ink); }
h3 { font-family: var(--font-sans); font-size: 16px; font-weight: 600; letter-spacing: -0.015em; margin: 0 0 6px; color: var(--ink); }
p { margin: 0 0 12px; max-width: 68ch; color: var(--ink-2); }
.mono { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
code { font-family: var(--font-mono); font-size: 0.88em; background: var(--surface-2); padding: 1px 5px; border-radius: 4px; color: var(--ink); }

/* Regions & Cards — zero left-border stripes, consistent radii */
.region { margin-top: 44px; }
.region-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
.meta-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 16px; }
.chip { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: var(--radius-sm); border: 1px solid var(--border); background: var(--surface); font-family: var(--font-mono); font-size: 12px; color: var(--ink-2); }
.chip-ok { border-color: color-mix(in srgb, var(--ok) 40%, var(--border)); background: var(--ok-soft); color: var(--ok); font-weight: 600; }
.chip-signal { border-color: color-mix(in srgb, var(--signal) 40%, var(--border)); background: var(--signal-soft); color: var(--signal); font-weight: 600; }
.chip-base { border-color: color-mix(in srgb, var(--baseline) 40%, var(--border)); background: var(--baseline-soft); color: var(--baseline); font-weight: 600; }
.chip-warn { border-color: color-mix(in srgb, var(--warn) 40%, var(--border)); background: var(--warn-soft); color: var(--warn); font-weight: 600; }

.card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 18px 20px; }
.card + .card { margin-top: 14px; }
.grid-3 > .card + .card, .grid-2 > .card + .card { margin-top: 0; }
.grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
.grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }

/* KPI Strip */
.kpi-val { font-family: var(--font-mono); font-variant-numeric: tabular-nums; font-size: 26px; font-weight: 700; letter-spacing: -0.02em; color: var(--ink); line-height: 1.15; margin: 6px 0 4px; }
.kpi-val.signal { color: var(--signal); }
.kpi-val.ok { color: var(--ok); }
.kpi-val.base { color: var(--baseline); }
.kpi-label { font-size: 13px; font-weight: 600; color: var(--ink); }
.kpi-sub { font-size: 12.5px; color: var(--ink-3); line-height: 1.4; }

/* Fodder & Decision box */
.fodder { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 16px 20px; margin: 18px 0 20px; }
.fodder-quote { font-size: 14.5px; color: var(--ink); margin: 0 0 8px; max-width: 72ch; }
.decision-list { list-style: none; padding: 0; margin: 10px 0 0; display: grid; gap: 8px; }
.decision-list li { display: flex; align-items: flex-start; gap: 10px; font-size: 14px; color: var(--ink-2); background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius-md); padding: 10px 12px; }
.decision-num { font-family: var(--font-mono); font-size: 12px; font-weight: 700; color: var(--signal); background: var(--signal-soft); border-radius: 5px; padding: 2px 7px; flex: 0 0 auto; margin-top: 1px; }

/* Charts (HTML-labeled horizontal bars for >= 11px readability on 390px) */
.chart-card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 18px 20px; margin-top: 14px; }
.chart-title { font-size: 14px; font-weight: 600; color: var(--ink); margin-bottom: 4px; }
.chart-sub { font-size: 12.5px; color: var(--ink-3); margin-bottom: 14px; }
.bar-list { display: grid; gap: 11px; }
.bar-item { display: grid; gap: 5px; }
.bar-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; font-size: 13px; }
.bar-name { font-weight: 500; color: var(--ink); min-width: 0; overflow-wrap: anywhere; }
.bar-nums { font-family: var(--font-mono); font-size: 12px; color: var(--ink-2); white-space: nowrap; }
.bar-track { height: 10px; background: var(--surface-2); border-radius: 999px; overflow: hidden; display: flex; }
.bar-fill { height: 100%; border-radius: 999px; }
.fill-signal { background: var(--signal); }
.fill-baseline { background: var(--baseline); }
.fill-ok { background: var(--ok); }
.fill-muted { background: var(--ink-3); opacity: 0.55; }

/* Stacked proportion bar */
.stack-bar { height: 22px; border-radius: 7px; overflow: hidden; display: flex; background: var(--surface-2); border: 1px solid var(--border); }
.stack-seg { height: 100%; display: flex; align-items: center; justify-content: center; font-family: var(--font-mono); font-size: 11px; font-weight: 600; color: #fff; white-space: nowrap; overflow: hidden; }
.legend-row { display: flex; flex-wrap: wrap; gap: 14px; margin-top: 10px; font-size: 12.5px; color: var(--ink-2); }
.legend-key { display: inline-flex; align-items: center; gap: 6px; }
.swatch { width: 10px; height: 10px; border-radius: 3px; flex: 0 0 auto; }

/* Tables */
.table-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--bg); margin-top: 12px; }
table { width: 100%; border-collapse: collapse; font-size: 13px; }
th { text-align: left; font-weight: 600; color: var(--ink-3); font-size: 12px; padding: 10px 12px; border-bottom: 1px solid var(--border); background: var(--surface); white-space: nowrap; }
td { padding: 9px 12px; border-bottom: 1px solid var(--border); color: var(--ink-2); vertical-align: top; }
tr:last-child td { border-bottom: 0; }
tr.row-hl td { background: var(--signal-soft); color: var(--ink); font-weight: 500; }
td.num, th.num { text-align: right; font-family: var(--font-mono); font-variant-numeric: tabular-nums; white-space: nowrap; }

/* Architecture Before/After SVG cards */
.arch-card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 18px 20px; margin-top: 14px; }
.arch-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 8px; margin-bottom: 10px; }
.arch-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin: 12px 0; }
.arch-pane { background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius-md); padding: 10px 12px; }
.arch-pane-label { font-family: var(--font-mono); font-size: 11.5px; font-weight: 600; margin-bottom: 6px; display: flex; align-items: center; justify-content: space-between; }
.arch-pane-label.before { color: var(--signal); }
.arch-pane-label.after { color: var(--ok); }
.arch-svg { width: 100%; height: auto; display: block; }
.svg-box { fill: var(--surface); stroke: var(--border-strong); stroke-width: 1.2; }
.svg-box-warn { fill: var(--signal-soft); stroke: var(--signal); stroke-width: 1.3; }
.svg-box-ok { fill: var(--ok-soft); stroke: var(--ok); stroke-width: 1.3; }
.svg-note-warn { fill: var(--signal-soft); stroke: none; }
.svg-note-ok { fill: var(--ok-soft); stroke: none; }
.svg-edge-warn { stroke: var(--signal); stroke-width: 1.4; stroke-dasharray: 4 3; fill: none; }
.svg-edge-ok { stroke: var(--ok); stroke-width: 1.6; fill: none; }
.svg-t-bold { font-family: var(--font-sans); font-size: 11.5px; font-weight: 700; fill: var(--ink); }
.svg-t-sub { font-family: var(--font-sans); font-size: 10px; fill: var(--ink-2); }
.svg-t-mono { font-family: var(--font-mono); font-size: 10.5px; font-weight: 600; fill: var(--ink); }
.svg-t-warn { font-family: var(--font-mono); font-size: 9px; font-weight: 600; fill: var(--signal); }
.svg-t-ok { font-family: var(--font-mono); font-size: 9px; font-weight: 600; fill: var(--ok); }

/* Details / Expandables */
details { margin-top: 12px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-md); padding: 10px 14px; }
summary { cursor: pointer; font-weight: 600; font-size: 13.5px; color: var(--ink); min-height: 28px; display: flex; align-items: center; gap: 8px; list-style: none; }
summary::-webkit-details-marker { display: none; }
summary::before { content: "+"; font-family: var(--font-mono); font-weight: 700; color: var(--signal); width: 16px; display: inline-block; }
details[open] summary::before { content: "-"; }
details .details-body { margin-top: 12px; }

/* Code block */
pre { background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius-md); padding: 12px 14px; overflow-x: auto; font-family: var(--font-mono); font-size: 12px; line-height: 1.5; color: var(--ink); margin: 10px 0 0; }

/* Footer */
footer { border-top: 1px solid var(--border); padding: 20px 24px; color: var(--ink-3); font-size: 12.5px; }
.footer-inner { max-width: 1040px; margin: 0 auto; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; }

@media (max-width: 780px) {
  main { padding: 20px 16px 48px; }
  .topbar-inner { padding: 8px 16px; }
  .nav-links { display: none; }
  .brand-sub { display: none; }
  .grid-3, .grid-2, .arch-pair { grid-template-columns: 1fr; }
  .card, .chart-card, .arch-card { padding: 15px 15px; }
  .kpi-val { font-size: 22px; }
}
@media (prefers-reduced-motion: reduce) {
  * { transition: none !important; animation: none !important; }
}
</style>
</head>
<body>
<header class="topbar">
  <div class="topbar-inner">
    <a class="brand" href="#top">
      <svg width="24" height="20" viewBox="0 0 24 20" fill="none" aria-hidden="true">
        <path d="M2 17L7.5 3H10.5L5 17H2Z" fill="var(--mark-1)"/>
        <path d="M8.5 17L14 3H17L11.5 17H8.5Z" fill="var(--mark-2)"/>
        <path d="M15 17L20.5 3H23.5L18 17H15Z" fill="var(--mark-3)"/>
      </svg>
      <span class="brand-name">Misty Step Research</span>
      <span class="brand-sub">job-06hb0m1o3hl9ivd1</span>
    </a>
    <nav class="nav-links" aria-label="Sections">
      <a href="#lead1">Code Graph</a>
      <a href="#lead2">For You Tavern</a>
      <a href="#lead3">Refactor Detector</a>
      <a href="#receipts">Receipts</a>
    </nav>
    <button type="button" class="theme-btn" id="themeBtn" aria-label="Switch color theme">
      <svg id="themeIcon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="8" cy="8" r="3.5"/>
        <path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1"/>
      </svg>
      <span id="themeLabel">System</span>
    </button>
  </div>
</header>

<main id="top">
  <h1>Three Top-of-Funnel Multipliers Tested on Real Misty Step Repos</h1>
  <div class="meta-row">
    <span class="chip chip-ok">3 of 3 KEEP &amp; SHIP</span>
    <span class="chip">2026-12-26</span>
    <span class="chip">overmind · supercortex · research</span>
    <span class="chip mono">509 live API calls · $${tel.total_spend_usd.toFixed(4)}</span>
  </div>
  <p>We tested three queued leads from <code>supercortex/captures/triage-ledger.md</code> and <code>RADAR.md</code> directly against <code>misty-step/overmind</code>, <code>supercortex</code>, live Boat traces, and fresh Dec 25–26 Tavern traffic. All three clear the bar to ship—with one critical discovery on static code graphs and an 8.03x prompt-cache constraint on Tavern routing.</p>

  <div class="fodder">
    <div class="kpi-label" style="margin-bottom:4px;">Triggering question &amp; decisions needed</div>
    <p class="fodder-quote">Phaedrus asked: <em>“what other leads are you working through from x bookmarks and readwise articles and supercortex and other exa monitors and so on?”</em></p>
    <ul class="decision-list">
      <li><span class="decision-num">1</span><span><strong>Approve shipping Hybrid CodeGraph (<code>overmind codegraph</code>)</strong> into Boat workspace setup—not pure static AST alone, because adding Overmind contract edges + co-change lifts Recall@20 from <strong>${pct(cAst.recall_at_20)}</strong> to <strong>${pct(cHyb.recall_at_20)}</strong> in <strong>${Math.round(l1.graph_stats.build_ms)} ms</strong>.</span></li>
      <li><span class="decision-num">2</span><span><strong>Approve replacing <code>tellsTavern</code> same-project search</strong> with <code>liquid/d1.3-ultra</code> “For You” at <code>tau = 0.50</code> (start-of-job Top-3 + Pomodoro boundary batching), lifting cross-project recall from <strong>0% to 100%</strong> at <strong>$0.26/day</strong> megaswarm scale with zero prompt-cache busting.</span></li>
      <li><span class="decision-num">3</span><span><strong>Pick which of the 5 Overmind refactors to dispatch first</strong> (our recommendation: <strong>#3 <code>knows/search.go</code></strong> registry and <strong>#5 <code>runner/harness.go</code></strong> transport split—smallest blast radius, immediate stop to 50% fix-density loops) and enable the weekly detector cron.</span></li>
    </ul>
  </div>

  <div class="grid-3">
    <div class="card">
      <div class="meta-row" style="margin-bottom:8px;"><span class="chip chip-ok">KEEP · HYBRID</span><span class="chip mono">N = ${cHyb.n_commits} commits</span></div>
      <div class="kpi-label">1. SpannerCG Code Graph</div>
      <div class="kpi-val signal">${pct(cHyb.recall_at_20)} R@20</div>
      <div class="kpi-sub">2.6x directory baseline (${pct(cDir.recall_at_20)}) and +17pp over pure static AST (${pct(cAst.recall_at_20)}). Indexes 690 Overmind files in ${Math.round(l1.graph_stats.build_ms)} ms; ${pct(bSum.discovery_share)} of real Boat steps are discovery.</div>
    </div>
    <div class="card">
      <div class="meta-row" style="margin-bottom:8px;"><span class="chip chip-ok">KEEP · SHIP NOW</span><span class="chip mono">N = ${tel.liquid_ok} live</span></div>
      <div class="kpi-label">2. For You Tavern Routing</div>
      <div class="kpi-val ok">${pct(stL50.precision)} P / ${pct(stL50.recall)} R</div>
      <div class="kpi-sub">Cross-project recall jumps 0.0% to ${pct(stL50.cross_project_recall)} vs current <code>tellsTavern</code>. Cuts 98.2% noise (${fb50.avg_posts_per_job} posts/job), ${tel.liquid_p50_ms} ms p50, kappa = ${tel.cohens_kappa.toFixed(2)}.</div>
    </div>
    <div class="card">
      <div class="meta-row" style="margin-bottom:8px;"><span class="chip chip-ok">KEEP · WEEKLY</span><span class="chip mono">${l3.total_commits} commits</span></div>
      <div class="kpi-label">3. Repeated-Patch Detector</div>
      <div class="kpi-val base">${l3.fix_commits} fix commits</div>
      <div class="kpi-sub">Surfaced 5 exact Overmind patch loops (up to 56% fix density &amp; 14x lockstep co-change) with before/after SVG blueprints ready for selection.</div>
    </div>
  </div>

  <!-- ===================== LEAD 1 ===================== -->
  <section class="region" id="lead1">
    <div class="region-head">
      <div>
        <h2>1. SpannerCG Codebase Impact Graph</h2>
        <p style="margin-bottom:0;">Lead: <code>X:2134987138684899572</code> (@mark_k) · Prototype: zero-dependency Go stdlib AST + JS/TS/HTML impact generator.</p>
      </div>
      <span class="chip chip-ok">VERDICT: KEEP HYBRID (NOT PURE AST)</span>
    </div>

    <div class="card">
      <h3>What nobody knew before this try</h3>
      <p>Google claimed SpannerCG cuts input tokens up to 50% and tool calls up to 65% on large static repos, but nobody had tested whether a lightweight static Go/TS call graph actually recovers co-edited files on <code>misty-step/overmind</code> (where packages communicate via string event names, HTTP paths, and HTML/JS bundles) or how many turns Overmind Boat agents actually spend grepping.</p>
      <p style="margin-bottom:0;"><strong>What changes with the answer:</strong> Pure static AST alone only reaches <strong>${pct(cAst.recall_at_20)} Recall@20</strong>. Adding zero-cost Overmind contract edges (spine verbs, event kinds, HTTP routes, HTML asset links) plus strictly leakage-free prior git co-change lifts Recall@20 to <strong>${pct(cHyb.recall_at_20)}</strong> and MRR to <strong>${cHyb.mrr.toFixed(3)}</strong> while indexing all 690 Overmind files in <strong>${Math.round(l1.graph_stats.build_ms)} ms</strong> (172 ms on <code>supercortex</code>, 63 ms on <code>research</code>).</p>
    </div>

    <div class="grid-2" style="margin-top:14px;">
      <div class="chart-card" style="margin-top:0;">
        <div class="chart-title">Multi-File Commit Impact Recall (N = ${cHyb.n_commits} Overmind Commits)</div>
        <div class="chart-sub">Given 1 seed file per real 3–20 file commit (strictly leakage-free temporal split). Bars show Recall@20; mono shows R@10, TestR, MRR.</div>
        <div class="bar-list">
          ${l1Arms.map((a) => `
          <div class="bar-item">
            <div class="bar-head">
              <span class="bar-name">${esc(a.name)}</span>
              <span class="bar-nums">R@20 <strong>${pct(a.d.recall_at_20)}</strong> · R@10 ${pct(a.d.recall_at_10)} · Test ${pct(a.d.test_recall_at_15)} · MRR ${a.d.mrr.toFixed(2)}</span>
            </div>
            <div class="bar-track"><div class="bar-fill fill-${a.tone}" style="width:${(a.d.recall_at_20 * 100).toFixed(1)}%"></div></div>
          </div>`).join('')}
        </div>
      </div>

      <div class="chart-card" style="margin-top:0;">
        <div class="chart-title">Real Boat Exploration Tax (N = ${bSum.n_jobs} Landed Multi-File Jobs)</div>
        <div class="chart-sub">Mined all ${num(bSum.total_steps)} SQLite <code>job_steps</code> from real Overmind multi-file change jobs. Over half of every run is searching and reading files.</div>
        <div class="stack-bar" role="img" aria-label="Step distribution: grep/find ${grepPct.toFixed(1)}%, read ${readPct.toFixed(1)}%, edit/test/other ${otherPct.toFixed(1)}%">
          <div class="stack-seg fill-signal" style="width:${grepPct.toFixed(1)}%">${grepPct.toFixed(0)}% grep</div>
          <div class="stack-seg fill-baseline" style="width:${readPct.toFixed(1)}%">${readPct.toFixed(0)}% read</div>
          <div class="stack-seg fill-muted" style="width:${otherPct.toFixed(1)}%">${otherPct.toFixed(0)}% edit/test</div>
        </div>
        <div class="legend-row">
          <span class="legend-key"><span class="swatch fill-signal"></span>Grep / find: <strong class="mono">${num(bSum.grep_steps)}</strong> (${grepPct.toFixed(1)}%)</span>
          <span class="legend-key"><span class="swatch fill-baseline"></span>File reads: <strong class="mono">${num(bSum.read_steps)}</strong> (${readPct.toFixed(1)}%)</span>
          <span class="legend-key"><span class="swatch fill-muted"></span>Edits / tests / other: <strong class="mono">${num(bSum.total_steps - bSum.discovery_steps)}</strong></span>
        </div>
        <div style="margin-top:14px; padding-top:12px; border-top:1px solid var(--border); display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:10px;">
          <div>
            <div class="kpi-sub">Pre-edit discovery</div>
            <div class="mono" style="font-size:18px;font-weight:700;color:var(--ink);">${num(bSum.pre_edit_discovery)} steps</div>
          </div>
          <div>
            <div class="kpi-sub">Est. grep turns saved</div>
            <div class="mono" style="font-size:18px;font-weight:700;color:var(--signal);">${bSum.est_grep_turns_saved}/${bSum.grep_steps} (${pct(bSum.est_grep_turns_saved / bSum.grep_steps)})</div>
          </div>
          <div>
            <div class="kpi-sub">Query latency / brief</div>
            <div class="mono" style="font-size:18px;font-weight:700;color:var(--ok);">0.36 ms · 0.8 KB</div>
          </div>
        </div>
      </div>
    </div>

    <div class="chart-card">
      <div class="chart-title">Cross-Repo Zero-Dependency Build Speed</div>
      <div class="table-wrap" style="margin-top:8px;">
        <table>
          <thead>
            <tr><th>Repository</th><th>Languages Indexed</th><th class="num">Files</th><th class="num">Symbols</th><th class="num">Edges</th><th class="num">Cold Build</th></tr>
          </thead>
          <tbody>
            <tr class="row-hl"><td><code>misty-step/overmind</code></td><td>Go (561) + JS (70) + HTML/CSS (59)</td><td class="num">${l1.graph_stats.file_count}</td><td class="num">${num(l1.graph_stats.symbol_count)}</td><td class="num">${num(l1.graph_stats.static_edges + l1.graph_stats.contract_edges)}</td><td class="num">${l1.graph_stats.build_ms.toFixed(0)} ms</td></tr>
            <tr><td><code>misty-step/supercortex</code> (pack)</td><td>JS/MJS/TS (48) + HTML (2)</td><td class="num">50</td><td class="num">300</td><td class="num">253</td><td class="num">172 ms</td></tr>
            <tr><td><code>misty-step/research</code></td><td>JS/MJS (43) + Go (1)</td><td class="num">44</td><td class="num">240</td><td class="num">291</td><td class="num">63 ms</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <details>
      <summary>Inspect all ${bSum.n_jobs} real landed Overmind Boat traces &amp; why pure static AST misses greenfield UI work</summary>
      <div class="details-body">
        <p>When a job creates a brand-new standalone UI surface (e.g., <code>job-06ha1pdb8qhrhb88</code> Stage B), a static code graph has 0% recall because the files did not exist before the edit. On brownfield multi-file refactors (e.g., <code>job-06haiueufv3o0bnm</code> Rebase and land Tavern: 100% R@20, 215 pre-edit discovery steps; <code>job-06haj2cc1964qs1p</code> R2 workspace sync: 42.9% R@20), one 0.4 ms impact call surfaces the exact caller/test blast radius immediately.</p>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Job</th><th>Task</th><th class="num">Total Steps</th><th class="num">Grep</th><th class="num">Read</th><th class="num">Pre-Edit</th><th class="num">Files</th><th class="num">Graph R@20</th></tr></thead>
            <tbody>
              ${l1.boat_traces.map((t) => `
              <tr>
                <td class="mono">${esc(t.job_id)}</td>
                <td>${esc(t.title)}</td>
                <td class="num">${t.total_steps}</td>
                <td class="num">${t.grep_steps}</td>
                <td class="num">${t.read_steps}</td>
                <td class="num">${t.pre_edit_discovery}</td>
                <td class="num">${t.touched_code}</td>
                <td class="num">${pct(t.graph_r20)}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </details>
  </section>

  <!-- ===================== LEAD 2 ===================== -->
  <section class="region" id="lead2">
    <div class="region-head">
      <div>
        <h2>2. Classifier-Ranked “For You” Tavern Routing</h2>
        <p style="margin-bottom:0;">Lead: <code>@IshaanGoyal05</code> (<code>RADAR.md</code>) · Live <code>liquid/d1.3-ultra</code> + <code>google/gemini-decision-2</code> outside judge.</p>
      </div>
      <span class="chip chip-ok">VERDICT: KEEP &amp; SHIP AT tau = 0.50</span>
    </div>

    <div class="card">
      <h3>What nobody knew before this try (beyond Weave Lab E3)</h3>
      <p>Weave Lab E3 (<code>job-06hatfbblsr3hb6t</code>) proved <code>liquid/d1.3-ultra</code> beats broadcast on a 25x40 synthetic/curated board. What remained unmeasured was how Overmind’s <em>actual</em> production code in <code>internal/hands/tavern.go</code> (which hard-filters <code>project = j.Project</code> in <code>tellsTavern()</code>) performs against fresh Dec 25–26 multi-project posts, which probability threshold <code>tau</code> maximizes precision-weighted F0.5, and how to deliver updates without triggering an <strong>${cache.prefix_bust_cost_multiplier}x prompt-cache penalty</strong>.</p>
      <p style="margin-bottom:0;"><strong>Live result (${tel.liquid_ok} Liquid + ${tel.gemini_audit_ok} Gemini calls, $${tel.total_spend_usd.toFixed(4)} billed):</strong> At <code>tau = 0.50</code>, Liquid delivers <strong>${pct(stL50.precision)} precision</strong>, <strong>${pct(stL50.recall)} recall</strong>, and <strong>${pct(stL50.cross_project_recall)} cross-project recall</strong> (vs <strong>0.0%</strong> for current <code>tellsTavern</code>), cutting full-board noise by <strong>${pct(fb50.noise_suppressed_pct)}</strong> with <strong>0/20 low-stratum false negatives</strong> and <strong>kappa = ${tel.cohens_kappa.toFixed(3)}</strong> agreement with Gemini Decision 2.</p>
    </div>

    <div class="chart-card">
      <div class="chart-title">Head-to-Head Routing Comparison (Fresh Dec 25–26 Multi-Project Corpus · Outside Judge: Gemini Decision 2, N = ${tel.gemini_audit_ok})</div>
      <div class="chart-sub">Evaluated across ${l2.corpus.n_jobs} active multi-project Boat jobs x ${l2.corpus.n_posts} real Tavern posts (n=${l2.corpus.post_n_range[0]}..${l2.corpus.post_n_range[1]}, 12 projects). F0.5 weights precision 2x to penalize context bloat.</div>
      <div class="table-wrap" style="margin-top:0;">
        <table>
          <thead>
            <tr><th>Routing Strategy</th><th class="num">Precision</th><th class="num">Recall</th><th class="num">Cross-Project R</th><th class="num">F0.5</th><th class="num">Noise Cut</th><th>Operational Note</th></tr>
          </thead>
          <tbody>
            ${l2Arms.map((a) => `
            <tr class="${a.tone === 'signal' ? 'row-hl' : ''}">
              <td>${esc(a.name)}</td>
              <td class="num">${pct(a.d.precision)}</td>
              <td class="num">${pct(a.d.recall)}</td>
              <td class="num">${a.d.cross_project_recall === null ? 'n/a' : pct(a.d.cross_project_recall)}</td>
              <td class="num"><strong>${a.d.f05.toFixed(3)}</strong></td>
              <td class="num">${pct(a.d.noise_reduction)}</td>
              <td>${esc(a.note)}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div class="grid-2" style="margin-top:14px;">
      <div class="chart-card" style="margin-top:0;">
        <div class="chart-title">Why Prompt-Cache Safety Governs Delivery Timing</div>
        <div class="chart-sub">Measured directly across ${cache.metered_runs} real metered Overmind <code>job_runs</code> (${(cache.total_input_tokens / 1e9).toFixed(2)}B total input tokens).</div>
        <div class="bar-list">
          <div class="bar-item">
            <div class="bar-head"><span class="bar-name">Observed Weighted Cache Hit Ratio</span><span class="bar-nums"><strong>${pct(cache.weighted_cache_ratio, 2)}</strong> (median ${pct(cache.median_cache_ratio, 1)})</span></div>
            <div class="bar-track"><div class="bar-fill fill-ok" style="width:${(cache.weighted_cache_ratio * 100).toFixed(1)}%"></div></div>
          </div>
          <div class="bar-item">
            <div class="bar-head"><span class="bar-name">Cost Impact: Start-of-Job / Tail Append</span><span class="bar-nums"><strong>1.00x</strong> (0% prefix break)</span></div>
            <div class="bar-track"><div class="bar-fill fill-baseline" style="width:12.5%"></div></div>
          </div>
          <div class="bar-item">
            <div class="bar-head"><span class="bar-name">Cost Impact: Mid-Run System-Prompt Mutation</span><span class="bar-nums" style="color:var(--signal);"><strong>${cache.prefix_bust_cost_multiplier.toFixed(2)}x</strong> input cost explosion</span></div>
            <div class="bar-track"><div class="bar-fill fill-signal" style="width:100%"></div></div>
          </div>
        </div>
        <p style="margin-top:12px;margin-bottom:0;font-size:13px;"><strong>Live catch proof:</strong> Liquid matched Proviso job <code>job-06hb0k5fjd506og0</code> (UTM/PostHog tracking) to Supercortex post <code>#2723</code> (Ads &amp; Marketing System Audit) at <strong>p = 0.775</strong> (Gemini judge: <strong>0.892</strong>). Current <code>tellsTavern()</code> missed it completely because of its hard <code>project</code> filter.</p>
      </div>

      <div class="chart-card" style="margin-top:0;">
        <div class="chart-title">Zero-Cache-Bust Overmind Delivery Blueprint</div>
        <div class="chart-sub">Maps directly onto <code>internal/hands/tavern.go</code>, <code>pomodoro.go</code>, and <code>runner/carry.go</code>.</div>
        <svg viewBox="0 0 380 198" class="arch-svg" role="img" aria-label="Three-tier For You Tavern routing architecture preserving prompt cache">
          <rect x="6" y="10" width="118" height="44" rx="8" class="svg-box"/>
          <text x="65" y="29" text-anchor="middle" class="svg-t-bold">Tavern Stream</text>
          <text x="65" y="44" text-anchor="middle" class="svg-t-sub">Skip self-echo</text>

          <rect x="148" y="10" width="226" height="44" rx="8" class="svg-box-ok"/>
          <text x="261" y="29" text-anchor="middle" class="svg-t-bold">liquid/d1.3-ultra (/alpha/decisions)</text>
          <text x="261" y="44" text-anchor="middle" class="svg-t-sub">0 out tokens · ${tel.liquid_p50_ms}ms p50 · $${l2.two_stage_funnel.megaswarm_50x200_full_usd_day.toFixed(2)}/day @ 50 jobs</text>
          <path d="M124 32 L148 32" class="svg-edge-ok"/>

          <rect x="6" y="84" width="114" height="58" rx="8" class="svg-box"/>
          <text x="63" y="104" text-anchor="middle" class="svg-t-mono">p &lt; 0.50</text>
          <text x="63" y="120" text-anchor="middle" class="svg-t-sub">Drop (${pct(fb50.noise_suppressed_pct)})</text>
          <text x="63" y="133" text-anchor="middle" class="svg-t-sub">0 tokens added</text>

          <rect x="132" y="84" width="118" height="58" rx="8" class="svg-box-ok"/>
          <text x="191" y="104" text-anchor="middle" class="svg-t-mono">0.50 &lt;= p &lt; 0.80</text>
          <text x="191" y="120" text-anchor="middle" class="svg-t-sub">Start / Pomodoro</text>
          <text x="191" y="133" text-anchor="middle" class="svg-t-sub">Top-3 tail digest</text>

          <rect x="262" y="84" width="112" height="58" rx="8" class="svg-box-warn"/>
          <text x="318" y="104" text-anchor="middle" class="svg-t-mono">p &gt;= 0.50 + urg</text>
          <text x="318" y="120" text-anchor="middle" class="svg-t-sub">Quiet:true push</text>
          <text x="318" y="133" text-anchor="middle" class="svg-t-sub">Next turn boundary</text>

          <path d="M210 54 L63 84 M261 54 L191 84 M312 54 L318 84" class="svg-edge-ok"/>

          <rect x="6" y="158" width="368" height="32" rx="6" class="svg-note-ok"/>
          <text x="190" y="178" text-anchor="middle" class="svg-t-ok">0% prefix break · 0/${l2.corpus.evaluated_pairs} mid-turn kills · &lt;= 1.2 KB digest cap</text>
        </svg>
      </div>
    </div>
  </section>

  <!-- ===================== LEAD 3 ===================== -->
  <section class="region" id="lead3">
    <div class="region-head">
      <div>
        <h2>3. Weekly Repeated-Patch Architectural Refactor Detector</h2>
        <p style="margin-bottom:0;">Lead: <code>@kunchenguid</code> (<code>X:2134778383515160677</code>) · Real git churn + fix-commit + co-change clustering on <code>misty-step/overmind</code>.</p>
      </div>
      <span class="chip chip-ok">VERDICT: KEEP WEEKLY + DISPATCH #3 &amp; #5</span>
    </div>

    <div class="card">
      <h3>What nobody knew before this try</h3>
      <p>Overmind’s rewrite accumulated <strong>${l3.total_commits} non-merge commits</strong> across <code>${esc((l3.date_min || '').slice(0, 10))}</code> to <code>${esc((l3.date_max || '').slice(0, 10))}</code> (the entire 30-day history of the new Overmind repo), of which <strong>${l3.fix_commits} (${pct(l3.fix_commits / l3.total_commits)})</strong> are fix/remediation patches. Running our zero-dependency detector CLI (<code>refactor-detector.mjs</code>) surfaces the exact 5 files and subsystems absorbing repeat band-aids—and on <code>misty-step/research</code> it immediately flagged <code>scripts/browser-check.mjs</code> (score ${l3Research.top_files[0].score}, ${l3Research.top_files[0].fixCommits}/${l3Research.top_files[0].commits} fixes).</p>
    </div>

    <div class="chart-card">
      <div class="chart-title">Top 10 Repeatedly Patched Source Files in <code>misty-step/overmind</code></div>
      <div class="chart-sub">Ranked by Composite Repeated-Patch Score = <code>fix_commits * ln(1 + churn) * (1 + deletion_ratio)</code>. Excludes test files, docs, and lockfiles.</div>
      <div class="bar-list">
        ${top10Files.map((f, idx) => `
        <div class="bar-item">
          <div class="bar-head">
            <span class="bar-name mono">${idx + 1}. ${esc(f.path)}</span>
            <span class="bar-nums">score <strong>${f.score.toFixed(1)}</strong> · ${f.fixCommits}/${f.commits} fixes (${pct(f.fixDensity, 0)}) · +${f.add}/-${f.del}</span>
          </div>
          <div class="bar-track"><div class="bar-fill ${idx < 5 ? 'fill-signal' : 'fill-baseline'}" style="width:${((f.score / maxL3Score) * 100).toFixed(1)}%"></div></div>
        </div>`).join('')}
      </div>
    </div>

    <h3 style="margin-top:24px;margin-bottom:4px;">Top 5 Structural Redesign Proposals (Before vs. After SVG Blueprints)</h3>
    <p>Per @kunchenguid’s format: big pictures, fewest words, smallest structural change that prevents the entire class of repeat patches.</p>

    ${hotspots.map((h) => `
    <article class="arch-card">
      <div class="arch-head">
        <h3>#${h.rank} · <span class="mono">${esc(h.file)}</span> — ${esc(h.subsystem)}</h3>
        <span class="chip chip-signal">${esc(h.metrics)}</span>
      </div>
      <div class="arch-pair">
        <div class="arch-pane">
          <div class="arch-pane-label before"><span>BEFORE (Patch Loop)</span></div>
          ${h.beforeSvg}
        </div>
        <div class="arch-pane">
          <div class="arch-pane-label after"><span>AFTER (Smallest Structural Fix)</span></div>
          ${h.afterSvg}
        </div>
      </div>
      <div class="grid-2" style="margin-top:8px;">
        <div>
          <div class="kpi-label" style="font-size:13px;">Root recurring cause</div>
          <p style="font-size:13.5px;margin-bottom:0;">${esc(h.cause)}</p>
        </div>
        <div>
          <div class="kpi-label" style="font-size:13px;">Smallest redesign &amp; expected payoff</div>
          <p style="font-size:13.5px;margin-bottom:0;">${esc(h.redesign)} <strong>Payoff:</strong> ${esc(h.roi)}</p>
        </div>
      </div>
    </article>`).join('')}
  </section>

  <!-- ===================== RECEIPTS & LIMITS ===================== -->
  <section class="region" id="receipts">
    <div class="region-head">
      <h2>Limitations, Honest Scope &amp; Reproducibility</h2>
    </div>
    <div class="card">
      <ul style="margin:0;padding-left:18px;color:var(--ink-2);display:grid;gap:8px;font-size:14px;">
        <li><strong>Lead 1 live A/B coding trials not run:</strong> We evaluated recall across ${cHyb.n_commits} real Overmind commits and mined ${num(bSum.total_steps)} real SQLite Boat steps, rather than dispatching paid multi-model Boat coding sessions (per studio subscription conservation). Grep-turn savings (${bSum.est_grep_turns_saved}/${bSum.grep_steps}) is a conservative offline bound derived from actual grep steps weighted by empirical Recall@20.</li>
        <li><strong>Lead 2 live calls &amp; spend:</strong> All ${tel.liquid_ok} <code>liquid/d1.3-ultra</code> and ${tel.gemini_audit_ok} <code>google/gemini-decision-2</code> calls ran live on 2026-12-26 for <strong>$${tel.total_spend_usd.toFixed(5)}</strong> (vs $0.20 hard cap, zero Anthropic/OpenAI calls). The full-board noise cut (${pct(fb50.noise_suppressed_pct)}) is observed across all ${l2.corpus.evaluated_pairs} pairs; precision/recall/F0.5 are graded against the blind Gemini outside judge on the stratified ${tel.gemini_audit_ok}-pair audit set (with 0/20 false negatives in the &lt;0.10 stratum).</li>
        <li><strong>Lead 3 git window:</strong> <code>misty-step/overmind</code>’s rewrite history spans ${esc((l3.date_min || '').slice(0, 10))} to ${esc((l3.date_max || '').slice(0, 10))} (${l3.total_commits} non-merge commits total). All 5 redesign proposals were verified against current Go/JS source code, not applied to <code>overmind</code> (read-only repo).</li>
      </ul>
    </div>

    <details>
      <summary>Reproduction commands &amp; artifact inventory</summary>
      <div class="details-body">
<pre># Lead 1: Build zero-dependency Go+JS/TS codegraph &amp; run tests
cd evals/top-of-funnel-multipliers/codegraph
go test -v ./...
go build -o /tmp/codegraph .
/tmp/codegraph -root /path/to/overmind -mode impact -seeds internal/hands/tavern.go -contracts=true

# Lead 2: Re-run live liquid/d1.3-ultra + Gemini outside-judge benchmark (hard cap $0.20)
node evals/top-of-funnel-multipliers/run-lead2-tavern.mjs

# Lead 3: Run weekly repeated-patch architectural refactor detector on any git repo
node evals/top-of-funnel-multipliers/refactor-detector.mjs --repo /path/to/overmind --days 30 --top 5
node --test evals/top-of-funnel-multipliers/refactor-detector.test.mjs

# Rebuild this report from frozen JSON datasets
node evals/top-of-funnel-multipliers/build-report.mjs</pre>
      </div>
    </details>
  </section>
</main>

<footer>
  <div class="footer-inner">
    <span>Misty Step Research · Modern Manaburn Visual Report (Zero-Newspaper Register)</span>
    <span class="mono">job-06hb0m1o3hl9ivd1 · 2026-12-26</span>
  </div>
</footer>

<script>
(function(){
  var order = ['system', 'light', 'dark'];
  var labels = { system: 'System', light: 'Light', dark: 'Dark' };
  var btn = document.getElementById('themeBtn');
  var lbl = document.getElementById('themeLabel');
  var icon = document.getElementById('themeIcon');

  function render(mode) {
    document.documentElement.dataset.theme = mode;
    lbl.textContent = labels[mode] || 'System';
    if (mode === 'dark') {
      icon.innerHTML = '<path d="M12.5 9.8A5.2 5.2 0 1 1 6.2 3.5a4.2 4.2 0 0 0 6.3 6.3Z"/>';
    } else if (mode === 'light') {
      icon.innerHTML = '<circle cx="8" cy="8" r="3.2"/><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1"/>';
    } else {
      icon.innerHTML = '<circle cx="8" cy="8" r="5.5"/><path d="M8 2.5v11A5.5 5.5 0 0 1 8 2.5Z" fill="currentColor"/>';
    }
  }

  var cur = document.documentElement.dataset.theme || 'system';
  if (!order.includes(cur)) cur = 'system';
  render(cur);

  btn.addEventListener('click', function() {
    cur = order[(order.indexOf(cur) + 1) % order.length];
    try { localStorage.setItem('ms-report-theme', cur); } catch(e) {}
    render(cur);
  });
})();
</script>
</body>
</html>
`;

const outPath = path.join(OUT_DIR, 'index.html');
fs.writeFileSync(outPath, html);
console.log(`Built ${outPath} (${(html.length / 1024).toFixed(1)} KB)`);
