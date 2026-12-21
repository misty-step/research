/**
 * Deterministic Speech-to-Text Evaluation Metrics & Statistical Utilities
 *
 * Zero external dependencies. Computes:
 *   - Overall WER (strict: preserves casing and punctuation-attached tokens)
 *   - Normalized WER (standard ASR: case-folded, punctuation-stripped, whitespace-collapsed)
 *   - Normalized CER (character error rate excluding spaces)
 *   - Domain-Jargon Accuracy (exact-form and case-insensitive hit rate on the 20 studio terms)
 *   - Punctuation & Formatting fidelity (terminal punctuation, sentence punctuation F1)
 *   - Speaker Diarization checks on 2-speaker clips
 *   - Exact Wilson 95% CI, nearest-rank p50/p95, and exact two-sided paired sign-test p-values
 */

import { DOMAIN_TERMS } from './corpus.mjs'

export const BLIND_CODENAMES = Object.freeze({
  'scribe-v2': 'amber-harbor',
  'scribe-v2-keyterms': 'cobalt-meadow',
  'gemini-helium-minimal': 'ochre-ridge',
  'gemini-helium-default': 'silver-brook',
  'gemini-helium-minimal-glossary': 'velvet-cove',
})

export function tokenizeStrict(text) {
  const s = String(text ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .trim()
  if (!s) return []
  return s.split(/\s+/)
}

export function normalizeText(text) {
  return String(text ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, ' ')
    .toLowerCase()
    .replace(/[^a-z0-9'\s]/g, ' ')
    .replace(/(^|\s)'+|'+(\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function tokenizeNormalized(text) {
  const norm = normalizeText(text)
  return norm ? norm.split(' ') : []
}

/**
 * Exact Wagner-Fischer Levenshtein edit distance with S/D/I breakdown.
 */
export function levenshteinAlign(refTokens, hypTokens) {
  const n = refTokens.length
  const m = hypTokens.length
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1))
  // op codes: 0 = match, 1 = sub, 2 = del, 3 = ins
  const op = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1))

  for (let i = 1; i <= n; i++) {
    dp[i][0] = i
    op[i][0] = 2
  }
  for (let j = 1; j <= m; j++) {
    dp[0][j] = j
    op[0][j] = 3
  }

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      if (refTokens[i - 1] === hypTokens[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1]
        op[i][j] = 0
      } else {
        const sub = dp[i - 1][j - 1] + 1
        const del = dp[i - 1][j] + 1
        const ins = dp[i][j - 1] + 1
        if (sub <= del && sub <= ins) {
          dp[i][j] = sub
          op[i][j] = 1
        } else if (del <= ins) {
          dp[i][j] = del
          op[i][j] = 2
        } else {
          dp[i][j] = ins
          op[i][j] = 3
        }
      }
    }
  }

  let i = n
  let j = m
  let substitutions = 0
  let deletions = 0
  let insertions = 0
  while (i > 0 || j > 0) {
    const code = op[i][j]
    if (code === 0) {
      i--
      j--
    } else if (code === 1) {
      substitutions++
      i--
      j--
    } else if (code === 2) {
      deletions++
      i--
    } else {
      insertions++
      j--
    }
  }

  return {
    edits: dp[n][m],
    substitutions,
    deletions,
    insertions,
    refLength: n,
    hypLength: m,
  }
}

