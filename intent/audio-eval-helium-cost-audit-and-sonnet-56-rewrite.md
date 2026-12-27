# Audio Transcription Eval: Helium Cost-Outlier Forensic Audit & Sonnet 5.6 Visual-First Rewrite

1. A reader can trace Helium’s surprising hourly price through billed tokens, reasoning costs and individual clips in the visual report and its full audit.

## Why
Two goals paired in one high-value shipping task (`5.6-BLITZ-4`, strictly `$0`-marginal **`claude-sonnet-5-6`** on Boat — zero OpenRouter spend for Claude 5.6!):
1. **Forensic Honesty Audit:** On live `https://research.mistystep.io/experiments/audio-transcription-model-eval`, **`Helium Default`** appeared wildly more expensive than expected. Find out whether that's real provider billing or a measurement/pricing math bug, and fix any bug honestly with full receipts.
2. **Visual-First Technical Writing Showcase:** Rewrite and visually redesign the published report using **`claude-sonnet-5-6`** around *"Text as a last resort"* — scannable visual data storytelling, crisp interactive charts/diagrams, Manaburn v2 primitives, and OS Light/Dark support.

## Part 1 — Forensic Audit of `Helium Default` Cost Outlier
Inspect `evals/audio-transcription/run.mjs`, `evals/audio-transcription/metrics.mjs`, `evals/audio-transcription/export-ledger.mjs`, and `evals/audio-transcription/results/results.json` + `raw-outputs.json`:
- Verify **exact token accounting** (audio input tokens vs text input tokens vs reasoning/thinking output tokens vs visible output tokens).
- Verify **exact pricing formula** (unit conversion `/1M` vs `/1k`, per-minute audio billing vs token billing, OpenRouter billed cost vs Google direct list price, cached tokens, any double-counting across retries or durations).
- Cross-check against live OpenRouter / Google pricing metadata (`https://openrouter.ai/api/v1/models` — zero unbilled guesswork!).
- **Honest resolution:** If there is a calculation/unit bug, fix the math + regenerate `results.json` and report **before vs after** transparently with an explicit correction note. If Helium truly costs that much (e.g., hidden reasoning tokens or audio token density), prove it with the exact invoice/usage breakdown table!
- **Anti-truncation rule:** *"Never shorten by leaving points out; the reader uses this as the full record."* Preserve every exact equation, raw count, and edge case in the verifiable methodology appendix.

## Part 2 — Visual-First Technical Writing Redesign (`claude-sonnet-5-6`)
Transform the report on `https://research.mistystep.io/experiments/audio-transcription-model-eval` using positive craft framing and spatial polish:
- **1-line `"What We're Testing"` banner** right at the top.
- **Direct `"Open full page"` link** (clean standalone reading view).
- **Visual-first storytelling ("Text as a last resort"):** lead with scannable metric strips, crisp interactive WER vs `$/hour` scatter / Pareto chart, jargon-hit visual matrix across the 20 studio terms, clean latency comparison bars, and a collapsible forensic billing breakdown for the Helium cost finding.
- **Manaburn v2 primitives + universal OS `prefers-color-scheme` Light & Dark themes** (verified at `1280px` desktop and `390px` phone).
- Zero walls of prose — keep the main page punchy, visual, and immediately readable while keeping the full forensic record cleanly expandable/linked (*"never shorten by leaving points out; the reader uses this as the full record."*).

## Constraints
- Strictly `$0`-marginal **`claude-sonnet-5-6`** via Boat Claude Max (zero OpenRouter spend for Claude 5.6). Assert `served_model` provenance.
- Never fabricate prices, WER scores, or mock numbers; cite exact measured outputs.
- Verify live at `1280px` & `390px` Light/Dark via independent cross-provider blind review before deploying with bumped semver tag and release notes.
