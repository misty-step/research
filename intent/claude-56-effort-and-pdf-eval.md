# Claude 5.6 Engineering (`Go`/`TS`/`Rust`), Effort Sweep (`low`/`medium`/`high`) & Dense Proviso Renewal PDF Benchmark

1. An engineer can choose model and effort from measured coding and insurance PDF outcomes, including individual failures, provenance and limits.

## Why
Before permanently locking our factory routing policies for **`opus-5-6`** and **`claude-sonnet-5-6`**, run a real, reproducible, work-as-science benchmark on Boat (`5.6-BLITZ-5`, strictly **`$0`-marginal Claude Max subscription** — zero OpenRouter spend for Claude 5.6!) answering three concrete Misty Step questions:
1. **`opus-5-6` vs `claude-sonnet-5-6`:** Where does Sonnet 5.6 match Opus 5.6 (saving massive quota), and where does Opus 5.6 earn its keep?
2. **Official Opus 5.6 Effort Sweep (`low` / `medium` vs `high`):** Anthropic's official `prompting-claude-opus-5-6` guidance recommends starting at **`low` / `medium`** rather than defaulting to `xhigh`. Measure the exact **quality vs quota/latency curve** across **`low`, `medium`, and `high`** on real Misty Step tasks!
3. **Dense Multi-Page Proviso Insurance Renewal PDFs:** Test dense document extraction & coverage-diff accuracy with explicit anti-truncation prompting: *"never shorten by leaving points out; the reader uses this as the full record."*

## Real Work-as-Science Task Suite (Zero Mock/Toy Tasks!)
1. **Real Misty Step Engineering Tasks (`Go`, `TypeScript`, `Rust`):**
   - Paired real tasks drawn from Misty Step repos (e.g., `Go` control/API logic, `TS` Cloudflare Worker/UI component task, `Rust` Cantrip-style state/bridge fix) with real automated test suites & regression checks.
   - Measure: **test pass rate (first pass & repaired)**, **independent blind code-review quality (`1–5`)**, **wall-clock latency**, **tool turns**, and **quota/token consumption**.
2. **Hard Multi-Page Proviso Insurance Renewal PDF Benchmark:**
   - Multi-page expiring vs renewal commercial P&C policy PDF pairs (including real silent sublimit reductions, endorsement additions/deletions, aggregate/per-occurrence traps, and cross-page schedule overrides).
   - Apply the official Opus 5.6 anti-truncation instruction (*"never shorten by leaving points out; the reader uses this as the full record."*) identically across all arms.
   - Measure: **coverage-change recall**, **exact verbatim page-quote accuracy**, **false-positive diff rate**, **truncation/omission rate**, and **latency/tokens**.

## Provenance & Integrity Guard
- **Assert `served_model` provenance on EVERY single call** across every arm (`opus-5-6` at `low`/`medium`/`high`, `claude-sonnet-5-6` at `low`/`medium`/`high`) to detect and report any Anthropic safeguard fallback transparently!
- Strictly **`$0`-marginal Claude Max subscription on Boat** — zero OpenRouter spend for Claude 5.6.
- Blind independent cross-provider grading (`gemini-4-neon` or `gpt-6.3-astra`) for code quality and PDF extraction fidelity.

## Deliverable (Publish Straight to `research.mistystep.io`)
- Publish a crisp, visual-first report on `https://research.mistystep.io/experiments/claude-56-effort-and-pdf-eval` (1-line `"What We're Testing"` banner, direct `"Open full page"` link, `"Text as a last resort"` charts for `low`/`medium`/`high` Pareto curves, model×task matrix, `served_model` provenance table, full reproducible appendix — *"never shorten by leaving points out; the reader uses this as the full record"*).
- Manaburn v2 primitives, universal OS Light/Dark themes, verified at `1280px` & `390px` via independent blind review.
- Upload reproducible proofs (`results.json`, `provenance.jsonl`, `findings.md`, exact prompts/tasks) to Overmind artifacts.
