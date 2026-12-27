# Misty Step Research

Read [the experiments](https://research.mistystep.io) or use [/llms.txt](https://research.mistystep.io/llms.txt) to discover the same results as JSON. The index and experiment workbench are static. Radar records studio recommendations and their evidence; the Worker adds release health.

## Query results

`GET /api/experiments` returns every published experiment as typed JSON; `GET /api/experiments/<slug>` adds deeper tables. The schema is `/experiments-api.schema.json` and [/api](https://research.mistystep.io/api) is the human index. Records are built from the same ledgers as the HTML reports. Proposals and notes are listed under `documents`; `/api/experiments/ousterhout-council` returns the comparison and all five full texts. Check a live site with `node scripts/parity-check.mjs https://research.mistystep.io`.

## Add a result

Emit one file at `src/data/ledgers/<slug>.json` matching [Experiment](src/data/experiment.schema.json). The build discovers it automatically. No route registration or client adapter is needed. Add one entry to `src/data/findings.mjs` saying what varied, who won and what the result does not show; a test fails without it.

- State the unit of analysis in `sample_unit`. Keep the takeaway to 18 words. Label observational data as such. Include limitations in the method.
- Each entry in `metrics` names a numeric property of every series row. The first is the index comparison. Use `bar` for amounts, `dots` for a count out of a fixed total, `units` for parts of one total, `strip` for actual ordered task outcomes, `ci` for point estimates with confidence intervals, `range` for median/tail pairs against a threshold bar, or `taxonomy` for categorized failure counts. Strips require trials with model, task and boolean passed. Include a short switch label if the metric name is long.
- Include links to public artifacts. Only publish sanitized trial fields; never include private traces, prompts, credentials or provider session identifiers.
- The December 19 decision and review records retain their original per-call data and statistical analyses. Value results use the primary OpenRouter run, not the pilot. Async monitoring uses the 89-build observational baseline, not proposed treatment outcomes. The December 20 Maelstrom System-1 bot benchmark mirrors `misty-step/maelstrom@1f714584` verbatim (`evals/bot-bench/results/summary.json`, SHA-256 `a8a93b35...` for `raw-games.json`). Radar reflects the December 20 studio snapshot; refresh the registry when recommendations change.
- The earlier design and Go datasets remain in the v1 Git history. Version 2 serves the auto-discovered Experiment ledgers in `src/data/ledgers/`.

The audio transcription eval has its own report layout (`src/templates/audio-report.mjs`), used by any ledger with a `cost_audit`. After changing scoring or prices, run `node evals/audio-transcription/run.mjs recompute evals/audio-transcription/results` then `node evals/audio-transcription/export-ledger.mjs`. Neither calls an API.

The Claude 5.6 effort eval also has its own layout (`src/templates/effort-report.mjs`), used by any ledger with an `effort_sweep`. Run `python3 evals/claude-56-effort-and-pdf/export-ledger.py` after editing its `copy.json` or results; see that folder's README.

The architecture proposals live in `sources/ousterhout-council/` and are summarised in `src/data/council.mjs`. A test pins each file's hash. The Overmind agent trials are in [evals/overmind-ergonomics](evals/overmind-ergonomics/README.md).

The two design-critic and three Go puzzle ledgers are built from the files in `sources/taste-critic-stage1/`, `sources/taste-critic-stage2/`, `sources/moku-katago-puzzles/`, `sources/moku-katago-puzzles-v2/` and `sources/moku-katago-puzzles-v5/`. Run `node sources/export-ledgers.mjs` after changing any of them; do not edit those ledgers by hand.

## Versions

The site is pre-1.0 and stays on `v0.x.y` until the owner graduates it. Tags `v1.0.0` to `v2.9.0` predate this rule.

## Overmind

Each top-level [intent](intent/) file has a stable numbered promise followed by its full requirements and evidence. Keep its file name and number when editing. The [design contract](intent/design/DESIGN.md) can change independently. [Scheduled walks](automations/simulacra/) refer to promises by `filename/number`. Only the observer sees the checks below the visitor story.

From a committed checkout run `hands inspect . "$SUPERCORTEX"` against the pinned studio catalog. Compare promise IDs with the previous inventory and check that `unwalked` is empty. A change to intent on master triggers [Research reconciliation](automations/reconcile-research.toml). The shared packs supply the Live Feel check. In the Supercortex checkout run `node scripts/live-feel-probe.mjs "$PREVIEW_URL/radar" --selector '#radar-models-toggle'` against a deployed HTTPS revision confirmed by `/api/health`. Repeat on the index with `#rj-theme-toggle` and the Maelstrom report with `.switch button[aria-controls="maelstrom-system1-bot-eval-latency_p95"]`. Check for cold and warm timings, concurrent requests, immutable versioned assets, feedback under 100 ms and zero reloads or scroll displacement.

## Local development

Use Node 24, npm and Chrome. Run `npm ci`, `npm run build`, `npm test` and `npm run check:browser`. Start the static preview with `npm run preview`. Deploy the verified revision with `npm run deploy` and compare `/api/health` with that revision.

## Telemetry

Pages send anonymous, cookie-free beacons to `POST /api/t` (`$pageview`, `experiment_viewed`, `radar_viewed`, `browser_error`). The Worker forwards them to PostHog and Sentry only in production on `research.mistystep.io` with `POSTHOG_API_KEY` and `SENTRY_DSN` set; local, preview and `*.workers.dev` requests are accepted and never forwarded. Visits from `MistyStep-Simulacra` or `MistyStep-QA` user agents are tagged with `traffic_source`. See `src/telemetry.mjs` and [Privacy](https://research.mistystep.io/privacy). See [the design contract](intent/design/DESIGN.md) and [LICENSE](LICENSE).
