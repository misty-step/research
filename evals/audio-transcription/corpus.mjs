/**
 * Sanitized Misty Step Domain-Jargon Speech Evaluation Corpus
 *
 * 24 clips across 5 realistic acoustic conditions covering all 20 required
 * Misty Step studio and technical proper nouns:
 *   - 12 clean single-speaker studio clips (6 voices, each term 3x = 60 mentions)
 *   - 4 fast-speech clips (1.25x tempo via ffmpeg atempo, each term 1x = 20 mentions)
 *   - 4 mildly noisy clips (+12 dB SNR pink noise via ffmpeg, each term 1x = 20 mentions)
 *   - 2 compressed mobile voice-memo clips (300-3400 Hz bandpass + 16 kbps Opus round-trip, 10 mentions)
 *   - 2 two-speaker meeting dialogue clips (4 alternating turns each, each term 1x = 20 mentions)
 *
 * Total: 24 clips, 130 domain-jargon mentions (every term tested 6 or 7 times).
 * Zero private voice data, zero secrets, zero ambiguous numeric formatting.
 */

export const CORPUS_SEED = 20261221

export const DOMAIN_TERMS = Object.freeze([
  'Manaburn',
  'Moku',
  'Proviso',
  'Mirrodin',
  'Persephone',
  'Overmind',
  'Spellbook',
  'Cantrip',
  'Frantic',
  'PitchRail',
  'Maelstrom',
  'Scry',
  'Parlor',
  'Supercortex',
  'Phaedrus',
  'Kaylee',
  'Simulacra',
  'Bitter Lesson',
  'LUFS',
  'DuckDB',
])

/**
 * 12 base single-speaker clips (clean condition).
 * Every term in DOMAIN_TERMS appears exactly 3 times across these 12 clips (5 terms per clip).
 */
