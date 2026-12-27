# Research v2: Visual-First Experiments, Canonical JSON Ledgers & Live RADAR Sync

1. Readers can scan real results on the index, inspect evidence in a workbench and retrieve the same numbers as JSON alongside current Radar recommendations.

## Why
Phaedrus reviewed `research.mistystep.io` and our 5-way design playground (`806d3454`) and set a clear, opinionated direction:
1. Drop fake journal cadence (`"Vol. 1, Issue 1"`): Misty Step publishes whenever we run an experiment. The core primitive is an **`Experiment`** adhering to the scientific method, readable visually by humans and ergonomically by agents (`/llms.txt` + `/experiments/<slug>.json`).
2. Cut text-heavy (`Marginalia`), skeuomorphic (`Folio`), and weak/atrocious generated emblems.
3. Drill into a razor-sharp, visual-first synthesis of **`Workbench` + `Index`** where every experiment card communicates its result visually *before* you click in.
4. Restore **`google/gemini-transcribe-1`** (primary STT) and **`deepseek/deepseek-v4.1-flash-1214`** (Value Lane) on live `/radar`.

## User Story
As a founder, engineer, or AI agent opening `https://research.mistystep.io`:
1. On the index, I scan every **`Experiment`** visually in seconds: title, ≤18-word takeaway, real data-backed graphic rendered from that experiment's JSON ledger (Pareto scatter, pass/fail trial strip, latency/cost bar, calibration curve), and compact metadata chips (`N`, date, verdict) — zero prose walls, zero fake decorative sparklines.
2. When I open an experiment, **above the fold** shows Title + 1-sentence **Hypothesis → Verdict → Real Visual Evidence/Data** first; **Controls & Method** and the **Raw Ledger** sit cleanly below (scannable/collapsible, with direct JSON download/copy).
3. On `/radar`, Misty Step's current SOTA primitives match [`supercortex/RADAR.md`](https://github.com/misty-step/supercortex/blob/main/RADAR.md), including **`google/gemini-transcribe-1`** / **`google/gemini-transcribe-live-1`** as primary STT and **`deepseek/deepseek-v4.1-flash-1214`** in the Value Lane.

## Business Rules & Bitter-Lesson Constraints
- **Exactly 2 core views (+ `/radar`):** (1) **Visual Experiment Index** (`/`), (2) **Experiment Workbench Detail** (`/experiments/<slug>`), plus `/radar` and agent endpoints (`/llms.txt`, `/experiments/<slug>.json`, `/api/health`).
- **Delete dead framing:** Remove `"Vol. 1, Issue 1"`, `"Papers"` framing, `Marginalia`, and `Folio` templates cleanly so dead themes do not rot in the repo.
- **Zero invented coding-agent emblems:** Do **not** invent a custom flask/atom SVG emblem in this run. Use crisp, restrained editorial typography paired with Misty Step's approved `umber-gable` `M2 · C1` mark + mono `RESEARCH` lockup (any bespoke Research emblem will be chosen in a separate silhouette design-selection pass).
- **Single-source-of-truth `Experiment` JSON ledger schema:** Define one clean TypeScript/JSON schema (`slug`, `title`, `date`, `hypothesis`, `verdict`, `takeaway`, `sample_size`, `controls`, `method`, `metrics`, `series` / `trials`, `artifact_links`) powering BOTH the interactive UI charts AND `/experiments/<slug>.json` + `/llms.txt`. Migrate all 4 existing empirical studies (720-req Decision Bake-off, 30-PR Review Topology Bake-off, Async Drift Monitor, OpenRouter Value Bench) onto this schema so future STT, Video+Audio Critique, and Craft A/B harnesses emit the exact same ledger natively with zero adapter glue.
- **No decorative fake charts:** Every visual graphic on an index card or detail view must plot real numeric data from that experiment's JSON ledger.
- **Universal theme rule:** Default to OS `prefers-color-scheme`, react live to changes, support full crisp Light and Dark themes using `@misty-step/manaburn` (latest `master`) + `umber-gable` craft discipline.

## Acceptance Criteria
- All 4 live empirical experiments render from canonical JSON ledgers with real data-driven charts on index cards (≤18-word card takeaway, zero `"Vol. 1, Issue 1"`, zero `Marginalia`/`Folio` leftovers).
- `/experiments/<slug>.json`, `/llms.txt`, `/radar` (with `google/gemini-transcribe-1` and `deepseek/deepseek-v4.1-flash-1214`), `/privacy`, `/terms`, and `/api/health` return valid live responses.
- Independent blind verification visually verifies Light & Dark across `1280px` and `390px` before settle and production deploy to `https://research.mistystep.io`.
