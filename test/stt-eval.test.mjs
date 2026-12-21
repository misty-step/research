import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DOMAIN_TERMS, buildAllClipSpecs } from '../evals/audio-transcription/corpus.mjs'
import {
  PRICING,
  auditCosts,
  computeWer,
  exactSignTestPValue,
  percentile,
  scoreDiarization,
  scoreDomainTerms,
  scoreFormatting,
  wilsonCiPct,
} from '../evals/audio-transcription/metrics.mjs'

test('corpus covers all 20 Misty Step domain terms across 24 clips with balanced strata', () => {
  assert.equal(DOMAIN_TERMS.length, 20)
  const clips = buildAllClipSpecs()
  assert.equal(clips.length, 24)

  const counts = Object.fromEntries(DOMAIN_TERMS.map((t) => [t, 0]))
  for (const clip of clips) {
    const scored = scoreDomainTerms(clip.transcript, clip.transcript, DOMAIN_TERMS)
    assert.equal(scored.exactRate, 1, `clip ${clip.id} must self-match 100%`)
    for (const [term, info] of Object.entries(scored.perTerm)) {
      counts[term] += info.expected
    }
  }
  for (const term of DOMAIN_TERMS) {
    assert.ok(counts[term] >= 6, `term ${term} appears only ${counts[term]} times (expected >= 6)`)
  }
})

test('grader mutation test: control passes 0% WER / 100% jargon, injected bugs fail deterministically, restoration passes', () => {
  const control =
    'Phaedrus updated Manaburn and PitchRail, then exported DuckDB loudness in LUFS using the Bitter Lesson.'

  // 1. Clean control passes perfectly
  const cleanWer = computeWer(control, control)
  const cleanJargon = scoreDomainTerms(control, control, DOMAIN_TERMS)
  assert.equal(cleanWer.overall.wer, 0)
  assert.equal(cleanWer.normalized.wer, 0)
  assert.equal(cleanJargon.expectedTotal, 6)
  assert.equal(cleanJargon.exactHits, 6)
  assert.equal(cleanJargon.exactRate, 1)

  // 2. Inject plausible real-world ASR bugs: split compound, wrong proper noun, wrong casing, dropped punctuation
  const mutated =
    'Faders updated Mana Burn and Pitch Rail, then exported duck DB loudness in lufs using the bitter lesson'
  const mutWer = computeWer(control, mutated)
  const mutJargon = scoreDomainTerms(control, mutated, DOMAIN_TERMS)
  const mutFmt = scoreFormatting(control, mutated)

  assert.ok(mutWer.normalized.wer > 0.25, `expected mutated normalized WER > 0.25, got ${mutWer.normalized.wer}`)
  assert.ok(mutWer.overall.wer > mutWer.normalized.wer, 'overall WER must penalize casing/punctuation regressions')
  assert.equal(mutJargon.exactHits, 0, 'all 6 mutated domain terms must fail exact-form check')
  assert.equal(mutJargon.caseInsensitiveHits, 2, 'only lufs and bitter lesson match case-insensitively')
  assert.equal(mutFmt.terminalPunctMatched, false, 'dropped terminal period must be detected')

  // 3. Duplicate hallucination cap: repeating a word twice must never exceed reference occurrence count
  const dupHyp = 'Manaburn Manaburn Manaburn'
  const dupScore = scoreDomainTerms('Ship Manaburn today.', dupHyp, DOMAIN_TERMS)
  assert.equal(dupScore.exactHits, 1)
  assert.equal(dupScore.exactRate, 1)

  // 4. Restored control passes again
  const restoredWer = computeWer(control, control)
  const restoredJargon = scoreDomainTerms(control, control, DOMAIN_TERMS)
  assert.equal(restoredWer.overall.wer, 0)
  assert.equal(restoredJargon.exactHits, 6)
})

test('statistical helpers and diarization scorer produce exact values', () => {
  const ci = wilsonCiPct(100, 130)
  assert.equal(ci.rate, 76.92)
  assert.ok(ci.low > 68 && ci.low < 70)
  assert.ok(ci.high > 83 && ci.high < 85)

  assert.equal(percentile([10, 20, 30, 40, 50], 50), 30)
  assert.equal(percentile([10, 20, 30, 40, 50], 95), 50)
  assert.equal(exactSignTestPValue(12, 0), 0.000488)
  assert.equal(exactSignTestPValue(6, 6), 1)

  const dialogueClip = buildAllClipSpecs().find((c) => c.id === 'dialogue-01')
  const diarOk = scoreDiarization(dialogueClip, {
    text: 'a b c d',
    words: [
      { word: 'Did', speaker_label: 'speaker_0' },
      { word: 'Yes', speaker_label: 'speaker_1' },
      { word: 'What', speaker_label: 'speaker_0' },
      { word: 'Cantrip', speaker_label: 'speaker_1' },
    ],
  })
  assert.equal(diarOk.speakerCountExact, true)
  assert.equal(diarOk.transitionsExact, true)

  const diarNone = scoreDiarization(dialogueClip, { text: 'Flat transcript with no speaker breaks.', words: [] })
  assert.equal(diarNone.mode, 'none')
  assert.equal(diarNone.speakerCountExact, false)
})

test('cost audit reproduces every billed call, and a planted per-1k unit bug is caught', () => {
  const read = (file) => JSON.parse(readFileSync(new URL(`../evals/audio-transcription/results/${file}`, import.meta.url)))
  const { calls } = read('raw-outputs.json')
  const durations = new Map(read('clips-manifest.json').clips.map((c) => [c.id, c.durationSec]))
  const worstGap = (pricing) =>
    Math.max(...Object.values(auditCosts(calls, durations, pricing)).map((a) => a.maxCallDiffUsd))

  assert.ok(worstGap(PRICING) <= 1e-8)
  assert.ok(worstGap({ ...PRICING, heliumOutputUsdPerMTok: PRICING.heliumOutputUsdPerMTok * 1000 }) > 1)
  assert.ok(worstGap(PRICING) <= 1e-8)

  const helium = auditCosts(calls, durations)['gemini-helium-default']
  assert.equal(helium.reasoningTokens, 14771)
  assert.equal(helium.visibleOutputTokens, 764)
  assert.equal(helium.billedUsd, 0.129954)
  assert.equal(helium.usdPerHour, 2.0471)
})
