# Audio Transcription Model Eval — Real Live Findings

> **What We're Testing:** Live head-to-head transcription accuracy on 20 Misty Step domain terms, overall & normalized WER, latency per audio minute, and live hourly cost across 24 sanitized speech clips (clean, fast 1.25×, noisy +12 dB SNR, compressed voice memo, and two-speaker dialogue).

- **Evaluated:** 2026-12-21T19:19:39.307Z
- **Corpus:** 24 clips · 228.5s (3.81 min) · 131 domain-jargon mentions across 20 terms
- **Live API Calls:** 120 benchmark calls (+ 2 diarization probes) · **Total STT Spend:** $0.19122 · **Total TTS Spend:** $0.17816

## Model Availability Disclosure (Zero Mock / Zero Fabrication)

- **`google/gemini-transcribe-1`** — **unavailable_in_sandbox**: POST https://openrouter.ai/api/v1/audio/transcriptions -> 400 ({"error":{"message":"Model google/gemini-transcribe-1 does not exist","code":400}}); GET https://openrouter.ai/api/v1/models/google/gemini-transcribe-1/endpoints -> 404 ({"error":{"message":"Not Found","code":404}}); Direct Google AI Studio / Vertex (GEMINI_API_KEY) -> unset (GEMINI_API_KEY and GOOGLE_API_KEY are not provisioned in this sandbox environment.)
- **`google/gemini-3.5-transcribe`** — **blocked_by_workspace_guardrail**: POST https://openrouter.ai/api/v1/audio/transcriptions -> 404 ({"error":{"message":"0 endpoints out of 1 requested are available matching your guardrail restrictions and data policy. We removed them for the following reasons (an endpoint may have matched multiple reasons):\nModel blocked by guardrail: )
- **`microsoft/mai-transcribe-2`** — **blocked_by_workspace_guardrail**: POST https://openrouter.ai/api/v1/audio/transcriptions -> 404 ({"error":{"message":"0 endpoints out of 1 requested are available matching your guardrail restrictions and data policy. We removed them for the following reasons (an endpoint may have matched multiple reasons):\nModel blocked by guardrail: )

## Summary Metrics Table (All 24 Clips · 131 Domain-Jargon Mentions)

| Arm | Blind Codename | Model | Norm WER | Overall WER | Exact Jargon Hit (95% CI) | Case-Insens. Jargon | Latency p50 / p95 (s/audio min) | Est. Cost ($/hr) |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Scribe v2 | `amber-harbor` | `elevenlabs/scribe-v2-20260929` | 7.63% | 19.47% | 62.6% (82/131, 54.06–70.41%) | 80.9% | 4.61 / 6.71 s | $0.220 |
| Scribe v2 + terms | `cobalt-meadow` | `elevenlabs/scribe-v2-20260929` | 0.38% | 8.21% | 100.0% (131/131, 97.15–100%) | 100.0% | 4.68 / 6.88 s | $0.270 |
| Helium (min) | `ochre-ridge` | `google/gemini-helium-20261218` | 4.96% | 15.08% | 62.6% (82/131, 54.06–70.41%) | 85.5% | 9.43 / 14.10 s | $0.301 |
| Helium (default) | `silver-brook` | `google/gemini-helium-20261218` | 0.57% | 7.44% | 83.2% (109/131, 75.88–88.64%) | 97.7% | 20.34 / 24.90 s | $1.877 |
| Helium + terms | `velvet-cove` | `google/gemini-helium-20261218` | 0.00% | 2.86% | 100.0% (131/131, 97.15–100%) | 100.0% | 10.03 / 14.44 s | $0.344 |

## Paired Statistical Comparisons (24 Matched Clips, Exact Two-Sided Sign Test)

- **scribe-v2 vs gemini-helium-minimal**: Norm WER (5W / 11L / 8T, p = 0.210114) · Exact Jargon (6W / 8L / 10T, p = 0.790527)
- **scribe-v2 vs gemini-helium-default**: Norm WER (0W / 16L / 8T, p = 0.000031) · Exact Jargon (1W / 20L / 3T, p = 0.000021)
- **scribe-v2-keyterms vs scribe-v2**: Norm WER (16W / 0L / 8T, p = 0.000031) · Exact Jargon (23W / 0L / 1T, p = 0)
- **scribe-v2-keyterms vs gemini-helium-minimal-glossary**: Norm WER (0W / 2L / 22T, p = 0.5) · Exact Jargon (0W / 0L / 24T, p = 1)
- **gemini-helium-default vs gemini-helium-minimal**: Norm WER (12W / 0L / 12T, p = 0.000488) · Exact Jargon (15W / 0L / 9T, p = 0.000061)

## Per-Term Exact Hit Rate (All 20 Studio Terms)

