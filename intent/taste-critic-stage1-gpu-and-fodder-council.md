# Publish Taste Critic Stage 1 (Colab GPU) & KataGo Adversarial Go Puzzles

1. A reader can verify the first design critic comparison and the first 221 KataGo puzzles against their GPU run records, including negative results.

## Why
Overmind's overnight Colab GPU experiments produced two verified, reproducible quantitative artifacts that belong in `misty-step/research` as visual-first, agent-readable research reports (plus `/api/experiments` JSON parity):
1. **Taste Critic Stage 1 (GPU Vision Embeddings + Multimodal Fusion)** — raw metrics committed to `sources/taste-critic-stage1/stage1_metrics.json`.
   - Hardware receipt: Tesla T4, 14.56 GB VRAM (5.67 GB peak), `bfloat16`, 794.6 s total; 59 live full-res captures + 59 mobile + 6 Wave-2 captures, 0 failed.
   - Models: `google/siglip2-so400m-patch14-384` + `ViT-SO400M-14-SigLIP-384:webli` (OpenCLIP).
   - **Benchmark A (9 arenas, 46 specimens, 93 pairs, LOAO Bradley-Terry):**
     - `stage0_control`: 82.80% micro (77/93), 76.17% macro, log-loss 0.5014, `LEVER-2` 50.0%
     - `stage1a_vision_ens`: 79.57% micro (74/93), **82.15% macro (+5.98pp)**, log-loss 0.5512, **`LEVER-2` 100.0% (+50pp)**
     - `stage1b_multimodal_joint`: 84.95% micro (79/93), 77.75% macro, log-loss 0.5728, `LEVER-2` 50.0%
     - `stage1b_late_fusion_50_50`: 84.95% micro (79/93), 76.55% macro, log-loss 0.4929, `LEVER-2` 50.0%
     - `stage1c_gpu_adapter`: 72.04% micro (67/93), 66.03% macro, log-loss 1.0912 (honest negative result — adapter overfit)
   - **Benchmark B (expanded 10 arenas incl. 6 Wave-2 specimens / 12 pairs, 52 specimens, 105 pairs):**
     - `stage0_control`: 86.67% micro (91/105), 78.48% macro, log-loss 0.5158, `LEVER-2` 50.0%
     - `stage1a_vision_ens`: 81.90% micro (86/105), **83.94% macro (+5.46pp)**, log-loss 0.5697, **`LEVER-2` 100.0%**
     - `stage1b_late_fusion_50_50`: **89.52% micro (94/105)**, 80.49% macro, log-loss 0.5294, `LEVER-2` 50.0%
     - `stage1c_gpu_adapter`: 77.14% micro (81/105), 74.60% macro, log-loss 1.0042 (negative result)
   - **Critical honesty requirement:** Never conflate Benchmark A (`stage0_control` 82.8%) with Benchmark B (`stage1b_late_fusion_50_50` 89.5%) as a single-benchmark delta, and clearly note that `LEVER-2` jumped 50% → 100% strictly on the pure vision models (`stage1a_siglip2`, `stage1a_openclip`, `stage1a_vision_ens`) while fusion kept `LEVER-2` at 50%.
2. **KataGo Adversarial Go Puzzle Bank #1 (Moku)** — raw summary committed to `sources/moku-katago-puzzles/moku_stats.json`.
   - 221 verified puzzles (`kata1-b18c384nbt`, `katago-v1.19.0-cuda13.2`), 1,603.7 s total GPU runtime.
   - Sizes: 9×9 (170), 13×13 (45), 19×19 (6). Ranks: 10k (208), 5k (9), 1k (2), 3d+ (2).
   - Tags: life-and-death (95), semeai (76), tesuji (33), atari-capture (13), ladder-net (3), endgame (1).
   - Signal quality: avg winrate gap 0.5406, avg winrate lead vs pass 0.8473, avg traps/puzzle 2.89; rejected 48 `best_losing` and 69 `ambiguous_gap_lt_25` candidates.

## Pure User Outcomes
1. **Visual-first research report for Taste Critic Stage 1:**
   - Dedicated readable report comparing every model variant apples-to-apples across Benchmark A and Benchmark B (micro accuracy, macro-arena accuracy, log-loss, and `LEVER-2` per-arena accuracy), plus the Tesla T4 hardware/capture receipt and an explicit "What failed / negative results" callout (`stage1c_gpu_adapter` overfitting).
   - Every chart/table is rendered directly from the committed `sources/taste-critic-stage1/stage1_metrics.json` — zero hand-typed mismatches.
2. **Visual-first research report for KataGo Adversarial Go Puzzles:**
   - Dedicated readable report showing the 221-puzzle bank distribution (board sizes, rank tiers, tactical tags, sources), adversarial quality stats (winrate gap, lead vs pass, traps/puzzle), and the strict rejection funnel (48 `best_losing` + 69 `ambiguous_gap_lt_25`), sourced directly from `sources/moku-katago-puzzles/moku_stats.json`.
3. **API & navigation parity:**
   - Both studies are indexed cleanly in `/api/experiments` (and discoverable from the homepage and any JSON/artifact endpoints) following the repository's existing conventions.
   - Include a crisp note linking to the Overmind ergonomics median convention check if convenient (only if zero extra scope).
4. **Universal craft:**
   - OS `prefers-color-scheme` Light and Dark theme parity, sharp contrast, responsive `390×844` mobile and `1440×900` desktop layouts, zero horizontal overflow, zero console/page errors.

## Falsifiable Acceptance
- Verified independently in a fresh browser across desktop (`1440×900`) and mobile (`390×844`) in both OS Light and Dark themes:
  - Both new studies appear on the homepage and load cleanly with readable charts/tables.
  - `/api/experiments` returns both experiments with exact numbers matching `sources/taste-critic-stage1/stage1_metrics.json` and `sources/moku-katago-puzzles/moku_stats.json`.
  - Benchmark A and Benchmark B are cleanly separated (no apples-to-oranges delta claims), and the `stage1c_gpu_adapter` negative result is stated honestly.
  - Zero horizontal overflow, zero console/page errors, ≥44px mobile tap targets.
