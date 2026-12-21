# Audio Transcription Model Eval — Real Live Findings

> **What We're Testing:** Live head-to-head transcription accuracy on 20 Misty Step domain terms, overall & normalized WER, latency per audio minute, and live hourly cost across 24 sanitized speech clips (clean, fast 1.25×, noisy +12 dB SNR, compressed voice memo, and two-speaker dialogue).

- **Evaluated:** 2026-12-21T19:43:07.112Z
- **Corpus:** 24 clips · 228.5s (3.81 min) · 131 domain-jargon mentions across 20 terms
- **Live API Calls:** 120 benchmark calls (+ 2 diarization probes) · **Total STT Spend:** $0.20199 · **Total TTS Spend:** $0.17816

## Model Availability Disclosure (Zero Mock / Zero Fabrication)

- **`google/gemini-transcribe-1`** — **unavailable_in_sandbox**: POST https://openrouter.ai/api/v1/audio/transcriptions -> 400 ({"error":{"message":"Model google/gemini-transcribe-1 does not exist","code":400}}); GET https://openrouter.ai/api/v1/models/google/gemini-transcribe-1/endpoints -> 404 ({"error":{"message":"Not Found","code":404}}); Direct Google AI Studio / Vertex (GEMINI_API_KEY) -> unset (GEMINI_API_KEY and GOOGLE_API_KEY are not provisioned in this sandbox environment.)
- **`google/gemini-3.5-transcribe`** — **blocked_by_workspace_guardrail**: POST https://openrouter.ai/api/v1/audio/transcriptions -> 404 ({"error":{"message":"0 endpoints out of 1 requested are available matching your guardrail restrictions and data policy. We removed them for the following reasons (an endpoint may have matched multiple reasons):\nModel blocked by guardrail: )
- **`microsoft/mai-transcribe-2`** — **blocked_by_workspace_guardrail**: POST https://openrouter.ai/api/v1/audio/transcriptions -> 404 ({"error":{"message":"0 endpoints out of 1 requested are available matching your guardrail restrictions and data policy. We removed them for the following reasons (an endpoint may have matched multiple reasons):\nModel blocked by guardrail: )

## Summary Metrics Table (All 24 Clips · 131 Domain-Jargon Mentions)

| Arm | Blind Codename | Model | Norm WER | Overall WER | Exact Jargon Hit (95% CI) | Case-Insens. Jargon | Latency p50 / p95 (s/audio min) | Est. Cost ($/hr) |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Scribe v2 | `amber-harbor` | `elevenlabs/scribe-v2-20260929` | 6.49% | 18.32% | 63.4% (83/131, 54.84–71.12%) | 83.2% | 5.01 / 7.93 s | $0.220 |
| Scribe v2 + terms | `cobalt-meadow` | `elevenlabs/scribe-v2-20260929` | 0.38% | 9.16% | 100.0% (131/131, 97.15–100%) | 100.0% | 4.62 / 6.45 s | $0.270 |
| Helium (min) | `ochre-ridge` | `google/gemini-helium-20261218` | 5.34% | 14.31% | 61.1% (80/131, 52.52–68.99%) | 84.7% | 9.48 / 14.56 s | $0.301 |
| Helium (default) | `silver-brook` | `google/gemini-helium-20261218` | 1.15% | 8.59% | 79.4% (104/131, 71.67–85.43%) | 96.2% | 21.10 / 27.21 s | $2.047 |
| Helium + terms | `velvet-cove` | `google/gemini-helium-20261218` | 0.00% | 2.10% | 100.0% (131/131, 97.15–100%) | 100.0% | 10.17 / 13.71 s | $0.344 |

## Paired Statistical Comparisons (24 Matched Clips, Exact Two-Sided Sign Test)

- **scribe-v2 vs gemini-helium-minimal**: Norm WER (5W / 8L / 11T, p = 0.581055) · Exact Jargon (8W / 7L / 9T, p = 1)
- **scribe-v2 vs gemini-helium-default**: Norm WER (2W / 15L / 7T, p = 0.00235) · Exact Jargon (2W / 17L / 5T, p = 0.000729)
- **scribe-v2-keyterms vs scribe-v2**: Norm WER (15W / 0L / 9T, p = 0.000061) · Exact Jargon (24W / 0L / 0T, p < 0.000001)
- **scribe-v2-keyterms vs gemini-helium-minimal-glossary**: Norm WER (0W / 2L / 22T, p = 0.5) · Exact Jargon (0W / 0L / 24T, p = 1)
- **gemini-helium-default vs gemini-helium-minimal**: Norm WER (13W / 1L / 10T, p = 0.001831) · Exact Jargon (13W / 3L / 8T, p = 0.021271)

## Per-Term Exact Hit Rate (All 20 Studio Terms)

