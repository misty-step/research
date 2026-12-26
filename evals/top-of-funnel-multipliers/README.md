# Three Top-of-Funnel Multipliers (`job-06hb0m1o3hl9ivd1`)

Empirical evaluation of three queued studio leads from `supercortex/captures/triage-ledger.md` and `RADAR.md` tested directly against real Misty Step repositories (`misty-step/overmind`, `supercortex`, and `research`).

## Pre-Registered Hypotheses (What Nobody Knew Before)

1. **SpannerCG-style Codebase Impact Graph (`X:2134987138684899572`, `@mark_k`)**
   - *Unknown:* Can a zero-dependency Go/JS/TS/HTML symbol + import + contract graph index `misty-step/overmind` in sub-second time, how much of real multi-file commits does pure static AST vs. hybrid AST+contracts+co-change recover, and what fraction of real Overmind Boat `job_steps` is spent on discovery?
   - *Decision rule:* Ship hybrid `overmind codegraph` if build `< 1s` and recall materially beats directory and pure-AST baselines; drop pure static AST if event/string contracts dominate.
   - *Result:* **KEEP HYBRID.** Cold build `421 ms` across 690 Overmind files (`172 ms` on `supercortex`, `63 ms` on `research`). Strictly leakage-free evaluation across `N = 162` real multi-file commits: Dir-Only `18.4%` R@20 → Static AST `30.6%` → AST + Contracts `34.0%` → Hybrid AST + Contracts + Co-Change **`47.6%` R@20** (`MRR 0.591`, `TestR 59.7%`). Across `N = 11` landed multi-file Boat jobs (`2,465` steps), `57.8%` (`1,425` steps) were discovery (`36.1%` grep/find, `21.7%` read).

2. **Classifier-Ranked “For You” Tavern Routing (`@IshaanGoyal05`, `RADAR.md`)**
   - *Unknown (beyond Weave Lab E3 `job-06hatfbblsr3hb6t`):* How does Overmind's actual `internal/hands/tavern.go` (`tellsTavern` same-project lexical `/find`) perform against fresh Dec 25–26 multi-project posts, what probability threshold `tau` maximizes precision-weighted F0.5, and what is the real prompt-cache penalty across metered `job_runs`?
   - *Result:* **KEEP & SHIP AT `tau = 0.50`.** Across `450` live `liquid/d1.3-ultra` calls (`0` output tokens, `228 ms` p50, `425 ms` p95, `$0.0262/1k`) + `59` live `google/gemini-decision-2` outside-judge calls (`96.6%` agreement, `kappa = 0.855`, `0/20` low-stratum FN, `$0.01587` total spend), `tau = 0.50` achieves **`87.5%` precision / `87.5%` recall / `100.0%` cross-project recall** (`F0.5 = 0.875`, `98.2%` full-board noise cut, `0.53` posts/job) vs `0.0%` cross-project recall for current `tellsTavern`. Across `400` real metered Overmind `job_runs` (`2.73B` input tokens), observed cache ratio is **`97.27%`**, making mid-run system-prompt mutation an **`8.03x`** cost trap.

3. **Weekly Repeated-Patch Architectural Refactor Detector (`@kunchenguid`, `X:2134778383515160677`)**
   - *Unknown:* Across `misty-step/overmind`'s 30-day history (`428` non-merge commits, `92` fixes), which 5 files/subsystems absorb repeat patches and what is the smallest structural redesign for each?
   - *Result:* **KEEP WEEKLY + DISPATCH TOP 2 REDESIGNS (`knows/search.go`, `runner/harness.go`).** Reusable zero-dep CLI `refactor-detector.mjs` surfaced Top 5 Overmind hotspots with before/after SVG architectural blueprints in `report/index.html`.

## Reproduction

```bash
cd codegraph && go test -v ./... && go build -o /tmp/codegraph .
node run-lead2-tavern.mjs        # requires OPENROUTER_API_KEY__amos_decision_models (hard cap $0.20)
node refactor-detector.mjs --repo /path/to/overmind --days 30 --top 5
node --test refactor-detector.test.mjs
node build-report.mjs
```
