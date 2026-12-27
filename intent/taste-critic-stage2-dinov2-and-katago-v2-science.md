# Publish Taste-Critic Stage 2 (DINOv2-Large Triple-Vision) & KataGo v2 (475-Puzzle) Science Reports

1. A reader can audit the second GPU results, separating invalid critic scores from measured gains and the new Go puzzles from the original bank.

## Outcome
Publish two grounded, honest, visually crisp research reports on `https://research.mistystep.io` using the verbatim source artifacts committed in `sources/taste-critic-stage2/stage2_metrics.json` and `sources/moku-katago-puzzles-v2/moku_stats_v2.json`. Link both from the research index, preserve Light/Dark OS theme parity, readable mobile/desktop layout, and true HTTP 404s.

## Report 1: Taste-Critic Stage 2 — DINOv2-Large + SigLIP2 + OpenCLIP Triple-Vision Benchmark
Source: `sources/taste-critic-stage2/stage2_metrics.json` (Tesla T4, `peak_vram_gb: 0.79`, `elapsed_sec: 525.1`, 59 live full-res captures with 0 fallbacks/failures).

Key verified findings to present clearly with benchmark tables (both Benchmark A: 9 arenas / 46 specimens / 93 pairs, and Benchmark B expanded 10 arenas / 52 specimens / 105 pairs):
- **Bradley-Terry LOAO (Benchmark B, 105 pairs):**
  - `stage2_triple_dom_weighted`: **91.4% micro (`96/105`, `0.9143`)**, `0.8083` macro, `pair_log_loss_iso: 0.3996`, `brier_iso: 0.1081`, `ece_raw: 0.252` (vs `stage0_dom` `86.7%` / `91/105`).
  - `stage2_triple_dom_joint`: **90.5% micro (`95/105`, `0.9048`)**, `0.8108` macro, `pair_log_loss_iso: 0.4517`, `brier_iso: 0.1214`, `ece_raw: 0.2542`.
  - `stage2_triple_vision` (no DOM): `82.9%` micro (`87/105`), `0.8046` macro, **`ece_raw: 0.0639`** (`0.0568` on Benchmark A — well-calibrated raw probabilities!).
  - Single-backbone baselines on Benchmark B: `dinov2_cls` `83.8%` (`88/105`), `dinov2_cls_patch` `83.8%` (`88/105`), `openclip` `83.8%` (`88/105`), `siglip2` `79.0%` (`83/105`), `stage1_dual_vision` `81.9%` (`86/105`).
- **Bradley-Terry LOAO (Benchmark A, exact Stage-0 9 arenas, 93 pairs):**
  - `stage2_triple_dom_joint`: `89.25%` (`83/93`), `stage2_triple_dom_weighted`: `88.17%` (`82/93`), vs `stage0_dom` `82.80%` (`77/93`).
  - `stage2_triple_vision`: `ece_raw: 0.0568`, `ece_iso: 0.016`.
- **Pass/Kill LOAO (`roc_auc`):**
  - Benchmark B (10 arenas): `stage2_triple_dom_joint` **AUC `0.7586`** (`acc 0.7115`, `f1 0.7692`), `stage2_triple_vision` `0.7570`, `openclip` `0.7570`, `dinov2_cls_patch` `0.7492`, vs `stage0_dom` `0.6555`.
  - Benchmark A (9 arenas): `stage2_triple_dom_joint` **AUC `0.7809`** (`acc 0.7391`, `f1 0.7778`), `stage2_triple_vision` `0.7667`, vs `stage0_dom` `0.7302`.
- **Mandatory honesty caveat (`eval_pk_late_fusion` index bug):** Clearly flag that `stage2_pk_late_3vis` (`roc_auc 0.4787` / `0.5211`) and `stage2_pk_late_4way` (`roc_auc 0.4584` / `0.5385` acc) are invalidated by a known indexing bug in `eval_pk_late_fusion` and are excluded from headline claims pending a clean rerun.
- **Note on calibration:** Highlight the contrast between `stage2_triple_vision` raw ECE (`0.0568` A / `0.0639` B) and uncalibrated `stage2_triple_dom_weighted`/`joint` raw ECE (`0.22–0.28`, improved by temperature/isotonic scaling). Do NOT fabricate or round numbers beyond what exists in `stage2_metrics.json`.

## Report 2: Moku KataGo Puzzle Bank v2 — 475 Rank-Calibrated Adversarial Puzzles (`25k → 3d+`)
Source: `sources/moku-katago-puzzles-v2/moku_stats_v2.json` (`katago-v1.19.0-cuda13.2-cudnn9.24.0-linux-x64+bs50`, `kata1-b18c384nbt-s9996604416-d4316597426.bin.gz`, Tesla T4, `elapsed_sec: 1218.8`, `smoke_200v_9x9_sec: 7.839`).

Key verified findings to present cleanly with distribution tables/charts:
- **Scale & Verification:** `475` total puzzles (`221` v1 imported + `254` v2 new), `0` gate violations, `0` v2-new puzzles with `<2` traps, `avg_traps_per_puzzle: 2.92` (`2.94` on v2 new).
- **Rank tiers (`25k → 3d+`):** `25k: 115`, `15k: 136`, `10k: 138`, `5k: 57`, `1k: 24`, `3d+: 5`.
- **Board sizes:** `9×9: 350`, `13×13: 118`, `19×19: 7`.
- **Tactical tags:** `life-and-death: 189`, `semeai: 173`, `tesuji: 58`, `atari-capture: 31`, `endgame: 14`, `ladder-net: 8`, `ko: 2`.
- **Gate types & rejection stats:** `winrate: 444` (`avg_gap: 0.4899`), `score_lead: 31` (`avg_gap: 6.97`). Rejects: `ambiguous_or_losing: 218`, `too_few_moves: 19`, `lt_2_verified_traps: 2`.
- Note honestly the minor `winrate_gap_min: -0.0167` edge entry from score-lead-gated puzzles (if accurate from JSON, state transparently without inventing an explanation beyond what the JSON proves).
- Note that Batch #3 scaling toward 750–1,000+ puzzles is running separately and is not yet included here.

## Verification & Delivery
- Every figure must match `sources/taste-critic-stage2/stage2_metrics.json` and `sources/moku-katago-puzzles-v2/moku_stats_v2.json` verbatim.
- Pass independent isolated review before merge & live deploy to `https://research.mistystep.io`.
- Verify live pages at desktop `1440×900` and mobile `390×844` in both OS Light and Dark themes with 0 horizontal overflow and 0 console errors.