export const CLEAN_CLIPS = Object.freeze([
  {
    id: 'clean-01',
    condition: 'clean',
    useCase: 'voice_dictation',
    voice: 'George',
    speakers: ['Speaker A'],
    terms: ['Manaburn', 'Moku', 'Proviso', 'Mirrodin', 'Persephone'],
    transcript:
      'Update the Manaburn spacing tokens before shipping the Moku lesson screen, then verify Proviso policy checks across Mirrodin and Persephone.',
  },
  {
    id: 'clean-02',
    condition: 'clean',
    useCase: 'voice_memo',
    voice: 'Sarah',
    speakers: ['Speaker A'],
    terms: ['Overmind', 'Spellbook', 'Cantrip', 'Frantic', 'PitchRail'],
    transcript:
      'Overmind dispatched the Spellbook sync right after Cantrip finished local dictation, while Frantic and PitchRail passed their nightly smoke checks.',
  },
  {
    id: 'clean-03',
    condition: 'clean',
    useCase: 'voice_dictation',
    voice: 'Charlie',
    speakers: ['Speaker A'],
    terms: ['Maelstrom', 'Scry', 'Parlor', 'Supercortex', 'Phaedrus'],
    transcript:
      'Run the Maelstrom match replay and Scry recall grader against Parlor fixtures, then archive the Supercortex summary for Phaedrus.',
  },
  {
    id: 'clean-04',
    condition: 'clean',
    useCase: 'voice_memo',
    voice: 'Alice',
    speakers: ['Speaker A'],
    terms: ['Kaylee', 'Simulacra', 'Bitter Lesson', 'LUFS', 'DuckDB'],
    transcript:
      'Kaylee scheduled a Simulacra walkthrough guided by the Bitter Lesson, checked narration loudness in LUFS, and exported metrics into DuckDB.',
  },
  {
    id: 'clean-05',
    condition: 'clean',
    useCase: 'voice_memo',
    voice: 'Liam',
    speakers: ['Speaker A'],
    terms: ['Manaburn', 'Overmind', 'Maelstrom', 'Kaylee', 'DuckDB'],
    transcript:
      'After refreshing Manaburn from master, Overmind verified the Maelstrom benchmark while Kaylee queried the archived timings in DuckDB.',
  },
  {
    id: 'clean-06',
    condition: 'clean',
    useCase: 'voice_dictation',
    voice: 'Matilda',
    speakers: ['Speaker A'],
    terms: ['Moku', 'Spellbook', 'Scry', 'Simulacra', 'LUFS'],
    transcript:
      'Review the Moku coaching rubric in Spellbook, validate Scry grading recall, and confirm Simulacra audio stays level at standard LUFS.',
  },
  {
    id: 'clean-07',
    condition: 'clean',
    useCase: 'voice_memo',
    voice: 'George',
    speakers: ['Speaker A'],
    terms: ['Proviso', 'Cantrip', 'Parlor', 'Bitter Lesson', 'PitchRail'],
    transcript:
      'Proviso caught a missing guard in Cantrip before Parlor merged, proving again that the Bitter Lesson beats fragile rules on PitchRail.',
  },
  {
    id: 'clean-08',
    condition: 'clean',
    useCase: 'voice_dictation',
    voice: 'Sarah',
    speakers: ['Speaker A'],
    terms: ['Mirrodin', 'Frantic', 'Supercortex', 'Phaedrus', 'Persephone'],
    transcript:
      'Phaedrus asked whether Mirrodin should mirror Frantic alerts into Supercortex before Persephone cuts the weekly release tag.',
  },
  {
    id: 'clean-09',
    condition: 'clean',
    useCase: 'voice_memo',
    voice: 'Charlie',
    speakers: ['Speaker A'],
    terms: ['Manaburn', 'Cantrip', 'Supercortex', 'Simulacra', 'PitchRail'],
    transcript:
      'Cantrip captured the Manaburn design review cleanly, PitchRail rendered without overflow, and Simulacra posted the proof bundle to Supercortex.',
  },
  {
    id: 'clean-10',
    condition: 'clean',
    useCase: 'voice_dictation',
    voice: 'Alice',
    speakers: ['Speaker A'],
    terms: ['Moku', 'Frantic', 'Phaedrus', 'Bitter Lesson', 'DuckDB'],
    transcript:
      'Load the Moku and Frantic session logs into DuckDB so Phaedrus can test whether the Bitter Lesson holds across smaller models.',
  },
  {
    id: 'clean-11',
    condition: 'clean',
    useCase: 'voice_memo',
    voice: 'Liam',
    speakers: ['Speaker A'],
    terms: ['Proviso', 'Overmind', 'Maelstrom', 'Parlor', 'LUFS'],
    transcript:
      'Overmind queued a blind audit for Proviso and Maelstrom while Parlor normalized the briefing voiceover to broadcast LUFS.',
  },
  {
    id: 'clean-12',
    condition: 'clean',
    useCase: 'voice_dictation',
    voice: 'Matilda',
    speakers: ['Speaker A'],
    terms: ['Mirrodin', 'Persephone', 'Spellbook', 'Scry', 'Kaylee'],
    transcript:
      'Kaylee updated the Spellbook reference for Scry, then checked Mirrodin and Persephone health endpoints after deployment.',
  },
])

/**
 * 10 deterministic ffmpeg acoustic perturbations derived from clean-01..clean-10.
 * Paired directly against their clean source clips to isolate acoustic degradation.
 */
export const PERTURBED_SPECS = Object.freeze([
  // 4 fast-speech clips (1.25x tempo, pitch-preserving) covering all 20 terms once
  { id: 'fast-01', sourceId: 'clean-01', condition: 'fast_1_25x', filter: 'atempo=1.25' },
  { id: 'fast-02', sourceId: 'clean-02', condition: 'fast_1_25x', filter: 'atempo=1.25' },
  { id: 'fast-03', sourceId: 'clean-03', condition: 'fast_1_25x', filter: 'atempo=1.25' },
  { id: 'fast-04', sourceId: 'clean-04', condition: 'fast_1_25x', filter: 'atempo=1.25' },

  // 4 mildly noisy clips (+12 dB SNR deterministic pink noise) covering all 20 terms once
  { id: 'noisy-01', sourceId: 'clean-05', condition: 'noisy_12db', snrDb: 12, noiseSeed: 20261221 },
  { id: 'noisy-02', sourceId: 'clean-06', condition: 'noisy_12db', snrDb: 12, noiseSeed: 20261222 },
  { id: 'noisy-03', sourceId: 'clean-07', condition: 'noisy_12db', snrDb: 12, noiseSeed: 20261223 },
  { id: 'noisy-04', sourceId: 'clean-08', condition: 'noisy_12db', snrDb: 12, noiseSeed: 20261224 },

  // 2 compressed mobile voice-memo clips (300-3400 Hz bandpass + 16 kbps Opus round-trip)
  { id: 'memo-01', sourceId: 'clean-09', condition: 'compressed_memo', bitrate: '16k' },
  { id: 'memo-02', sourceId: 'clean-10', condition: 'compressed_memo', bitrate: '16k' },
])

