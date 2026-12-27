# Moku KataGo Puzzles v5 Science Update

1. A Go teacher can follow the bank through all three reports and distinguish the 1,044 verified puzzles from the larger combined collection.

Update `research.mistystep.io` with the completed **Moku KataGo Puzzles v5** dataset stats committed at `sources/moku-katago-puzzles-v5/moku_stats_v5.json`.

## Verified facts (source of truth: `sources/moku-katago-puzzles-v5/moku_stats_v5.json`)
- **Strictly verified KataGo v5 puzzles:** `1,044` (`936` imported from v4 + `108` new in v5)
- **Combined note:** `1,044` strictly verified KataGo puzzles (`1,061` total when combined with the `17` earlier curated beginner puzzles shipped in Moku `v0.16.0` — state the `1,044` vs `1,061` distinction clearly and honestly!)
- **Board sizes (`1,044` strictly verified):** `9×9`: `359`, `13×13`: `441`, `19×19`: `244` (`53` new `19×19` and `55` new `13×13` in v5)
- **Rank ladder (`25k` → `3d+`):** `25k`: `167`, `15k`: `281`, `10k`: `339`, `5k`: `179`, `1k`: `61`, `3d+`: `17` (`4` new `3d+` in v5)
- **Tactical tags:** `semeai`: `435`, `life-and-death`: `337`, `tesuji`: `157`, `atari-capture`: `76`, `endgame`: `21`, `ladder-net`: `13`, `ko`: `5`
- **Verification quality:** `0` gate violations, `0` new puzzles with `<2` traps, avg `2.94` traps/puzzle, avg `0.3461` winrate gap (`708` winrate-gated, `336` score-lead-gated, `8.9` avg score-lead gap)
- **Hardware & throughput:** Tesla T4, `katago-v1.19.0-cuda13.2`, `kata1-b18c384nbt`, `136.0` distinct visits/sec, `1,087.1s` elapsed for v5 batch, `0` engine error restarts
- **Cumulative Colab spend (batches v1–v5):** `6.29` Colab CUs total

## Goals
1. Add the v5 milestone to the existing Moku KataGo Puzzles report / ledger on `research.mistystep.io` (keep v1/v2 history intact, show clear progression `221` → `475` → `1,044` strictly verified / `1,061` total with the `17` beginner puzzles).
2. Add clean stats charts/tables comparing board-size coverage (`9×9`, `13×13`, `19×19`) and rank ladder (`25k` → `3d+`) plus the `0` gate violations / `6.29` CU receipt.
3. Verify Light & Dark themes, desktop & mobile layout, zero overflow, zero broken links, and pass independent review before deploying to `research.mistystep.io`.
4. Note honestly that `moku`'s live bank upgrade (`1,061` puzzles) is pending next deploy (Wave-8 intake run `b1e63f53` failed before branching).
