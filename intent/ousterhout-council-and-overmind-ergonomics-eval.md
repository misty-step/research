# Ousterhout Council RFCs & Overmind Intent Ergonomics Eval

1. A reader can distinguish the five council texts from measured agent behavior, inspect disagreements and verify the ergonomics results against the trials.

## Why
The studio just ran a four-voice clean-room architecture council (`opus-5-6`, `gpt-6.3-astra`, `gemini-4-neon`, `claude-sonnet-5-6`) plus a synthesis of `@therealphil` and `vercel/board` on shared leased SQL coordination. Before building against those ideas, future agents and the owner need them published as queryable, visual-first research — and we want empirical evidence on how well fresh agents write pure non-technical Intents and use Overmind's primitives.

## Source Documents
The full-fidelity source documents are committed in this repository under `sources/ousterhout-council/`:
- `opus-5-6-max.md`
- `astra-6-3-max.md`
- `neon-high.md`
- `sonnet-5-6-high.md`
- `shared-sql-board-synthesis.md`

## Outcomes
1. **Queryable Research Entries:** Publish the four Ousterhout Council RFCs and the Shared SQL Board synthesis as queryable entries in `/api/experiments` (and `/api/experiments/<slug>`) so agents and operators can retrieve individual positions, shared consensus, and disagreements in one call.
2. **Visual-First Reading Pages:** Pair the API entries with clean, scannable pages on `https://research.mistystep.io` following OS Light/Dark parity and crisp editorial hierarchy so a human can grasp the core convergence, side-by-side trade-offs, and full RFC text effortlessly.
3. **Supabase-Style Overmind & Intent Ergonomics Eval:** Design, run, and publish an empirical benchmark (inspired by Supabase's agent-ergonomics evals) measuring how accurately fresh agents:
   - Author pure, outcome-focused, non-technical `intent/*.md` documents from messy owner prompts (free of implementation recipes or stale codenames).
   - Pick and execute the right Overmind CLI / factory primitives across realistic scenarios without colliding with active runs or over-escalating.
   - Report measured baselines, failure modes, sample tasks, exact prompts/rubrics, and concrete ergonomic improvements directly on `research.mistystep.io` and in `/api/experiments`.
4. **Honest `v0` SemVer:** Align repository versioning and public release notes to honest `v0` SemVer until explicitly graduated.

## Acceptance
- All five source documents remain intact at full fidelity and are queryable via `GET /api/experiments` and readable at live `https://research.mistystep.io` pages in both Light and Dark OS themes across desktop (`1440×900`) and mobile (`390×844`).
- The Overmind & Intent Ergonomics Eval runs real fresh-agent trials with recorded scores, honest limitations, and reproducible fixtures (marking any pending or unmeasured cells honestly).
- Independent blind review verifies the live site and API before deployment.