/**
 * 2 two-speaker Chief-of-Staff meeting dialogues (4 alternating turns each).
 * Covers all 20 domain terms once across the two clips (10 terms each).
 */
export const DIALOGUE_CLIPS = Object.freeze([
  {
    id: 'dialogue-01',
    condition: 'dialogue_2spk',
    useCase: 'voice_memo',
    speakers: ['Speaker A', 'Speaker B'],
    voices: { 'Speaker A': 'George', 'Speaker B': 'Sarah' },
    terms: [
      'Manaburn',
      'Moku',
      'Proviso',
      'Mirrodin',
      'Persephone',
      'Overmind',
      'Spellbook',
      'Cantrip',
      'Frantic',
      'PitchRail',
    ],
    turns: [
      {
        speaker: 'Speaker A',
        voice: 'George',
        text: 'Did Overmind finish the Spellbook verification for Manaburn and Moku this morning?',
      },
      {
        speaker: 'Speaker B',
        voice: 'Sarah',
        text: 'Yes, Proviso and Mirrodin both passed, and Persephone is ready for the release tag.',
      },
      {
        speaker: 'Speaker A',
        voice: 'George',
        text: 'What about Cantrip dictation latency and the Frantic queue alerts?',
      },
      {
        speaker: 'Speaker B',
        voice: 'Sarah',
        text: 'Cantrip stayed fast on short clips, and PitchRail cleared every visual check on mobile.',
      },
    ],
  },
  {
    id: 'dialogue-02',
    condition: 'dialogue_2spk',
    useCase: 'voice_memo',
    speakers: ['Speaker A', 'Speaker B'],
    voices: { 'Speaker A': 'Liam', 'Speaker B': 'Alice' },
    terms: [
      'Maelstrom',
      'Scry',
      'Parlor',
      'Supercortex',
      'Phaedrus',
      'Kaylee',
      'Simulacra',
      'Bitter Lesson',
      'LUFS',
      'DuckDB',
    ],
    turns: [
      {
        speaker: 'Speaker A',
        voice: 'Liam',
        text: 'Phaedrus wants the Maelstrom and Scry numbers joined inside DuckDB before noon.',
      },
      {
        speaker: 'Speaker B',
        voice: 'Alice',
        text: 'Kaylee already exported the Parlor logs and updated the Supercortex brief.',
      },
      {
        speaker: 'Speaker A',
        voice: 'Liam',
        text: 'Did Simulacra flag any loudness issues in LUFS during the narrated walkthrough?',
      },
      {
        speaker: 'Speaker B',
        voice: 'Alice',
        text: 'No issues at all, and the Bitter Lesson review stayed clean with zero extra scaffolding.',
      },
    ],
  },
])

export function buildAllClipSpecs() {
  const byId = new Map(CLEAN_CLIPS.map((c) => [c.id, c]))
  const clips = []

  for (const c of CLEAN_CLIPS) {
    clips.push({ ...c, sourceId: null, turns: [{ speaker: 'Speaker A', voice: c.voice, text: c.transcript }] })
  }

  for (const p of PERTURBED_SPECS) {
    const src = byId.get(p.sourceId)
    clips.push({
      id: p.id,
      condition: p.condition,
      useCase: src.useCase,
      voice: src.voice,
      speakers: src.speakers,
      terms: src.terms,
      transcript: src.transcript,
      sourceId: p.sourceId,
      perturbation: p,
      turns: [{ speaker: 'Speaker A', voice: src.voice, text: src.transcript }],
    })
  }

  for (const d of DIALOGUE_CLIPS) {
    clips.push({
      ...d,
      voice: `${d.voices['Speaker A']} + ${d.voices['Speaker B']}`,
      sourceId: null,
      transcript: d.turns.map((t) => t.text).join(' '),
    })
  }

  return clips
}
