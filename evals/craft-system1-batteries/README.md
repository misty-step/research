# Shared `craft` Pack & Calibrated System 1 Evaluation Batteries

Pre-registered research, calibration, and 3-iteration hillclimbing suite for two production System 1 classifiers supporting Misty Step's shared `craft` Intents + Automations pack (`packs/craft/`).

## Pre-Registered Questions & Decision Rules

Before running the first live API call, we checked prior studio evidence (`overmind search`, `https://research.mistystep.io/llms.txt`, `misty-step/spellbook/evals`, and `decision-model-bakeoff.json`) and locked what each battery must tell us that nobody knows yet — and what changes with the answer:

### Battery #1 — Post-Merge Diff Smell (`liquid/d1.3-ultra`, non-blocking)
- **What nobody knows yet:** Can `liquid/d1.3-ultra` (at ~$0.05–$0.08 per 1,000 commits, 0 output tokens) distinguish real band-aid patches and unnecessary ceremony from clean architectural fixes on `misty-step/overmind`'s real git history better than a zero-cost git-metadata heuristic, and what `{FAIL, ESCALATE, PASS}` probability bands prevent false alarms on clean commits?
- **What changes with the answer:**
  - If held-out test precision in the `FAIL` band is ≥85% and overall F1 beats the metadata baseline, wire the winning prompt + fitted thresholds into `packs/craft/batteries.json` as a non-blocking post-merge smell signal paired with `churn-reimagine.toml`.
  - If it cannot beat metadata heuristics or generates noisy false alarms on clean commits, mark `HOLD` and rely strictly on deterministic 14-day subsystem churn.

### Battery #2 — Pre-Stage Eyes (`google/gemini-decision-2`, visual pre-stage gate)
- **What nobody knows yet:** After `misty-step/spellbook` deleted the rigid `check-mobile-fold` linter (`17ad6fb`) in favor of human-eye first-fold judgment, can `google/gemini-decision-2` viewing real `390x844` phone and `1440x900` desktop first-fold captures from Waves 1–14 reliably judge:
  1. `readable_above_fold_mobile` (can you tell what happened & why it matters before scrolling, with details tucked below, and zero clipping/cramping?)
  2. `newspaper_or_slop_tell` (cream paper + serif broadsheet mastheads/columns OR generic SaaS / raw unstyled dump?)
  3. `matches_project_aesthetic` (modern crisp Manaburn/Marmalade craft fitting the project?)
- **What changes with the answer:**
  - Any dimension achieving strong held-out separation and ≤10% false-bounce rate on clean pages ships as a **gating** pre-stage bounce rule (`p_good <= fail_threshold` bounces before Phaedrus's stage; middle band escalates to Kaylee).
  - Any dimension below the gating bar ships explicitly as **advisory** (`ESCALATE`-only, never auto-bounce), matching `system1-decisions` and `bin/gemini-decision-2` discipline.

## Leakage & Budget Controls
- Strict `train / val / test` splits locked before running live inference (grouped by page in Battery #2 so mobile and desktop captures of the same page never split across sets).
- All thresholds (`tau`, `fail_threshold`, `pass_threshold`) are fitted **exclusively on `val`** and evaluated once on held-out `test`.
- Hard code-enforced spend ceiling of `$0.22` (strictly below `$0.25`) in `lib/decisions.mjs`, allowlisting ONLY `liquid/d1.3-ultra` and `google/gemini-decision-2`.
