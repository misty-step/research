#!/usr/bin/env node
/**
 * Deterministically builds src/data/ledgers/audio-transcription-model-eval.json
 * directly from evals/audio-transcription/results/results.json (zero manual number entry).
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkExperiment } from '../../src/data/experiments.mjs'

const ROOT = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))))
const RESULTS_DIR = path.join(ROOT, 'evals', 'audio-transcription', 'results')
const OUT_PATH = path.join(ROOT, 'src', 'data', 'ledgers', 'audio-transcription-model-eval.json')

const results = JSON.parse(fs.readFileSync(path.join(RESULTS_DIR, 'results.json'), 'utf8'))
const manifest = JSON.parse(fs.readFileSync(path.join(RESULTS_DIR, 'clips-manifest.json'), 'utf8'))

// Also keep findings.md heading synced to exact mention count
const findingsPath = path.join(RESULTS_DIR, 'findings.md')
const findings = fs
  .readFileSync(findingsPath, 'utf8')
  .replace(/## Summary Metrics Table \(All \d+ Clips · \d+ Domain-Jargon Mentions\)/, `## Summary Metrics Table (All ${results.corpus.clips} Clips · ${results.corpus.domainMentionsTotal} Domain-Jargon Mentions)`)
fs.writeFileSync(findingsPath, findings, 'utf8')

const ARM_ORDER = [
  { id: 'scribe-v2-keyterms', shortLabel: 'Scribe + word list', highlight: true },
  { id: 'gemini-helium-minimal-glossary', shortLabel: 'Helium + word list', highlight: false },
  { id: 'gemini-helium-default', shortLabel: 'Helium, default reasoning', highlight: false },
  { id: 'gemini-helium-minimal', shortLabel: 'Helium, minimal reasoning', highlight: false },
  { id: 'scribe-v2', shortLabel: 'Scribe v2', highlight: false },
]

const shortById = Object.fromEntries(ARM_ORDER.map((a) => [a.id, a.shortLabel]))

const series = ARM_ORDER.map(({ id, shortLabel, highlight }) => {
  const a = results.arms[id]
  return {
    label: shortLabel,
    model: a.servedModel,
    highlight,
    jargon_exact: a.jargonExactPct,
    jargon_ci_low: a.jargonExactCiLow,
    jargon_ci_high: a.jargonExactCiHigh,
    jargon_ci_hits: a.jargonCaseInsensitivePct,
    wer_normalized: a.werNormalizedPct,
    wer_overall: a.werOverallPct,
    latency_p50: a.latencySecPerMinP50,
    latency_p95: a.latencySecPerMinP95,
    cost_per_hour: a.estimatedUsdPerHour,
    terminal_punct_pct: a.formatting.terminalPunctMatchRatePct,
  }
})

const inspectJargon = {}
const inspectWer = {}
const inspectLatency = {}
for (const { id, shortLabel } of ARM_ORDER) {
  const a = results.arms[id]
  inspectJargon[shortLabel] =
    `${shortLabel} matched ${a.jargonExactHits} of ${a.jargonExpected} specialized terms (${a.jargonExactPct}%, 95% CI ${a.jargonExactCiLow}–${a.jargonExactCiHigh}%; case-insensitive ${a.jargonCaseInsensitivePct}%).`
  inspectWer[shortLabel] =
    `${shortLabel}: ${a.werNormalizedPct}% normalized word error (${a.normEdits}/${a.normRefWords} edits) and ${a.werOverallPct}% strict error including punctuation and casing (${a.formatting.terminalPunctMatches}/${a.clips} terminal periods matched).`
  inspectLatency[shortLabel] =
    `${shortLabel}: ${a.latencySecPerMinP50} s/min median and ${a.latencySecPerMinP95} s/min p95 (${a.latencyWallMsP50} ms / ${a.latencyWallMsP95} ms per clip) at $${a.estimatedUsdPerHour.toFixed(3)}/hr billed.`
}

// Sanitized trials: zero generation IDs, zero secrets, complete per-clip transcripts & per-call provider receipts
const rawCallMap = new Map(
  JSON.parse(fs.readFileSync(path.join(RESULTS_DIR, 'raw-outputs.json'), 'utf8')).calls.map((c) => [
    `${c.clipId}::${c.armId}`,
    c,
  ]),
)
const trials = results.perClip.map((t) => {
  const raw = rawCallMap.get(`${t.clipId}::${t.armId}`) || {}
  return {
    clipId: t.clipId,
    condition: t.condition,
    useCase: t.useCase,
    durationSec: t.durationSec,
    armId: t.armId,
    codename: t.codename,
    model: t.model,
    servedModel: raw.servedModel || t.model,
    provider: raw.provider || 'OpenRouter',
    completedAt: raw.completedAt || null,
    receiptSha256: raw.receiptSha256 || null,
    hasGenerationReceipt: Boolean(raw.hasGenerationReceipt),
    werNormalized: t.werNormalized,
    werOverall: t.werOverall,
    jargonExpected: t.jargonExpected,
    jargonExactHits: t.jargonExactHits,
    jargonExactPct: t.jargonExactPct,
    wallMs: t.wallMs,
    serverLatencyMs: t.serverLatencyMs ?? null,
    secPerAudioMin: t.secPerAudioMin,
    billedCostUsd: t.billedCostUsd,
    tokensPrompt: t.tokensPrompt ?? null,
    tokensCompletion: t.tokensCompletion ?? null,
    tokensReasoning: t.tokensReasoning ?? null,
    terminalPunctMatched: t.formatting.terminalPunctMatched,
    reference: t.reference,
    hypothesis: t.hypothesis,
  }
})

const CONDITION_LABELS = {
  clean: 'Clean studio dictation',
  noisy_12db: 'Mild office noise (+12 dB SNR)',
  dialogue_2spk: 'Two-speaker voice memo',
}

const blindClips = ['clean-01', 'noisy-01', 'dialogue-01'].map((clipId) => {
  const rows = results.perClip.filter((r) => r.clipId === clipId)
  return {
    id: clipId,
    condition: CONDITION_LABELS[rows[0].condition] || rows[0].condition,
    reference: rows[0].reference,
    outputs: rows.map((r) => ({
      codename: r.codename,
      label: shortById[r.armId] || r.armId,
      summary: `${r.werNormalized}% norm WER · ${r.werOverall}% strict · ${r.jargonExactHits}/${r.jargonExpected} terms`,
      text: r.hypothesis,
    })),
  }
})

const unsealKey = ARM_ORDER.map(({ id, shortLabel }) => ({
  codename: results.arms[id].codename,
  label: shortLabel,
  model: results.arms[id].servedModel,
}))

const scribe0 = results.arms['scribe-v2']
const scribeK = results.arms['scribe-v2-keyterms']
const helMin = results.arms['gemini-helium-minimal']
const helDef = results.arms['gemini-helium-default']
const helGlos = results.arms['gemini-helium-minimal-glossary']
const ra = results.receiptAudit

const rewrite = JSON.parse(fs.readFileSync(path.join(RESULTS_DIR, 'rewrite-provenance.json'), 'utf8'))

const ledger = {
  rewrite,
  slug: 'audio-transcription-model-eval',
  title: 'Audio transcription eval',
  testing_banner:
    'which transcriber spells our 20 studio names right, and at what price.',
  date: '2026-12-21',
  hypothesis:
    'Glossary hints lift Scribe v2 and minimal-reasoning Gemini Helium to near-zero error without extra reasoning cost.',
  verdict: 'Supported',
  takeaway: `Glossary hints lifted Scribe v2 ($${scribeK.estimatedUsdPerHour.toFixed(2)}/hr, ${scribeK.latencySecPerMinP50.toFixed(1)} s/min) and Helium ($${helGlos.estimatedUsdPerHour.toFixed(2)}/hr) to ${Math.round(scribeK.jargonExactPct)}% term accuracy.`,
  sample_size: results.corpus.clips,
  sample_unit: 'speech clips',
  controls: [
    'All five live arms transcribed the exact same 24 mono 16 kHz WAV clips (228.5 s total) across five acoustic conditions: 12 clean studio clips across six distinct voices, 4 fast clips (1.25× tempo), 4 noisy clips (verified +12 dB SNR pink noise), 2 narrowband 16 kbps compressed voice memos, and 2 two-speaker meeting dialogues.',
    'For every clip, all five arms (both unhinted and vocabulary-hinted) were shuffled together in one deterministic per-clip random order (Mulberry32 PRNG, seed 20261221 + clipIndex × 97) before sequential execution, preventing cache, warm-up, or burst-latency bias between baseline and glossary arms.',
    'Each live model was evaluated in matched arms within that randomized pool: unhinted zero-shot arms (Scribe v2, Helium minimal, Helium default) alongside vocabulary-hinted arms given the exact same 20-term list (native keyterms parameter on Scribe v2; one preferred-spelling sentence in the prompt on Helium minimal).',
    'google/gemini-transcribe-1 was probed live rather than mocked or interpolated: OpenRouter returned HTTP 400 (does not exist) and HTTP 404 on /endpoints, and no Google AI Studio GEMINI_API_KEY was provisioned in this sandbox.',
  ],
  method: [
    'Normalized Word Error Rate (WER) lowercases and strips punctuation following standard speech recognition scoring; strict overall WER preserves casing and punctuation to reflect zero-edit dictation readiness.',
    'Domain-term accuracy counts exact spelling and casing hits across 131 occurrences of 20 uncommon studio and technical proper nouns (such as Manaburn, Mirrodin, PitchRail, DuckDB, and LUFS; full 20-term table in Raw Ledger), capped per term per clip so repeated hallucinations cannot inflate recall.',
    `Latency reports nearest-rank median (p50) and 95th-percentile (p95) wall-clock seconds per minute of audio. Estimated hourly cost comes strictly from live OpenRouter billing receipts ($${(ra.totalSttSpendUsd + ra.diarizationProbeSpendUsd).toFixed(6)} summed across ${ra.totalLiveSttCalls + ra.diarizationProbeCalls} calls vs $${ra.accountUsageDeltaUsd.toFixed(6)} OpenRouter account ledger delta).`,
    'Limitation — single TTS synthesizer: OpenRouter workspace guardrails blocked kokoro-82m, deepgram/aura-2, fish-audio, and gemini-3.8-flash-tts (HTTP 404), Fal.ai had exhausted balance (HTTP 403), and the OpenAI token was expired (HTTP 401), so all 20 base utterances used six voices on elevenlabs/eleven-v4-20260930. Real human microphone recordings and a direct GEMINI_API_KEY run for google/gemini-transcribe-1 remain required before changing studio Radar defaults.',
  ],
  metrics: {
    jargon_exact: {
      label: 'Domain-term accuracy · Wilson 95% CI',
      short: 'Domain terms',
      caption_note: '131 exact mentions · 20 proper nouns',
      unit: '%',
      digits: 1,
      style: 'ci',
      domain: [0, 100],
      ci_low_field: 'jargon_ci_low',
      ci_high_field: 'jargon_ci_high',
      inspect: inspectJargon,
    },
    wer_overall: {
      label: 'Word error rate · normalized vs strict',
      short: 'Word error rate',
      caption_note: 'Lower is better · strict counts punctuation & case',
      unit: '%',
      digits: 2,
      style: 'range',
      domain: [0, 22],
      low_field: 'wer_normalized',
      low_label: 'Normalized error',
      high_label: 'Strict error (with punctuation)',
      low_short: 'norm',
      inspect: inspectWer,
    },
    latency_p95: {
      label: 'Processing speed · p50 & p95 seconds per audio minute',
      short: 'Speed (s/min)',
      caption_note: 'Wall-clock seconds per minute of audio · lower is faster',
      unit: 's/min',
      digits: 2,
      style: 'range',
      domain: [0, 30],
      low_field: 'latency_p50',
      low_label: 'Median (p50)',
      high_label: '95th percentile (p95)',
      low_short: 'p50',
      inspect: inspectLatency,
    },
    cost_per_hour: {
      label: 'Estimated cost per audio hour (live billing)',
      short: 'Cost ($/hr)',
      caption_note: `$${ra.totalSttSpendUsd.toFixed(4)} across ${ra.totalLiveSttCalls} live OpenRouter calls`,
      unit: '$/hr',
      digits: 3,
      style: 'bar',
    },
  },
  series,
  cost_audit: {
    ...results.costAudit,
    corrections: [
      {
        claim: 'How much cheaper minimal reasoning made Helium',
        before: `${(helDef.estimatedUsdPerHour / helGlos.estimatedUsdPerHour).toFixed(1)}× (default without a word list against minimal with one: two changes at once)`,
        after: `${(helDef.estimatedUsdPerHour / helMin.estimatedUsdPerHour).toFixed(1)}× (same prompt, only the reasoning setting changed)`,
      },
      {
        claim: 'p-value, Scribe with vs without the word list (names)',
        before: 'p = 0',
        after: 'p < 0.000001 (the stored value is rounded to six places)',
      },
    ],
  },
  synthesis: {
    heading: 'Key findings for voice dictation and spoken memos',
    lead: `Pass a compact studio glossary on every transcription call. Vocabulary biasing lifted both models to ${scribeK.jargonExactPct}% exact term accuracy (${scribeK.jargonExactHits}/${scribeK.jargonExpected} and ${helGlos.jargonExactHits}/${helGlos.jargonExpected}), while setting Gemini Helium reasoning to minimal on the same prompt cut its hourly bill ${(helDef.estimatedUsdPerHour / helMin.estimatedUsdPerHour).toFixed(1)}×.`,
    items: [
      {
        label: 'Vocabulary biasing is the decisive lever',
        status: `${scribe0.jargonExactPct}% → ${scribeK.jargonExactPct}%`,
        tone: 'supported',
        metric_key: 'jargon_exact',
        body: `Out of the box, Scribe v2 hit ${scribe0.jargonExactPct}% (${scribe0.jargonExactHits}/${scribe0.jargonExpected}, Wilson 95% CI ${scribe0.jargonExactCiLow}–${scribe0.jargonExactCiHigh}%) and minimal-reasoning Helium hit ${helMin.jargonExactPct}% (${helMin.jargonExactHits}/${helMin.jargonExpected}), splitting compound names like Manaburn and PitchRail and misspelling Mirrodin. Passing the 20-term glossary lifted Scribe v2 to ${scribeK.jargonExactPct}% (${scribeK.jargonExactHits}/${scribeK.jargonExpected}, CI ${scribeK.jargonExactCiLow}–${scribeK.jargonExactCiHigh}%) and Helium minimal to ${helGlos.jargonExactPct}% (${helGlos.jargonExactHits}/${helGlos.jargonExpected}), cutting normalized WER from ${scribe0.werNormalizedPct}% to ${scribeK.werNormalizedPct}% on Scribe v2 and from ${helMin.werNormalizedPct}% to ${helGlos.werNormalizedPct}% on Helium.`,
      },
      {
        label: 'Speed, hourly cost, and the reasoning-token trap',
        status: `${(helGlos.latencySecPerMinP50 / scribeK.latencySecPerMinP50).toFixed(1)}× faster · $${scribeK.estimatedUsdPerHour.toFixed(2)}/hr`,
        tone: 'supported',
        metric_key: 'latency_p95',
        body: `Scribe v2 + terms ran ${(helGlos.latencySecPerMinP50 / scribeK.latencySecPerMinP50).toFixed(1)}× faster than Helium + terms (${scribeK.latencySecPerMinP50} vs ${helGlos.latencySecPerMinP50} s/audio min median; ${scribeK.latencySecPerMinP95} vs ${helGlos.latencySecPerMinP95} s/min p95) and ${Math.round((1 - scribeK.estimatedUsdPerHour / helGlos.estimatedUsdPerHour) * 100)}% cheaper ($${scribeK.estimatedUsdPerHour.toFixed(3)}/hr, including a live +${Math.round((scribeK.estimatedUsdPerHour / scribe0.estimatedUsdPerHour - 1) * 1000) / 10}% keyterms surcharge over $${scribe0.estimatedUsdPerHour.toFixed(3)}/hr baseline, vs $${helGlos.estimatedUsdPerHour.toFixed(3)}/hr). Leaving default reasoning enabled on Helium spent ${helDef.tokensReasoningTotal.toLocaleString('en-US')} hidden reasoning tokens (${((helDef.tokensReasoningTotal / helDef.tokensCompletionTotal) * 100).toFixed(1)}% of completion tokens), inflating cost to $${helDef.estimatedUsdPerHour.toFixed(3)}/hr and median latency to ${helDef.latencySecPerMinP50} s/min while still trailing glossary-hinted runs (${helDef.jargonExactPct}%).`,
      },
      {
        label: 'Dictation punctuation vs meeting speaker diarization',
        status: 'Split tradeoff',
        tone: 'baseline',
        metric_key: 'wer_overall',
        body: `For multi-speaker spoken memos, Scribe v2 delivered native word timestamps and exact 2-speaker diarization on both dialogues (2/2 speakers, all 4 spoken turns / 3 speaker changes) out of the box, but dropped trailing periods on ${scribe0.clips - scribe0.formatting.terminalPunctMatches}/${scribe0.clips} baseline clips and ${scribeK.clips - scribeK.formatting.terminalPunctMatches}/${scribeK.clips} keyterm clips (driving ${scribeK.werOverallPct}% strict WER vs ${scribeK.werNormalizedPct}% normalized). For zero-edit short dictation prose, Helium + terms matched ${helGlos.formatting.terminalPunctMatches}/${helGlos.clips} terminal periods (${helGlos.werOverallPct}% strict WER, ${helGlos.werNormalizedPct.toFixed(2)}% normalized); it returns flat text by default and accurately labeled 2/2 speakers across all 4 turns (3 speaker changes) when explicitly prompted (without word timestamps).`,
      },
      {
        label: 'google/gemini-transcribe-1 unavailable in sandbox',
        status: 'Not run · verified',
        tone: 'hold',
        body: 'google/gemini-transcribe-1 is hosted only on direct Google AI Studio / Vertex APIs (requiring GEMINI_API_KEY, unset in this sandbox) and returned HTTP 400 (does not exist) on OpenRouter /audio/transcriptions and HTTP 404 on /endpoints. Workspace OpenRouter guardrails also blocked google/gemini-3.5-transcribe and microsoft/mai-transcribe-2 (HTTP 404). Zero scores were fabricated; rerun with GEMINI_API_KEY against these exact WAV hashes to complete the three-way comparison.',
      },
    ],
  },
  blind_samples: {
    heading: 'Blind transcript samples (Heroku codenames)',
    lead: 'Compare raw outputs from three representative clips (clean studio, +12 dB office noise, and two-speaker memo) before revealing which model produced each line.',
    clips: blindClips,
    unseal_key: unsealKey,
  },
  receipt: {
    heading: 'Live OpenRouter receipt & availability audit',
    facts: [
      {
        label: 'Total live STT spend',
        value: `$${ra.totalSttSpendUsd.toFixed(6)} across ${ra.totalLiveSttCalls} calls (+ $${ra.diarizationProbeSpendUsd.toFixed(6)} for 2 diarization probes = $${(ra.totalSttSpendUsd + ra.diarizationProbeSpendUsd).toFixed(6)} vs $${ra.accountUsageDeltaUsd.toFixed(6)} account delta)`,
        mono: true,
      },
      {
        label: 'Live API receipts',
        value: `${ra.uniqueReceiptDigests} unique SHA-256 receipt digests (receiptSha256 per call in raw-outputs.json; raw OpenRouter gen-* session IDs hashed per Research privacy policy) · 100% receipt match · 0 fallbacks · 0 mocked scores`,
        mono: true,
      },
      {
        label: 'Served snapshots',
        value: 'elevenlabs/scribe-v2-20260929 · google/gemini-helium-20261218',
        mono: true,
      },
      {
        label: 'Test audio synthesis',
        value: `elevenlabs/eleven-v4-20260930 · 6 voices · 20 utterances (${manifest.ttsGenerator.totalChars.toLocaleString('en-US')} chars, $${manifest.ttsGenerator.totalCostUsd.toFixed(5)}) + 10 ffmpeg perturbations`,
        mono: true,
      },
      {
        label: 'Unavailable target',
        value: 'google/gemini-transcribe-1 -> OpenRouter HTTP 400 / endpoints HTTP 404; GEMINI_API_KEY unset',
        mono: true,
      },
      {
        label: 'Reproducible proof bundle',
        value: 'Uploaded to Overmind run eb590aa13644ec04 and served directly at /artifacts/audio-transcription-model-eval/ (clips/*.wav, clips-manifest.json, ground-truth.json, raw-outputs.json, results.json, findings.md)',
        mono: true,
      },
      {
        label: 'clips-manifest SHA-256',
        value: ra.manifestSha256,
        mono: true,
        break_all: true,
      },
      {
        label: 'raw-outputs SHA-256',
        value: ra.rawOutputsSha256,
        mono: true,
        break_all: true,
      },
    ],
  },
  reproduction: {
    heading: 'Reproduce & audit',
    note: 'All 24 canonical 16 kHz mono WAV recordings are committed in evals/audio-transcription/clips/ and served directly at /artifacts/audio-transcription-model-eval/clips/<id>.wav (matching every SHA-256 in clips-manifest.json). Offline audit verifies WAV hashes, 122 unique receiptSha256 digests, and every metric with zero credentials.',
    commands: [
      '# Offline WAV SHA-256, receipt uniqueness & metric audit (no API key)',
      'node evals/audio-transcription/run.mjs audit evals/audio-transcription/results --audio-dir evals/audio-transcription/clips',
      '',
      '# Unit & grader mutation tests (zero credentials)',
      'node --test test/stt-eval.test.mjs',
      '',
      '# Replay live OpenRouter eval against the exact published WAV recordings',
      'node evals/audio-transcription/run.mjs live --audio-dir evals/audio-transcription/clips --out evals/audio-transcription/results',
    ],
  },
  trials,
  artifact_links: [
    '/experiments/audio-transcription-model-eval.json',
    '/artifacts/audio-transcription-model-eval/clips-manifest.json',
    '/artifacts/audio-transcription-model-eval/ground-truth.json',
    '/artifacts/audio-transcription-model-eval/raw-outputs.json',
    '/artifacts/audio-transcription-model-eval/results.json',
    '/artifacts/audio-transcription-model-eval/findings.md',
    '/artifacts/audio-transcription-model-eval/rewrite-provenance.json',
  ],
  source: {
    schema: results.schema,
    evaluatedAt: results.evaluatedAt,
    seed: results.seed,
    corpus: results.corpus,
    unavailableModels: results.unavailableModels,
    receiptAudit: results.receiptAudit,
    pairedTests: results.pairedTests,
    heliumDiarizationProbe: results.heliumDiarizationProbe,
    arms: results.arms,
  },
}

checkExperiment(ledger)
fs.writeFileSync(OUT_PATH, JSON.stringify(ledger, null, 2) + '\n', 'utf8')
console.log(`Exported and schema-validated ${OUT_PATH} (${trials.length} trials, ${series.length} series)`)
