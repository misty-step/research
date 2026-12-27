# Agent-Ergonomic `research.mistystep.io` JSON API (`/api/experiments`) & Structured Findings

1. An agent can query every experiment in one read-only request and check any finding against its report, detailed record and public schema.

## Why
So Overmind's System 1 Dispatcher, Kaylee, and research agents can query past Misty Step science in **one call** and propose the next experiment automatically (queued cleanly behind `BLITZ-5` `9aecc0f6` on `misty-step/research`!).

## Outcomes
- Expose a clean, typed, read-only JSON endpoint **`GET /api/experiments`** (plus **`GET /api/experiments/<slug>`**) returning structured hypotheses, variables, arms, sample sizes, winners, exact metrics, dates, provenance links, and honest limitations across all published experiments — including:
  - **Audio Transcription Model Eval** (`Helium` hidden-reasoning audit, WER, jargon matrix, `$/hr`)
  - **Claude 5.6 Engineering (`Go`/`TS`/`Rust`), Effort Sweep & Proviso PDF Eval** (`BLITZ-5`)
  - **Wave-1 Binary Search (Track A Visual `c3` Wild-Aperture + Track B Go `c0`/`c2` vs `c1` 9.2 KB wrapper)**
  - **LEVER-1..4 Clean-Room Blind Taste Test summary** (updated with owner rulings)
  - **Real-ICP Buyer Simulacra (`PitchRail` & `Proviso`)**
- Pair with a crisp human-readable API index & schema card on `research.mistystep.io` (OS Light/Dark Manaburn v2 primitives, *"Every Word Fights for Its Life"*, zero walls of text).
- Automated tests verifying schema validity, clean 404s, read-only safety, and live parity between HTML reports and JSON endpoints.

## Constraints
- Strictly `$0`-marginal **`claude-sonnet-5-6` (`medium`)** via Boat Claude Max (zero OpenRouter spend).
- Never invent or approximate missing numbers; mark pending/sealed blind comparisons honestly.
- Independent blind review before deploying live to `https://research.mistystep.io` with bumped semver tag and plain-language release notes.
