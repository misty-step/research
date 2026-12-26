# Spellbook Compositional Skill-Eval & Hillclimbing Harness

Reusable evaluation and hillclimbing harness for testing individual atomic Spellbook skill rules AND multi-skill compositions (`A` vs `B` vs `A+B`) across real Misty Step studio workflows.

## Components

- **`skill-hypothesis-registry.json`** (built & hash-verified via `build-registry.mjs`): Explicit falsifiable hypotheses for all **18 Spellbook skills** (4 core-high-frequency, 12 rare-but-critical, 2 explicit-mode), decomposing them into **69 atomic sub-components** (8 Constitution boundaries + 61 testable rules), concrete skill compositions, and measurable eval tasks.
- **`trigger-audit.json`**: Exact line-by-line audit of newspaper/broadsheet trigger words across `misty-step/spellbook` (`design`, `design-exploration`, `present`, `overmind`, `design-extract`, `DESIGN.md`), `supercortex/skills/owner-taste/SKILL.md`, `@misty-step/manaburn` (`manaburn.css`), and `misty-step/research/DESIGN.md`.
- **`harness.mjs`**: Unified CLI supporting:
  - `node harness.mjs selftest` — Bug-injection calibration self-test on 4 planted newspaper broadsheets + 4 modern software controls (reports exact missed faults, false alarms, and 95% Wilson upper bounds).
  - `node harness.mjs plan` — Compiles arms & compositions from `suite.json`, computes SHA-256 prompt digests, and generates deterministic randomized opaque `BLIND-XX` codes.
  - `node harness.mjs grade` — Renders every candidate HTML in headless Chrome at `1440x900` and `390x844`, runs the calibrated broadsheet collapse & layout integrity grader, merges cross-family blind critic ratings, computes Wilson CIs, compositional synergy (`B+C` vs `B` and `C`), and Spellbook Subtraction-aware hillclimbing selection.
- **`run-agy-suite.mjs`**: Runs all suite trials in fresh isolated sandboxes using local subscription `agy` CLI (`$0.00` paid spend).
- **`run-blind-critic.mjs`**: Cross-family blind multimodal visual critic (e.g., Claude Sonnet 5.5 judging Gemini Neon builds) inspecting only opaque `BLIND-XX` desktop & mobile PNGs.
- **`lib/stats.mjs`**: Wilson 95% intervals, compositional interaction/synergy math, cross-task visual diversity index, and hillclimbing selector.

## Re-run or add a new skill experiment

```sh
node evals/spellbook-compositional/build-registry.mjs
node evals/spellbook-compositional/harness.mjs selftest
node evals/spellbook-compositional/harness.mjs plan
node evals/spellbook-compositional/run-agy-suite.mjs gemini-4-neon-low 3
node evals/spellbook-compositional/harness.mjs grade
node evals/spellbook-compositional/run-blind-critic.mjs claude-sonnet-5-5-low 3
node evals/spellbook-compositional/harness.mjs grade
```