| Term | Scribe v2 | Scribe v2 + terms | Helium (min) | Helium (default) | Helium + terms |
| --- | ---: | ---: | ---: | ---: | ---: |
| `Manaburn` | 1/7 (14.3%) | 7/7 (100%) | 4/7 (57.1%) | 7/7 (100%) | 7/7 (100%) |
| `Moku` | 5/7 (71.4%) | 7/7 (100%) | 7/7 (100%) | 7/7 (100%) | 7/7 (100%) |
| `Proviso` | 6/6 (100%) | 6/6 (100%) | 6/6 (100%) | 6/6 (100%) | 6/6 (100%) |
| `Mirrodin` | 0/6 (0%) | 6/6 (100%) | 1/6 (16.7%) | 4/6 (66.7%) | 6/6 (100%) |
| `Persephone` | 6/6 (100%) | 6/6 (100%) | 6/6 (100%) | 6/6 (100%) | 6/6 (100%) |
| `Overmind` | 6/6 (100%) | 6/6 (100%) | 5/6 (83.3%) | 6/6 (100%) | 6/6 (100%) |
| `Spellbook` | 3/6 (50%) | 6/6 (100%) | 2/6 (33.3%) | 2/6 (33.3%) | 6/6 (100%) |
| `Cantrip` | 7/8 (87.5%) | 8/8 (100%) | 8/8 (100%) | 8/8 (100%) | 8/8 (100%) |
| `Frantic` | 4/7 (57.1%) | 7/7 (100%) | 2/7 (28.6%) | 4/7 (57.1%) | 7/7 (100%) |
| `PitchRail` | 0/7 (0%) | 7/7 (100%) | 0/7 (0%) | 0/7 (0%) | 7/7 (100%) |
| `Maelstrom` | 6/6 (100%) | 6/6 (100%) | 4/6 (66.7%) | 6/6 (100%) | 6/6 (100%) |
| `Scry` | 2/6 (33.3%) | 6/6 (100%) | 4/6 (66.7%) | 6/6 (100%) | 6/6 (100%) |
| `Parlor` | 0/6 (0%) | 6/6 (100%) | 2/6 (33.3%) | 5/6 (83.3%) | 6/6 (100%) |
| `Supercortex` | 7/7 (100%) | 7/7 (100%) | 4/7 (57.1%) | 7/7 (100%) | 7/7 (100%) |
| `Phaedrus` | 7/7 (100%) | 7/7 (100%) | 6/7 (85.7%) | 7/7 (100%) | 7/7 (100%) |
| `Kaylee` | 6/6 (100%) | 6/6 (100%) | 4/6 (66.7%) | 6/6 (100%) | 6/6 (100%) |
| `Simulacra` | 3/7 (42.9%) | 7/7 (100%) | 5/7 (71.4%) | 5/7 (71.4%) | 7/7 (100%) |
| `Bitter Lesson` | 1/7 (14.3%) | 7/7 (100%) | 0/7 (0%) | 4/7 (57.1%) | 7/7 (100%) |
| `LUFS` | 6/6 (100%) | 6/6 (100%) | 6/6 (100%) | 6/6 (100%) | 6/6 (100%) |
| `DuckDB` | 6/7 (85.7%) | 7/7 (100%) | 6/7 (85.7%) | 7/7 (100%) | 7/7 (100%) |

## Formatting, Punctuation & Speaker-Diarization Quirks (Voice Dictation & Chief-of-Staff Voice Memos)

- **Scribe v2 (`amber-harbor`)**: Terminal punctuation matched on 9/24 clips (37.5%); punctuation marks emitted 41 vs 57 reference; diarization mode `structured_word_labels` (2/2 dialogues detected 2 speakers; 2/2 matched all 3 speaker turns).
- **Scribe v2 + terms (`cobalt-meadow`)**: Terminal punctuation matched on 15/24 clips (62.5%); punctuation marks emitted 47 vs 57 reference; diarization mode `structured_word_labels` (2/2 dialogues detected 2 speakers; 2/2 matched all 3 speaker turns).
- **Helium (min) (`ochre-ridge`)**: Terminal punctuation matched on 24/24 clips (100%); punctuation marks emitted 56 vs 57 reference; diarization mode `none` (0/2 dialogues detected 2 speakers; 0/2 matched all 3 speaker turns).
- **Helium (default) (`silver-brook`)**: Terminal punctuation matched on 24/24 clips (100%); punctuation marks emitted 61 vs 57 reference; diarization mode `none` (0/2 dialogues detected 2 speakers; 0/2 matched all 3 speaker turns).
- **Helium + terms (`velvet-cove`)**: Terminal punctuation matched on 24/24 clips (100%); punctuation marks emitted 58 vs 57 reference; diarization mode `none` (0/2 dialogues detected 2 speakers; 0/2 matched all 3 speaker turns).

### Prompted Speaker-Diarization Probe on `google/gemini-helium` (2-Speaker Clips)

- **dialogue-01**: detected 2/2 speakers, 3/3 speaker transitions (1616.92 ms, $0.00181).
- **dialogue-02**: detected 2/2 speakers, 3/3 speaker transitions (1517.9 ms, $0.00180).

## Blind Qualitative Comparison Samples (Heroku Codenames)

### clean-01 (clean)

