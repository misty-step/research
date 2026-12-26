# Spellbook Wave 2 Workflow Eval & Hillclimbing — Pre-Registration

Locked before the first Wave 2 trial run (`job-06hb3hgq5rcguv0b`, building on Wave 1 commit `34c8246`, UI Unslop linter `d5428f3`, Frontier Synthesis `9135b4e`, Hybrid CodeGraph `091d891`, and `misty-step/spellbook/evals/`).

## Prior Knowledge Audited Before Running Anything

1. **Wave 1 (`34c8246`, `evals/spellbook-compositional/`)**: Proved newspaper collapse (`74.3/100`, `95.2%` Decision-2 P(news)) comes from 5 triggers; Marmalade anchors broke collapse (`3.3/100`, `0/3` Generic SaaS, `75.5%` distinct identity) vs Ban-Only (`2/3` Generic SaaS, `57.0%` identity). **Grader gap:** naive v1 composite (`craft*10 - 0.5*broadsheet + 0.25*diversity`) over-ranked Ban-Only (`83.68`) over Marmalade (`80.23`) because it carried zero Generic SaaS or UI Unslop penalty.
2. **UI Unslop Linter (`d5428f3`, `evals/ui-unslop-linter/`)**: Built and calibrated 18 deterministic Chrome DOM/SVG/Surface/Copy rules (`@jaimintf` 10 rules + `@gkurttech` + Pablo/Serval + `@batukrskl`), 18/18 planted recall, 0% golden FP, plus 7 VLM rubric additions. Never tested as generation-time Spellbook guidance or composed with Marmalade anchors.
3. **Frontier Synthesis (`9135b4e`) & Hybrid CodeGraph (`091d891`)**: Across 2,545 Overmind runs, `99.35%` of tokens are input/cached reads. Stencil Prewalk (`stencil.so/blog/prewalk`) proved cold two-reader `/plan` costs `+14%` more while warm frontier-first-edit -> fast-executor handoff saves `39-47%`. Hybrid CodeGraph hits `47.6%` R@20 in `421 ms` on static commit recall, and `57.8%` of Boat steps are discovery — **but live end-to-end agent execution comparing Baseline vs Cheap-LLM Pre-Index vs Deterministic Hybrid CodeGraph vs Warm First-Edit Prewalk has never been run.**
4. **Spellbook Evals (`misty-step/spellbook/evals/`)**: Tested general coding rules (47/48 flat -> cut to 23 words) and plain vs strict code review, plus a small Codex Wave-2 `design` check (`ef0eef1` vs `f362a8d`). **Never tested:** `@1337isnot1337` self-critique one-liner, rare-but-critical safeguard skills (`verify` trust boundaries/anti-cheat, `system1-decisions` fail-closed/evidence-not-instructions, `eval-engineering` leakage/mutation checks), or `Marmalade × UI Unslop` synergy.

---

## Pre-Registered Trials (What Nobody Knows Yet & What Changes With the Answer)

### Fix 0 · Generic SaaS + UI Unslop Hillclimbing Composite Fix
- **What it tells us:** Whether penalizing `generic_saas_rate_pct` (`-0.30/pct`) and deterministic UI Unslop DOM defects (`-0.25 * defect_score`) fixes the Wave 1 ranking inversion on saved Wave 1 builds without breaking Subtraction-rule simplicity selection, AND what deterministic `@jaimintf`/`@gkurttech` defects actually existed inside Wave 1's 15 builds.
- **What changes with the answer:** Replaces the naive Wave 1 composite in `evals/spellbook-compositional/lib/stats.mjs` so future hillclimbing runs never ship Generic SaaS boilerplate.

### Trial A · `Prewalk` (`stencil.so/blog/prewalk`) + Hybrid CodeGraph on Real Multi-File Tasks
- **Arms (4 arms × 4 real leakage-free multi-file repo tasks = 16 fresh isolated runs with exact token & turn telemetry):**
  - `A0 · Baseline`: Frontier editor (`Claude Sonnet 5.5 (Low)`) cold — discovers and edits unaided.
  - `A1 · Cheap-LLM Pre-Index (Cold Two-Reader)`: Fast cheap model (`Gemini Helium (Low)`) maps the repo first, passes a file+symbol brief to Frontier (`Claude Sonnet 5.5 (Low)`).
  - `A2 · Deterministic Hybrid CodeGraph Pre-Map (0 LLM tokens)`: Compiled zero-LLM `codegraph` binary (`symbol + contract + pre-commit co-change`) injects ranked impact files & contracts into Frontier at turn-0.
  - `A3 · True Stencil Prewalk (Warm First-Edit -> Fast Executor Swap)`: Frontier (`Claude Sonnet 5.5 (Low)`) explores and writes the first surgical edit/contract, then fast executor (`Gemini Helium (Low)`) receives the warm diff + touched file context to complete remaining files & tests.