| Term | Scribe v2 | Scribe v2 + terms | Helium (min) | Helium (default) | Helium + terms |
| --- | ---: | ---: | ---: | ---: | ---: |
| `Manaburn` | 0/7 (0%) | 7/7 (100%) | 5/7 (71.4%) | 7/7 (100%) | 7/7 (100%) |
| `Moku` | 5/7 (71.4%) | 7/7 (100%) | 4/7 (57.1%) | 7/7 (100%) | 7/7 (100%) |
| `Proviso` | 6/6 (100%) | 6/6 (100%) | 5/6 (83.3%) | 6/6 (100%) | 6/6 (100%) |
| `Mirrodin` | 0/6 (0%) | 6/6 (100%) | 1/6 (16.7%) | 4/6 (66.7%) | 6/6 (100%) |
| `Persephone` | 6/6 (100%) | 6/6 (100%) | 6/6 (100%) | 6/6 (100%) | 6/6 (100%) |
| `Overmind` | 6/6 (100%) | 6/6 (100%) | 6/6 (100%) | 6/6 (100%) | 6/6 (100%) |
| `Spellbook` | 2/6 (33.3%) | 6/6 (100%) | 2/6 (33.3%) | 2/6 (33.3%) | 6/6 (100%) |
| `Cantrip` | 7/8 (87.5%) | 8/8 (100%) | 7/8 (87.5%) | 8/8 (100%) | 8/8 (100%) |
| `Frantic` | 4/7 (57.1%) | 7/7 (100%) | 2/7 (28.6%) | 5/7 (71.4%) | 7/7 (100%) |
| `PitchRail` | 0/7 (0%) | 7/7 (100%) | 1/7 (14.3%) | 0/7 (0%) | 7/7 (100%) |
| `Maelstrom` | 6/6 (100%) | 6/6 (100%) | 6/6 (100%) | 6/6 (100%) | 6/6 (100%) |
| `Scry` | 2/6 (33.3%) | 6/6 (100%) | 2/6 (33.3%) | 5/6 (83.3%) | 6/6 (100%) |
| `Parlor` | 0/6 (0%) | 6/6 (100%) | 2/6 (33.3%) | 3/6 (50%) | 6/6 (100%) |
| `Supercortex` | 7/7 (100%) | 7/7 (100%) | 4/7 (57.1%) | 4/7 (57.1%) | 7/7 (100%) |
| `Phaedrus` | 7/7 (100%) | 7/7 (100%) | 5/7 (71.4%) | 7/7 (100%) | 7/7 (100%) |
| `Kaylee` | 6/6 (100%) | 6/6 (100%) | 3/6 (50%) | 6/6 (100%) | 6/6 (100%) |
| `Simulacra` | 3/7 (42.9%) | 7/7 (100%) | 5/7 (71.4%) | 5/7 (71.4%) | 7/7 (100%) |
| `Bitter Lesson` | 3/7 (42.9%) | 7/7 (100%) | 1/7 (14.3%) | 4/7 (57.1%) | 7/7 (100%) |
| `LUFS` | 6/6 (100%) | 6/6 (100%) | 6/6 (100%) | 6/6 (100%) | 6/6 (100%) |
| `DuckDB` | 7/7 (100%) | 7/7 (100%) | 7/7 (100%) | 7/7 (100%) | 7/7 (100%) |

## Formatting, Punctuation & Speaker-Diarization Quirks (Voice Dictation & Chief-of-Staff Voice Memos)

- **Scribe v2 (`amber-harbor`)**: Terminal punctuation matched on 9/24 clips (37.5%); punctuation marks emitted 41 vs 57 reference; diarization mode `structured_word_labels` (2/2 dialogues detected 2 speakers; 2/2 matched all 4 spoken turns / 3 speaker changes).
- **Scribe v2 + terms (`cobalt-meadow`)**: Terminal punctuation matched on 14/24 clips (58.3%); punctuation marks emitted 46 vs 57 reference; diarization mode `structured_word_labels` (2/2 dialogues detected 2 speakers; 2/2 matched all 4 spoken turns / 3 speaker changes).
- **Helium (min) (`ochre-ridge`)**: Terminal punctuation matched on 24/24 clips (100%); punctuation marks emitted 58 vs 57 reference; diarization mode `none` (0/2 dialogues detected 2 speakers; 0/2 matched all 4 spoken turns / 3 speaker changes).
- **Helium (default) (`silver-brook`)**: Terminal punctuation matched on 24/24 clips (100%); punctuation marks emitted 60 vs 57 reference; diarization mode `none` (0/2 dialogues detected 2 speakers; 0/2 matched all 4 spoken turns / 3 speaker changes).
- **Helium + terms (`velvet-cove`)**: Terminal punctuation matched on 24/24 clips (100%); punctuation marks emitted 57 vs 57 reference; diarization mode `none` (0/2 dialogues detected 2 speakers; 0/2 matched all 4 spoken turns / 3 speaker changes).

### Prompted Speaker-Diarization Probe on `google/gemini-helium` (2-Speaker Clips)

- **dialogue-01**: detected 2/2 speakers, 4/4 spoken turns (3/3 speaker changes; 1959.39 ms, $0.00180).
- **dialogue-02**: detected 2/2 speakers, 4/4 spoken turns (3/3 speaker changes; 1792.7 ms, $0.00180).

## Blind Qualitative Comparison Samples (Heroku Codenames)

### clean-01 (clean)

