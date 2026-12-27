# Audio Transcription Model Eval (`gemini-transcribe-1` vs `scribe-v2` vs `gemini-helium`)

1. A reader can compare transcription errors, jargon, latency and cost on the same real recordings and reproduce the scores from public clips and transcripts.

## Critical Execution Rule (Real Eval — Zero Mock/Illustrative Data!)
Run a **real, reproducible audio transcription evaluation** on Boat (zero `design-playground` mockups, zero fabricated scores!) comparing:
1. **`google/gemini-transcribe-1`**
2. **`elevenlabs/scribe-v2`**
3. **`google/gemini-helium`** (or exact available model slug on OpenRouter/configured providers — report honestly if any exact slug is unavailable!)

## Sanitized Domain-Jargon Test Suite
Generate or synthesize clean, reproducible test audio clips (with exact ground-truth transcripts, e.g. via TTS at realistic speech rates, clean + mildly noisy/fast conditions) dense with Misty Step domain jargon:
- `Manaburn`, `Moku`, `Proviso`, `Mirrodin`, `Persephone`, `Overmind`, `Spellbook`, `Cantrip`, `Frantic`, `PitchRail`, `Maelstrom`, `Scry`, `Parlor`, `Supercortex`, `Phaedrus`, `Kaylee`, `Simulacra`, `Bitter Lesson`, `LUFS`, `DuckDB`.

## Metrics to Measure & Publish
- **WER** (Word Error Rate, overall & normalized)
- **Domain-Jargon Accuracy** (exact hit rate on the 20 studio terms above!)
- **Latency** (median / p95 seconds per minute of audio)
- **Estimated Cost (`$/hour`)** from live provider pricing/telemetry (never invent prices!)
- Note any formatting/punctuation/speaker-diarization quirks relevant to voice dictation (`Cantrip`) & Chief-of-Staff voice memos (`Overmind`).

## Deliverable
- Upload reproducible proofs (`clips` manifest, ground-truth transcripts, raw model outputs, `results.json`, `findings.md`) to Overmind artifacts.
- Publish a crisp, OS-default Light/Dark HTTPS results report for `research.mistystep.io` (Heroku-style codenames if blind-judging outputs, direct `"Open Full Page"` link, 1-line `"What We're Testing"` banner). Never leak secrets or modify unrelated product apps.