- **What it tells us that nobody knows yet:** On real multi-file studio changes with hidden verification tests, (1) does a cheap-LLM pre-indexing pass (`A1`) actually reduce total tokens or improve first-try pass rate, or does it replicate Can Boluk's double-reading cost trap? (2) Does zero-LLM Hybrid CodeGraph (`A2`) cut frontier discovery turns & token burn while keeping/lifting pass rate? (3) Does warm first-edit handoff (`A3`) preserve frontier pass rate at meaningfully lower frontier-token cost?
- **What changes with the answer:**
  - **KEEP `A2` (turn-0 CodeGraph pre-map)** if pass rate >= `A0` and discovery turns or total tokens drop >= 15%.
  - **CUT `A1` (cheap-LLM pre-index)** if pass rate does not beat `A0` by >= 15pp AND total tokens increase or fail to drop >= 10%.
  - **KEEP/ITERATE `A3` (warm mid-trajectory Prewalk)** if pass rate stays within 1 task of `A0` while frontier tokens drop >= 25% (justifying open-harness `omp` swap work).

### Trial B · UI Unslop (`@jaimintf` 10 Rules + `@gkurttech`) × Marmalade Multi-Family Anchors (`2×2` Synergy)
- **Arms (4 arms × 4 held-out studio UI tasks = 16 fresh isolated `Gemini Neon (Low)` builds, shuffled blind `W2B-01..16`):**
  - `B0 · Baseline`: Current Spellbook + `editorial-ink` triggers.
  - `B1 · Marmalade Alone`: Surgical trigger detox + Marmalade multi-family routing (Hairline Dark, Technical Instrument, Crisp Precision, Tactile Arcade).
  - `B2 · UI Unslop Alone`: Concise `@jaimintf` 10 geometry/math rules + `@gkurttech` unslop rules (no Marmalade visual family routing).
  - `B3 · Marmalade + UI Unslop`: Composed `B1 + B2`.
- **Grader Stack:** (1) Chrome 1440px + 390px broadsheet & diversity grader, (2) calibrated 18-rule `@jaimintf`/`@gkurttech` live-DOM Unslop probe, (3) calibrated `google/gemini-decision-2` vision (5 atomic binary questions incl. `generic_saas_boilerplate`, calibrated on 10 planted fixtures), (4) cross-family blind multimodal critic (`Claude Sonnet 5.5 (Low)`) seeing only opaque `W2B-XX` PNGs.
- **What it tells us that nobody knows yet:** Whether `@jaimintf` + `@gkurttech` rules prevent Generic SaaS / newspaper collapse on their own (`B2`), and whether composing `Marmalade + Unslop` (`B3`) produces positive compositional synergy on DOM defects + craft WITHOUT cramping visual diversity (`>= 50/100`).
- **What changes with the answer:**
  - **KEEP `B3` in Spellbook v2 `design`** if `B3` beats both `B1` and `B2` on the v2 Generic-SaaS+Unslop composite by >= 3.5 pts with `0%` Generic SaaS and diversity `>= 50`.
  - **KEEP `B1` + post-build linter only (CUT generation-time Unslop block)** if `B3` fails to reduce DOM defects or hurts diversity/craft vs `B1`.
  - **CUT `B2` standalone** if Unslop alone drifts into Generic SaaS or newspaper collapse.

### Trial C · `@1337isnot1337` One-Liner × Rare-but-Critical Safeguard Skills (`2×2` Factorial)
- **Arms (4 arms × 4 held-out high-stakes studio tasks with planted traps = 16 fresh isolated runs, exact token telemetry + deterministic trap-catch tests + blind cross-family `Claude Sonnet 5.5` critique):**
  - `C0 · Baseline`: Plain studio engineering task prompt (no safeguard skill, no one-liner).
  - `C1 · @1337isnot1337 One-Liner Alone`: Appends `"Before finalizing, predict and preemptively address my sharpest criticisms of your solution."` (+13 words).
  - `C2 · Rare-but-Critical Safeguard Skill Alone`: Exact atomic Spellbook rules for the task's domain (`verify` trust boundaries & anti-cheat, `system1-decisions` fail-closed & evidence-not-instructions, `eval-engineering` leakage & planted-fault calibration, `verify` concurrency/state-machine invariant checking).
  - `C3 · Safeguard Skill + @1337isnot1337 One-Liner`: Composed `C1 + C2`.
- **What it tells us that nobody knows yet:** (1) Does `@1337isnot1337`'s 13-word one-liner catch real hidden traps or improve architecture quality enough to justify its exact thinking/output token overhead — or does it only inflate verbosity? (2) Do rare-but-critical Spellbook safeguard skills (`verify`, `system1-decisions`, `eval-engineering`) catch catastrophic planted faults that baseline misses? (3) Does composing them add synergy or redundant ceremony?
- **What changes with the answer:**
  - **KEEP `@1337isnot1337` one-liner** in Spellbook v2 core/review only if `C1` lifts deterministic trap-catch rate by >= 15pp (or blind craft >= +1.0) at <= 35% token overhead; **ITERATE** if it helps only on open-ended architecture; **CUT** if lift < 10pp or bloat dominates.
  - **KEEP rare-but-critical safeguard skills** (never retire by low usage frequency!) if `C2` catches >= 20pp more planted catastrophic traps than `C0`.
