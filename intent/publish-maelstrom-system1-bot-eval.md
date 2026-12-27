# Publish Maelstrom System-1 Macro-Bot 36-Game Benchmark on Research

1. A player can inspect the 36-game bot comparison by outcome, latency and blunder type and trace it to the original Maelstrom run.

## Why
Misty Step's Science Journal (`https://research.mistystep.io`) exists to publish honest, reproducible, negative-and-positive controlled experiments backed by real raw telemetry. We just completed a clean 36-game mirrored benchmark (`misty-step/maelstrom@1f714584`, `evals/bot-bench/results/summary.json`) comparing deterministic `stepBellBot` against real live OpenRouter Decision Models (`liquid/d1.3-ultra` and `google/gemini-decision-2`, 1,111 live calls, `$0.09242` total spend, `0` fallbacks, `0%` illegal moves), resulting in an explicit **`HOLD`** verdict. Publishing this study proves our lab publishes disciplined negative/hold findings alongside wins.

## User Story
As a reader opening `https://research.mistystep.io` on desktop (`1440px`) or phone (`390px`) in Light or Dark mode:
1. **New first-class experiment entry:** Pull the exact verified dataset from `misty-step/maelstrom@1f714584` (`evals/bot-bench/results/summary.json`, SHA-256 `a8a93b35...` for `raw-games.json`) into Research's structured JSON ledger (zero invented numbers, zero rounded-away confidence intervals).
2. **Interactive publication-grade charts & editorial synthesis:**
   - Lead with the clear **`HOLD`** finding: `google/gemini-decision-2` hit `58.3%` win rate (`+8.3pp`, Wilson 95% CI `42.2%–72.9%`, `p=0.453`) at `$0.00168/game` and `liquid/d1.3-ultra` hit `52.8%` (`37.0%–68.0%`) at `$0.00089/game`, **but** both missed the `<400 ms` p95 responsiveness bar (`578 ms` / `722 ms` vs `0 ms`) and blundered 2–3× more tactical attacks/mulligans (`6` and `4` vs `2`).
   - Show interactive charts in Umber Gable craft (Win Rate with Wilson 95% CI error bars + Latency p50/p95 vs the `400 ms` threshold line + Deterministic 6-category Blunder Taxonomy + `$0.092` live OpenRouter receipt and exact reproduction command).
3. **Preserve existing Radar & Experiments:** Keep title-case `Radar`, the single-row Radar toolbar, existing experiments, Light/Dark system themes, and zero horizontal overflow on `390px` intact.

## Verification
- Build & JSON schema tests pass; all figures match `misty-step/maelstrom@1f714584` `evals/bot-bench/results/summary.json` verbatim.
- Independent blind review checks desktop (`1440px`) and phone (`390px`) in Light and Dark modes (verifying chart contrast, zero overlapping labels, readable CI bars, and Radar baseline untouched).
- Deploy live to `https://research.mistystep.io` and confirm live `200`.