- **Ground Truth:** Update the Manaburn spacing tokens before shipping the Moku lesson screen, then verify Proviso policy checks across Mirrodin and Persephone.
- **`cobalt-meadow`** (WER 0% norm / 10% overall, jargon 5/5): Update the Manaburn spacing tokens before shipping the Moku lesson screen. Then verify Proviso policy checks across Mirrodin and Persephone.
- **`velvet-cove`** (WER 0% norm / 10% overall, jargon 5/5): Update the Manaburn spacing tokens before shipping the Moku lesson screen. Then verify Proviso policy checks across Mirrodin and Persephone.
- **`amber-harbor`** (WER 15% norm / 30% overall, jargon 3/5): Update the Mana Burn spacing tokens before shipping the Moku lesson screen. Then verify Proviso policy checks across Miradin and Persephone
- **`ochre-ridge`** (WER 5% norm / 15% overall, jargon 4/5): Update the Manaburn spacing tokens before shipping the Moku lesson screen. Then verify Proviso policy checks across Miradin and Persephone.
- **`silver-brook`** (WER 5% norm / 15% overall, jargon 4/5): Update the Manaburn spacing tokens before shipping the Moku lesson screen. Then verify Proviso policy checks across Miridin and Persephone.

### noisy-01 (noisy_12db)

- **Ground Truth:** After refreshing Manaburn from master, Overmind verified the Maelstrom benchmark while Kaylee queried the archived timings in DuckDB.
- **`ochre-ridge`** (WER 0% norm / 5.56% overall, jargon 5/5): After refreshing Manaburn from Master, Overmind verified the Maelstrom benchmark while Kaylee queried the archived timings in DuckDB.
- **`silver-brook`** (WER 0% norm / 0% overall, jargon 5/5): After refreshing Manaburn from master, Overmind verified the Maelstrom benchmark while Kaylee queried the archived timings in DuckDB.
- **`cobalt-meadow`** (WER 0% norm / 5.56% overall, jargon 5/5): After refreshing Manaburn from Master, Overmind verified the Maelstrom benchmark while Kaylee queried the archived timings in DuckDB.
- **`velvet-cove`** (WER 0% norm / 0% overall, jargon 5/5): After refreshing Manaburn from master, Overmind verified the Maelstrom benchmark while Kaylee queried the archived timings in DuckDB.
- **`amber-harbor`** (WER 0% norm / 5.56% overall, jargon 5/5): After refreshing Manaburn from master, Overmind verified the Maelstrom benchmark while Kaylee queried the archived timings in DuckDB

### dialogue-01 (dialogue_2spk)

- **Ground Truth:** Did Overmind finish the Spellbook verification for Manaburn and Moku this morning? Yes, Proviso and Mirrodin both passed, and Persephone is ready for the release tag. What about Cantrip dictation latency and the Frantic queue alerts? Cantrip stayed fast on short clips, and PitchRail cleared every visual check on mobile.
- **`cobalt-meadow`** (WER 0% norm / 4% overall, jargon 11/11): Did Overmind finish the Spellbook verification for Manaburn and Moku this morning? Yes. Proviso and Mirrodin both passed, and Persephone is ready for the release tag. What about Cantrip dictation latency and the Frantic queue alerts? Cantrip stayed fast on short clips, and PitchRail cleared every visual check on mobile
- **`amber-harbor`** (WER 12% norm / 18% overall, jargon 5/11): Did Overmind finish the spellbook verification for Mana Burn and Moku this morning? Yes. Proviso and Miradin both passed, and Persephone is ready for the release tag. What about Camtrip dictation latency and the frantic queue alerts? Cantrip stayed fast on short clips, and Pitch Rail cleared every visual check on mobile.
- **`ochre-ridge`** (WER 8% norm / 12% overall, jargon 7/11): Did Overmind finish the spellbook verification for Mana Burn and Moku this morning? Yes, Proviso and Mirrodin both passed, and Persephone is ready for the release tag. What about Cantrip dictation latency and the frantic queue alerts? Cantrip stayed fast on short clips, and Pitch Rail cleared every visual check on mobile.
- **`silver-brook`** (WER 0% norm / 6% overall, jargon 8/11): Did Overmind finish the spellbook verification for Manaburn and Moku this morning? Yes, Proviso and Mirrodin both passed, and Persephone is ready for the release tag. What about Cantrip dictation latency and the frantic queue alerts? Cantrip stayed fast on short clips, and Pitchrail cleared every visual check on mobile.
- **`velvet-cove`** (WER 0% norm / 0% overall, jargon 11/11): Did Overmind finish the Spellbook verification for Manaburn and Moku this morning? Yes, Proviso and Mirrodin both passed, and Persephone is ready for the release tag. What about Cantrip dictation latency and the Frantic queue alerts? Cantrip stayed fast on short clips, and PitchRail cleared every visual check on mobile.

### Unseal Key

- `amber-harbor` → `scribe-v2`
- `cobalt-meadow` → `scribe-v2-keyterms`
- `ochre-ridge` → `gemini-helium-minimal`
- `silver-brook` → `gemini-helium-default`
- `velvet-cove` → `gemini-helium-minimal-glossary`