export function computeWer(refText, hypText) {
  const refStrict = tokenizeStrict(refText)
  const hypStrict = tokenizeStrict(hypText)
  const overallAlign = levenshteinAlign(refStrict, hypStrict)

  const refNorm = tokenizeNormalized(refText)
  const hypNorm = tokenizeNormalized(hypText)
  const normAlign = levenshteinAlign(refNorm, hypNorm)

  const refChars = [...normalizeText(refText).replace(/\s+/g, '')]
  const hypChars = [...normalizeText(hypText).replace(/\s+/g, '')]
  const cerAlign = levenshteinAlign(refChars, hypChars)

  return {
    overall: {
      ...overallAlign,
      wer: overallAlign.refLength > 0 ? overallAlign.edits / overallAlign.refLength : 0,
    },
    normalized: {
      ...normAlign,
      wer: normAlign.refLength > 0 ? normAlign.edits / normAlign.refLength : 0,
    },
    cerNormalized: {
      edits: cerAlign.edits,
      refChars: cerAlign.refLength,
      cer: cerAlign.refLength > 0 ? cerAlign.edits / cerAlign.refLength : 0,
    },
  }
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function countTermMatches(text, term, caseSensitive) {
  // Match whole-word / whole-phrase occurrence (handles multi-word "Bitter Lesson", camelCase "PitchRail", "DuckDB", "LUFS")
  const pattern = `(?<![A-Za-z0-9])${escapeRegExp(term).replace(/\s+/g, '\\s+')}(?![A-Za-z0-9])`
  const re = new RegExp(pattern, caseSensitive ? 'g' : 'gi')
  const matches = String(text ?? '').match(re)
  return matches ? matches.length : 0
}

/**
 * Score exact-form and case-insensitive contiguous hits on the 20 studio domain terms.
 * Hits are capped per term per clip at the reference occurrence count so duplicate
 * hallucinations cannot inflate recall.
 */
export function scoreDomainTerms(refText, hypText, terms = DOMAIN_TERMS) {
  let expectedTotal = 0
  let exactHits = 0
  let caseInsensitiveHits = 0
  const perTerm = {}

  for (const term of terms) {
    const expected = countTermMatches(refText, term, true)
    if (expected === 0) continue
    const rawExact = countTermMatches(hypText, term, true)
    const rawCi = countTermMatches(hypText, term, false)
    const hitExact = Math.min(expected, rawExact)
    const hitCi = Math.min(expected, rawCi)
    expectedTotal += expected
    exactHits += hitExact
    caseInsensitiveHits += hitCi
    perTerm[term] = {
      expected,
      exactHits: hitExact,
      caseInsensitiveHits: hitCi,
      missedExact: expected - hitExact,
      missedCaseInsensitive: expected - hitCi,
    }
  }

  return {
    expectedTotal,
    exactHits,
    caseInsensitiveHits,
    exactRate: expectedTotal > 0 ? exactHits / expectedTotal : null,
    caseInsensitiveRate: expectedTotal > 0 ? caseInsensitiveHits / expectedTotal : null,
    perTerm,
  }
}

export function scoreFormatting(refText, hypText) {
  const ref = String(refText ?? '').trim()
  const hyp = String(hypText ?? '').trim()
  const refHasTerminal = /[.?!]$/.test(ref)
  const hypHasTerminal = /[.?!]$/.test(hyp)
  const refPunct = (ref.match(/[.,?!]/g) || []).length
  const hypPunct = (hyp.match(/[.,?!]/g) || []).length
  const refCommas = (ref.match(/,/g) || []).length
  const hypCommas = (hyp.match(/,/g) || []).length
  const refQuestions = (ref.match(/\?/g) || []).length
  const hypQuestions = (hyp.match(/\?/g) || []).length
  return {
    refHasTerminal,
    hypHasTerminal,
    terminalPunctMatched: refHasTerminal === hypHasTerminal,
    refPunctCount: refPunct,
    hypPunctCount: hypPunct,
    refCommas,
    hypCommas,
    refQuestions,
    hypQuestions,
    hasExtraMarkdownOrPreamble: /```|^\s*(transcript|here is|sure)/i.test(hyp),
  }
}

/**
 * Evaluate speaker diarization output on 2-speaker clips.
 */
export function scoreDiarization(clip, rawOutput) {
  if (!clip.speakers || clip.speakers.length < 2) return null
  const expectedSpeakers = clip.speakers.length
  const expectedTransitions = Math.max(0, (clip.turns?.length || 1) - 1)

  // Structured word-level diarization (e.g., ElevenLabs Scribe v2)
  if (Array.isArray(rawOutput?.words) && rawOutput.words.length > 0 && rawOutput.words.some((w) => w.speaker_label != null || w.speaker != null)) {
    const labels = rawOutput.words
      .map((w) => (w.speaker_label != null ? String(w.speaker_label) : w.speaker != null ? `speaker_${w.speaker}` : null))
      .filter(Boolean)
    const uniqueSpeakers = [...new Set(labels)]
    let transitions = 0
    for (let i = 1; i < labels.length; i++) {
      if (labels[i] !== labels[i - 1]) transitions++
    }
    return {
      mode: 'structured_word_labels',
      expectedSpeakers,
      detectedSpeakers: uniqueSpeakers.length,
      speakerCountExact: uniqueSpeakers.length === expectedSpeakers,
      expectedTurns: clip.turns?.length || 1,
      detectedTurns: transitions + 1,
      expectedTransitions,
      detectedTransitions: transitions,
      transitionsExact: transitions === expectedTransitions,
      speakers: uniqueSpeakers,
    }
  }

  // Text-level speaker tags (e.g., prompted LLM output "Speaker 1: ...")
  const text = String(rawOutput?.text ?? '')
  const tagLines = text
    .split(/\n+/)
    .map((line) => /^\s*(?:\*{0,2})?(Speaker\s*[A-Za-z0-9]+)\s*:/i.exec(line)?.[1]?.toLowerCase() || null)
    .filter(Boolean)
  if (tagLines.length > 0) {
    const uniqueSpeakers = [...new Set(tagLines)]
    let transitions = 0
    for (let i = 1; i < tagLines.length; i++) {
      if (tagLines[i] !== tagLines[i - 1]) transitions++
    }
    return {
      mode: 'text_speaker_labels',
      expectedSpeakers,
      detectedSpeakers: uniqueSpeakers.length,
      speakerCountExact: uniqueSpeakers.length === expectedSpeakers,
      expectedTurns: clip.turns?.length || 1,
      detectedTurns: tagLines.length,
      expectedTransitions,
      detectedTransitions: transitions,
      transitionsExact: transitions === expectedTransitions,
      speakers: uniqueSpeakers,
    }
  }

  return {
    mode: 'none',
    expectedSpeakers,
    detectedSpeakers: 1,
    speakerCountExact: false,
    expectedTurns: clip.turns?.length || 1,
    detectedTurns: 1,
    expectedTransitions,
    detectedTransitions: 0,
    transitionsExact: false,
    speakers: [],
  }
}

/**
 * Exact Wilson 95% confidence interval for a binomial proportion (returned in 0..100%).
 */
export function wilsonCiPct(successes, total, z = 1.959963984540054) {
  if (total <= 0) return { rate: 0, low: 0, high: 0 }
  const p = successes / total
  const z2 = z * z
  const denom = 1 + z2 / total
  const center = (p + z2 / (2 * total)) / denom
  const half = (z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total)) / denom
  return {
    rate: Number((p * 100).toFixed(2)),
    low: Number((Math.max(0, center - half) * 100).toFixed(2)),
    high: Number((Math.min(1, center + half) * 100).toFixed(2)),
  }
}

/**
 * Nearest-rank percentile (deterministic, matches supercortex stt-audio convention).
 */
export function percentile(values, p) {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  if (p <= 0) return sorted[0]
  if (p >= 100) return sorted[sorted.length - 1]
  const rank = Math.ceil((p / 100) * sorted.length)
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank - 1))]
}

function logFactorial(n) {
  let s = 0
  for (let i = 2; i <= n; i++) s += Math.log(i)
  return s
}

function binomProb(k, n) {
  return Math.exp(logFactorial(n) - logFactorial(k) - logFactorial(n - k) - n * Math.LN2)
}

/**
 * Exact two-sided paired sign test p-value across non-tied paired differences.
 */
export function exactSignTestPValue(winsA, winsB) {
  const n = winsA + winsB
  if (n === 0) return 1
  const k = Math.min(winsA, winsB)
  let tail = 0
  for (let i = 0; i <= k; i++) tail += binomProb(i, n)
  return Math.min(1, Number((2 * tail).toFixed(6)))
}

/**
 * Seeded deterministic PRNG (Mulberry32) for reproducible arm-order shuffling.
 */
export function mulberry32(seed) {
  let a = seed >>> 0
  return function next() {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function deterministicShuffle(items, seed) {
  const arr = [...items]
  const rng = mulberry32(seed)
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

/**
 * List prices, read 2026-12-21 from https://openrouter.ai/api/v1/models (and the per-model
 * /endpoints list) and matched against Google's own pages
 * https://aistudio.google.com/docs/pricing and
 * https://cloud.google.com/vertex-ai/generative-ai/pricing (standard tier, global).
 * Scribe's with-word-list rate is not in public metadata: it is the rate observed on billed calls.
 */
export const PRICING = Object.freeze({
  heliumInputUsdPerMTok: 1.5,
  heliumOutputUsdPerMTok: 7.5,
  heliumCachedUsdPerMTok: 0.075,
  scribeUsdPerAudioSec: 0.0000611111111111,
  scribeKeytermsUsdPerAudioSec: 0.000075,
  geminiAudioTokensPerSec: 32,
})

/**
 * Rebuild each arm's bill from raw per-call usage and list price, next to what was billed.
 * Reasoning tokens are a subset of completion tokens, so they are split out, never added twice.
 */
export function auditCosts(calls, durationByClip, pricing = PRICING) {
  const arms = {}
  for (const call of calls) {
    const sec = durationByClip.get(call.clipId)
    const a = (arms[call.armId] ||= {
      calls: 0, audioSec: 0, promptTokens: 0, visibleOutputTokens: 0, reasoningTokens: 0,
      inputUsd: 0, visibleOutputUsd: 0, reasoningUsd: 0, perSecondUsd: 0,
      computedUsd: 0, billedUsd: 0, maxCallDiffUsd: 0,
    })
    let input = 0
    let visible = 0
    let reasoning = 0
    let perSecond = 0
    if (call.tokensPrompt == null) {
      const rate = call.armId.includes('keyterms') ? pricing.scribeKeytermsUsdPerAudioSec : pricing.scribeUsdPerAudioSec
      perSecond = sec * rate
    } else {
      const reasoningTokens = call.tokensReasoning || 0
      const visibleTokens = call.tokensCompletion - reasoningTokens
      input = (call.tokensPrompt * pricing.heliumInputUsdPerMTok) / 1e6
      visible = (visibleTokens * pricing.heliumOutputUsdPerMTok) / 1e6
      reasoning = (reasoningTokens * pricing.heliumOutputUsdPerMTok) / 1e6
      a.promptTokens += call.tokensPrompt
      a.visibleOutputTokens += visibleTokens
      a.reasoningTokens += reasoningTokens
    }
    const computed = input + visible + reasoning + perSecond
    a.calls++
    a.audioSec += sec
    a.inputUsd += input
    a.visibleOutputUsd += visible
    a.reasoningUsd += reasoning
    a.perSecondUsd += perSecond
    a.computedUsd += computed
    a.billedUsd += call.billedCostUsd
    a.maxCallDiffUsd = Math.max(a.maxCallDiffUsd, Math.abs(computed - call.billedCostUsd))
  }
  for (const a of Object.values(arms)) {
    for (const key of ['inputUsd', 'visibleOutputUsd', 'reasoningUsd', 'perSecondUsd', 'computedUsd', 'billedUsd'])
      a[key] = Number(a[key].toFixed(9))
    a.maxCallDiffUsd = Number(a.maxCallDiffUsd.toFixed(9))
    a.audioSec = Number(a.audioSec.toFixed(4))
    a.usdPerHour = Number(((a.billedUsd / a.audioSec) * 3600).toFixed(4))
    // Receipts store one prompt total; this split is an estimate at Google's documented audio rate.
    if (a.promptTokens) {
      a.audioTokensEstimate = Math.round(a.audioSec * pricing.geminiAudioTokensPerSec)
      a.textTokensEstimate = a.promptTokens - a.audioTokensEstimate
    }
  }
  return arms
}