- **Ground Truth:** Update the Manaburn spacing tokens before shipping the Moku lesson screen, then verify Proviso policy checks across Mirrodin and Persephone.
- **`cobalt-meadow`** (WER 0% norm / 10% overall, jargon 5/5): Update the Manaburn spacing tokens before shipping the Moku lesson screen. Then verify Proviso policy checks across Mirrodin and Persephone.
- **`velvet-cove`** (WER 0% norm / 10% overall, jargon 5/5): Update the Manaburn spacing tokens before shipping the Moku lesson screen. Then verify Proviso policy checks across Mirrodin and Persephone.
- **`amber-harbor`** (WER 15% norm / 30% overall, jargon 3/5): Update the Mana Burn spacing tokens before shipping the Moku lesson screen. Then verify Proviso policy checks across Miradin and Persephone
- **`ochre-ridge`** (WER 15% norm / 20% overall, jargon 2/5): Update the mana burn spacing tokens before shipping the Moku lesson screen, then verify proviso policy checks across Miridan and Persephone.
- **`silver-brook`** (WER 5% norm / 15% overall, jargon 4/5): Update the Manaburn spacing tokens before shipping the Moku lesson screen. Then verify Proviso policy checks across Miridin and Persephone.

### noisy-01 (noisy_12db)

- **Ground Truth:** After refreshing Manaburn from master, Overmind verified the Maelstrom benchmark while Kaylee queried the archived timings in DuckDB.
- **`ochre-ridge`** (WER 5.56% norm / 11.11% overall, jargon 4/5): After refreshing Manaburn from Master, Overmind verified the Maelstrom benchmark while Kayleigh queried the archived timings in DuckDB.
- **`silver-brook`** (WER 0% norm / 0% overall, jargon 5/5): After refreshing Manaburn from master, Overmind verified the Maelstrom benchmark while Kaylee queried the archived timings in DuckDB.
- **`cobalt-meadow`** (WER 0% norm / 5.56% overall, jargon 5/5): After refreshing Manaburn from master, Overmind verified the Maelstrom benchmark while Kaylee queried the archived timings in DuckDB
- **`velvet-cove`** (WER 0% norm / 0% overall, jargon 5/5): After refreshing Manaburn from master, Overmind verified the Maelstrom benchmark while Kaylee queried the archived timings in DuckDB.
- **`amber-harbor`** (WER 0% norm / 11.11% overall, jargon 4/5): After refreshing ManaBurn from master, Overmind verified the Maelstrom benchmark while Kaylee queried the archived timings in DuckDB

### dialogue-01 (dialogue_2spk)

- **Ground Truth:** Did Overmind finish the Spellbook verification for Manaburn and Moku this morning? Yes, Proviso and Mirrodin both passed, and Persephone is ready for the release tag. What about Cantrip dictation latency and the Frantic queue alerts? Cantrip stayed fast on short clips, and PitchRail cleared every visual check on mobile.
- **`cobalt-meadow`** (WER 0% norm / 2% overall, jargon 11/11): Did Overmind finish the Spellbook verification for Manaburn and Moku this morning? Yes. Proviso and Mirrodin both passed, and Persephone is ready for the release tag. What about Cantrip dictation latency and the Frantic queue alerts? Cantrip stayed fast on short clips, and PitchRail cleared every visual check on mobile.
- **`amber-harbor`** (WER 8% norm / 16% overall, jargon 5/11): Did Overmind finish the spellbook verification for Mana Burn and Moku this morning? Yes. Proviso and Miradin both passed, and Persephone is ready for the release tag. What about Camtrip dictation latency and the frantic queue alerts? Cantrip stayed fast on short clips, and Pitchrail cleared every visual check on mobile.
- **`ochre-ridge`** (WER 0% norm / 14% overall, jargon 5/11): Did Overmind finish the spellbook verification for manaburn and moku this morning? Yes. Proviso and Mirrodin both passed, and Persephone is ready for the release tag. What about cantrip dictation latency and the frantic queue alerts? Cantrip stayed fast on short clips, and Pitchrail cleared every visual check on mobile.
- **`silver-brook`** (WER 0% norm / 4% overall, jargon 9/11): Did Overmind finish the spellbook verification for Manaburn and Moku this morning? Yes, Proviso and Mirrodin both passed, and Persephone is ready for the release tag. What about Cantrip dictation latency and the Frantic queue alerts? Cantrip stayed fast on short clips, and Pitchrail cleared every visual check on mobile.
- **`velvet-cove`** (WER 0% norm / 0% overall, jargon 11/11): Did Overmind finish the Spellbook verification for Manaburn and Moku this morning? Yes, Proviso and Mirrodin both passed, and Persephone is ready for the release tag. What about Cantrip dictation latency and the Frantic queue alerts? Cantrip stayed fast on short clips, and PitchRail cleared every visual check on mobile.

### Unseal Key

- `amber-harbor` → `scribe-v2`
- `cobalt-meadow` → `scribe-v2-keyterms`
- `ochre-ridge` → `gemini-helium-minimal`
- `silver-brook` → `gemini-helium-default`
- `velvet-cove` → `gemini-helium-minimal-glossary`
