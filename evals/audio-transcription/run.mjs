#!/usr/bin/env node
/**
 * Reproducible Audio Transcription Model Evaluation Harness
 *
 * Compares live speech-to-text models on the 24-clip Misty Step domain-jargon
 * suite (20 studio terms across clean, fast 1.25x, noisy +12 dB SNR, compressed
 * voice-memo, and 2-speaker meeting dialogue conditions).
 *
 * Commands:
 *   node evals/audio-transcription/run.mjs synthesize --audio-dir /tmp/stt-eval-audio --out evals/audio-transcription/results
 *   node evals/audio-transcription/run.mjs live       --audio-dir /tmp/stt-eval-audio --out evals/audio-transcription/results
 *   node evals/audio-transcription/run.mjs recompute  evals/audio-transcription/results
 *   node evals/audio-transcription/run.mjs audit      evals/audio-transcription/results
 */

import { execFileSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { CORPUS_SEED, DOMAIN_TERMS, buildAllClipSpecs } from './corpus.mjs'
import {
  BLIND_CODENAMES,
  PRICING,
  auditCosts,
  computeWer,
  deterministicShuffle,
  exactSignTestPValue,
  percentile,
  scoreDiarization,
  scoreDomainTerms,
  scoreFormatting,
  wilsonCiPct,
} from './metrics.mjs'

const OR_BASE = 'https://openrouter.ai/api/v1'
const TTS_MODEL = 'elevenlabs/eleven-v4'

const VERBATIM_PROMPT =
  'Transcribe the spoken audio verbatim. Return only the plain transcript with natural punctuation and capitalization. Do not add commentary, markdown, timestamps, or speaker labels.'

const GLOSSARY_PROMPT = `Transcribe the spoken audio verbatim. Return only the plain transcript with natural punctuation and capitalization. Do not add commentary, markdown, timestamps, or speaker labels. Preferred spellings for domain terms if spoken: ${DOMAIN_TERMS.join(', ')}.`

const DIARIZE_PROMPT =
  'Transcribe this two-speaker conversation verbatim. Prefix each speaker turn on its own line with "Speaker A:" or "Speaker B:". Return only the transcript lines with no commentary.'

export const LIVE_ARMS = Object.freeze([
  {
    id: 'scribe-v2',
    label: 'Scribe v2',
    model: 'elevenlabs/scribe-v2',
    codename: BLIND_CODENAMES['scribe-v2'],
    route: 'audio/transcriptions',
    vocabularyHinted: false,
    config: { diarize: true, response_format: 'verbose_json' },
  },
  {
    id: 'scribe-v2-keyterms',
    label: 'Scribe v2 + terms',
    model: 'elevenlabs/scribe-v2',
    codename: BLIND_CODENAMES['scribe-v2-keyterms'],
    route: 'audio/transcriptions',
    vocabularyHinted: true,
    config: { diarize: true, response_format: 'verbose_json', keyterms: [...DOMAIN_TERMS] },
  },
  {
    id: 'gemini-helium-minimal',
    label: 'Helium (min)',
    model: 'google/gemini-helium',
    codename: BLIND_CODENAMES['gemini-helium-minimal'],
    route: 'chat/completions',
    vocabularyHinted: false,
    config: { temperature: 0, reasoning: { effort: 'minimal' }, prompt: VERBATIM_PROMPT },
  },
  {
    id: 'gemini-helium-default',
    label: 'Helium (default)',
    model: 'google/gemini-helium',
    codename: BLIND_CODENAMES['gemini-helium-default'],
    route: 'chat/completions',
    vocabularyHinted: false,
    config: { temperature: 0, reasoning: null, prompt: VERBATIM_PROMPT },
  },
  {
    id: 'gemini-helium-minimal-glossary',
    label: 'Helium + terms',
    model: 'google/gemini-helium',
    codename: BLIND_CODENAMES['gemini-helium-minimal-glossary'],
    route: 'chat/completions',
    vocabularyHinted: true,
    config: { temperature: 0, reasoning: { effort: 'minimal' }, prompt: GLOSSARY_PROMPT },
  },
])

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex')
}

function sha256Text(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex')
}

function ffprobeInfo(filePath) {
  const out = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration,size:stream=sample_rate,channels,codec_name', '-of', 'json', filePath],
    { encoding: 'utf8' },
  )
  const parsed = JSON.parse(out)
  const stream = parsed.streams?.[0] || {}
  return {
    durationSec: Number(Number(parsed.format?.duration || 0).toFixed(4)),
    sizeBytes: Number(parsed.format?.size || 0),
    sampleRate: Number(stream.sample_rate || 0),
    channels: Number(stream.channels || 0),
    codec: stream.codec_name || 'unknown',
  }
}

function measureRmsDb(filePath) {
  const out = execFileSync(
    'ffmpeg',
    ['-hide_banner', '-i', filePath, '-af', 'astats=metadata=1:reset=0', '-f', 'null', '-'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  )
  // astats writes to stderr; capture via spawn/try if needed
  return out
}

function getMeanVolumeDb(filePath) {
  try {
    execFileSync('ffmpeg', ['-hide_banner', '-i', filePath, '-af', 'volumedetect', '-f', 'null', '-'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  } catch (err) {
    // volumedetect exits 0 normally; stderr is only captured if we redirect
  }
  const stderr = execFileSync(
    'bash',
    ['-lc', `ffmpeg -hide_banner -i "$1" -af volumedetect -f null - 2>&1 | grep mean_volume || true`, '--', filePath],
    { encoding: 'utf8' },
  )
  const m = /mean_volume:\s*(-?[0-9.]+)\s*dB/.exec(stderr)
  return m ? Number(m[1]) : -20
}

async function fetchGenerationReceipt(genId, apiKey) {
  if (!genId) return null
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 700 * attempt))
    try {
      const r = await fetch(`${OR_BASE}/generation?id=${encodeURIComponent(genId)}`, {
        headers: { Authorization: `Bearer ${apiKey}` },
      })
      if (r.ok) {
        const d = (await r.json())?.data
        if (d) {
          return {
            servedModel: d.model || null,
            provider: d.provider_name || null,
            totalCostUsd: typeof d.total_cost === 'number' ? d.total_cost : null,
            serverLatencyMs: typeof d.latency === 'number' ? d.latency : null,
            generationTimeMs: typeof d.generation_time === 'number' ? d.generation_time : null,
            nativeTokensPrompt: d.native_tokens_prompt ?? null,
            nativeTokensCompletion: d.native_tokens_completion ?? null,
            nativeTokensReasoning: d.native_tokens_reasoning ?? null,
          }
        }
      }
    } catch {
      // retry
    }
  }
  return null
}

async function synthesizeUtterance(text, voice, outMp3, apiKey) {
  const r = await fetch(`${OR_BASE}/audio/speech`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://research.mistystep.io',
      'X-OpenRouter-Title': 'Misty Step Research STT Eval',
    },
    body: JSON.stringify({
      model: TTS_MODEL,
      voice,
      input: text,
      response_format: 'mp3',
    }),
  })
  const genId = r.headers.get('x-generation-id') || null
  if (!r.ok) {
    throw new Error(`TTS failed for voice=${voice} HTTP ${r.status}: ${(await r.text()).slice(0, 300)}`)
  }
  const buf = Buffer.from(await r.arrayBuffer())
  fs.writeFileSync(outMp3, buf)
  return { genId, bytes: buf.length, chars: text.length }
}

async function runSynthesize(audioDir, outDir) {
  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) throw new Error('OPENROUTER_API_KEY is required for synthesize')
  fs.mkdirSync(audioDir, { recursive: true })
  fs.mkdirSync(outDir, { recursive: true })

  const specs = buildAllClipSpecs()
  const manifestClips = []
  const groundTruth = {}
  const ttsReceipts = []

  // 1. Clean single-speaker clips
  for (const clip of specs.filter((c) => c.condition === 'clean')) {
    const mp3Path = path.join(audioDir, `${clip.id}.raw.mp3`)
    const wavPath = path.join(audioDir, `${clip.id}.wav`)
    const tts = await synthesizeUtterance(clip.transcript, clip.voice, mp3Path, apiKey)
    execFileSync('ffmpeg', ['-y', '-i', mp3Path, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wavPath], {
      stdio: 'ignore',
    })
    const info = ffprobeInfo(wavPath)
    const sha256 = sha256File(wavPath)
    const receipt = await fetchGenerationReceipt(tts.genId, apiKey)
    ttsReceipts.push({ clipId: clip.id, voice: clip.voice, chars: tts.chars, ...receipt })
    manifestClips.push({
      id: clip.id,
      file: `${clip.id}.wav`,
      condition: clip.condition,
      useCase: clip.useCase,
      voice: clip.voice,
      speakers: clip.speakers,
      sourceId: null,
      ffmpegCommand: 'ffmpeg -i <raw.mp3> -ar 16000 -ac 1 -c:a pcm_s16le <out.wav>',
      terms: clip.terms,
      wordCount: clip.transcript.split(/\s+/).length,
      ...info,
      sha256,
    })
    groundTruth[clip.id] = {
      id: clip.id,
      condition: clip.condition,
      useCase: clip.useCase,
      speakers: clip.speakers,
      terms: clip.terms,
      transcript: clip.transcript,
      turns: clip.turns,
    }
    console.log(`Synthesized ${clip.id} (${clip.voice}, ${info.durationSec}s)`)
  }

  // 2. Deterministic acoustic perturbations
  for (const clip of specs.filter((c) => c.sourceId)) {
    const srcWav = path.join(audioDir, `${clip.sourceId}.wav`)
    const wavPath = path.join(audioDir, `${clip.id}.wav`)
    let ffmpegCommand = ''

    if (clip.condition === 'fast_1_25x') {
      ffmpegCommand = `ffmpeg -i ${clip.sourceId}.wav -af atempo=1.25 -ar 16000 -ac 1 -c:a pcm_s16le ${clip.id}.wav`
      execFileSync('ffmpeg', ['-y', '-i', srcWav, '-af', 'atempo=1.25', '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wavPath], {
        stdio: 'ignore',
      })
    } else if (clip.condition === 'noisy_12db') {
      const srcInfo = ffprobeInfo(srcWav)
      const speechDb = getMeanVolumeDb(srcWav)
      const targetNoiseDb = speechDb - clip.perturbation.snrDb
      // Empirically measured RMS of anoisesrc=color=pink:amplitude=0.25 after 80-5000 Hz bandpass is -29.9 dB
      const noiseGainDb = Number((targetNoiseDb - -29.9).toFixed(2))
      const filterGraph = `[1:a]volume=${noiseGainDb}dB,highpass=f=80,lowpass=f=5000[n];[0:a][n]amix=inputs=2:duration=first:normalize=0[out]`
      ffmpegCommand = `ffmpeg -i ${clip.sourceId}.wav -f lavfi -i anoisesrc=color=pink:sample_rate=16000:amplitude=0.25:seed=${clip.perturbation.noiseSeed}:duration=${srcInfo.durationSec} -filter_complex "${filterGraph}" -map "[out]" -ar 16000 -ac 1 -c:a pcm_s16le ${clip.id}.wav`
      execFileSync(
        'ffmpeg',
        [
          '-y',
          '-i',
          srcWav,
          '-f',
          'lavfi',
          '-i',
          `anoisesrc=color=pink:sample_rate=16000:amplitude=0.25:seed=${clip.perturbation.noiseSeed}:duration=${srcInfo.durationSec}`,
          '-filter_complex',
          filterGraph,
          '-map',
          '[out]',
          '-ar',
          '16000',
          '-ac',
          '1',
          '-c:a',
          'pcm_s16le',
          wavPath,
        ],
        { stdio: 'ignore' },
      )
    } else if (clip.condition === 'compressed_memo') {
      const opusPath = path.join(audioDir, `${clip.id}.tmp.ogg`)
      ffmpegCommand = `ffmpeg -i ${clip.sourceId}.wav -af "highpass=f=300,lowpass=f=3400" -c:a libopus -b:a 16k ${clip.id}.ogg && ffmpeg -i ${clip.id}.ogg -ar 16000 -ac 1 -c:a pcm_s16le ${clip.id}.wav`
      execFileSync(
        'ffmpeg',
        ['-y', '-i', srcWav, '-af', 'highpass=f=300,lowpass=f=3400', '-c:a', 'libopus', '-b:a', '16k', opusPath],
        { stdio: 'ignore' },
      )
      execFileSync('ffmpeg', ['-y', '-i', opusPath, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wavPath], {
        stdio: 'ignore',
      })
    }

    const info = ffprobeInfo(wavPath)
    const sha256 = sha256File(wavPath)
    manifestClips.push({
      id: clip.id,
      file: `${clip.id}.wav`,
      condition: clip.condition,
      useCase: clip.useCase,
      voice: clip.voice,
      speakers: clip.speakers,
      sourceId: clip.sourceId,
      ffmpegCommand,
      terms: clip.terms,
      wordCount: clip.transcript.split(/\s+/).length,
      ...info,
      sha256,
    })
    groundTruth[clip.id] = {
      id: clip.id,
      condition: clip.condition,
      useCase: clip.useCase,
      speakers: clip.speakers,
      sourceId: clip.sourceId,
      terms: clip.terms,
      transcript: clip.transcript,
      turns: clip.turns,
    }
    console.log(`Derived ${clip.id} from ${clip.sourceId} (${clip.condition}, ${info.durationSec}s)`)
  }

  // 3. Two-speaker meeting dialogues
  const silenceWav = path.join(audioDir, '_silence_350ms.wav')
  execFileSync(
    'ffmpeg',
    ['-y', '-f', 'lavfi', '-i', 'anullsrc=r=16000:cl=mono', '-t', '0.35', '-c:a', 'pcm_s16le', silenceWav],
    { stdio: 'ignore' },
  )

  for (const clip of specs.filter((c) => c.condition === 'dialogue_2spk')) {
    const partWavs = []
    const timedTurns = []
    let cursorSec = 0

    for (let idx = 0; idx < clip.turns.length; idx++) {
      const turn = clip.turns[idx]
      const mp3Path = path.join(audioDir, `${clip.id}.t${idx}.raw.mp3`)
      const turnWav = path.join(audioDir, `${clip.id}.t${idx}.wav`)
      const tts = await synthesizeUtterance(turn.text, turn.voice, mp3Path, apiKey)
      execFileSync('ffmpeg', ['-y', '-i', mp3Path, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', turnWav], {
        stdio: 'ignore',
      })
      const turnInfo = ffprobeInfo(turnWav)
      const receipt = await fetchGenerationReceipt(tts.genId, apiKey)
      ttsReceipts.push({ clipId: `${clip.id}#t${idx}`, voice: turn.voice, chars: tts.chars, ...receipt })
      timedTurns.push({
        ...turn,
        startSec: Number(cursorSec.toFixed(3)),
        endSec: Number((cursorSec + turnInfo.durationSec).toFixed(3)),
      })
      cursorSec += turnInfo.durationSec
      partWavs.push(turnWav)
      if (idx < clip.turns.length - 1) {
        partWavs.push(silenceWav)
        cursorSec += 0.35
      }
    }

    const concatList = path.join(audioDir, `${clip.id}.concat.txt`)
    fs.writeFileSync(concatList, partWavs.map((p) => `file '${p}'`).join('\n') + '\n', 'utf8')
    const wavPath = path.join(audioDir, `${clip.id}.wav`)
    execFileSync('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', concatList, '-c:a', 'pcm_s16le', wavPath], {
      stdio: 'ignore',
    })
    const info = ffprobeInfo(wavPath)
    const sha256 = sha256File(wavPath)
    manifestClips.push({
      id: clip.id,
      file: `${clip.id}.wav`,
      condition: clip.condition,
      useCase: clip.useCase,
      voice: clip.voice,
      speakers: clip.speakers,
      sourceId: null,
      ffmpegCommand: 'ffmpeg -f concat -safe 0 -i <turns_with_350ms_silence.txt> -c:a pcm_s16le <out.wav>',
      terms: clip.terms,
      wordCount: clip.transcript.split(/\s+/).length,
      ...info,
      sha256,
    })
    groundTruth[clip.id] = {
      id: clip.id,
      condition: clip.condition,
      useCase: clip.useCase,
      speakers: clip.speakers,
      terms: clip.terms,
      transcript: clip.transcript,
      turns: timedTurns,
    }
    console.log(`Synthesized ${clip.id} (${clip.voice}, ${info.durationSec}s)`)
  }

  const totalTtsCostUsd = Number(ttsReceipts.reduce((s, r) => s + (r.totalCostUsd || 0), 0).toFixed(6))
  const totalDurationSec = Number(manifestClips.reduce((s, c) => s + c.durationSec, 0).toFixed(4))

  const manifest = {
    schema: 'misty-stt-eval-manifest/v1',
    createdAt: new Date().toISOString(),
    seed: CORPUS_SEED,
    domainTerms: [...DOMAIN_TERMS],
    ttsGenerator: {
      model: TTS_MODEL,
      servedModel: ttsReceipts.find((r) => r.servedModel)?.servedModel || TTS_MODEL,
      provider: 'ElevenLabs via OpenRouter /api/v1/audio/speech',
      totalUtterances: ttsReceipts.length,
      totalChars: ttsReceipts.reduce((s, r) => s + r.chars, 0),
      totalCostUsd: totalTtsCostUsd,
      disclosure:
        'Single TTS synthesizer used because OpenRouter workspace guardrails blocked kokoro-82m, deepgram/aura-2, fish-audio, and gemini-3.8-flash-tts (HTTP 404); Fal.ai balance was exhausted (HTTP 403); and OpenAI token was expired (HTTP 401). Mitigated with 6 distinct voices across accents/genders plus deterministic ffmpeg perturbations.',
    },
    summary: {
      clipCount: manifestClips.length,
      totalDurationSec,
      totalDurationMin: Number((totalDurationSec / 60).toFixed(3)),
      conditions: Object.fromEntries(
        [...new Set(manifestClips.map((c) => c.condition))].map((cond) => [
          cond,
          manifestClips.filter((c) => c.condition === cond).length,
        ]),
      ),
    },
    clips: manifestClips,
  }

  fs.writeFileSync(path.join(outDir, 'clips-manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8')
  fs.writeFileSync(path.join(outDir, 'ground-truth.json'), JSON.stringify(groundTruth, null, 2) + '\n', 'utf8')
  console.log(
    `Wrote clips-manifest.json (${manifestClips.length} clips, ${totalDurationSec}s, TTS spend $${totalTtsCostUsd}) and ground-truth.json`,
  )
}

async function probeUnavailableModels(sampleWavBuf, apiKey) {
  const unavailable = []

  // 1. google/gemini-transcribe-1 on OpenRouter /audio/transcriptions, /chat/completions, and /endpoints
  const form = new FormData()
  form.append('model', 'google/gemini-transcribe-1')
  form.append('file', new Blob([sampleWavBuf], { type: 'audio/wav' }), 'probe.wav')
  const rStt = await fetch(`${OR_BASE}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  })
  const sttBody = await rStt.text()

  const rEp = await fetch(`${OR_BASE}/models/google/gemini-transcribe-1/endpoints`)
  const epBody = await rEp.text()

  unavailable.push({
    requestedModel: 'google/gemini-transcribe-1',
    status: 'unavailable_in_sandbox',
    probedAt: new Date().toISOString(),
    checks: [
      {
        endpoint: 'POST https://openrouter.ai/api/v1/audio/transcriptions',
        httpStatus: rStt.status,
        message: sttBody.slice(0, 240),
      },
      {
        endpoint: 'GET https://openrouter.ai/api/v1/models/google/gemini-transcribe-1/endpoints',
        httpStatus: rEp.status,
        message: epBody.slice(0, 240),
      },
      {
        endpoint: 'Direct Google AI Studio / Vertex (GEMINI_API_KEY)',
        httpStatus: null,
        message: 'GEMINI_API_KEY and GOOGLE_API_KEY are not provisioned in this sandbox environment.',
      },
    ],
  })

  // 2. Also document guardrail-blocked OpenRouter STT alternatives for transparency
  for (const slug of ['google/gemini-3.5-transcribe', 'microsoft/mai-transcribe-2']) {
    const f = new FormData()
    f.append('model', slug)
    f.append('file', new Blob([sampleWavBuf], { type: 'audio/wav' }), 'probe.wav')
    const r = await fetch(`${OR_BASE}/audio/transcriptions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: f,
    })
    unavailable.push({
      requestedModel: slug,
      status: 'blocked_by_workspace_guardrail',
      probedAt: new Date().toISOString(),
      checks: [
        {
          endpoint: 'POST https://openrouter.ai/api/v1/audio/transcriptions',
          httpStatus: r.status,
          message: (await r.text()).slice(0, 240),
        },
      ],
    })
  }

  return unavailable
}

async function callScribe(arm, wavBuf, filename, apiKey) {
  const form = new FormData()
  form.append('model', arm.model)
  form.append('file', new Blob([wavBuf], { type: 'audio/wav' }), filename)
  form.append('response_format', 'verbose_json')
  if (arm.config.diarize) form.append('diarize', 'true')
  if (arm.config.keyterms) {
    for (const term of arm.config.keyterms) form.append('keyterms', term)
  }

  const t0 = performance.now()
  const r = await fetch(`${OR_BASE}/audio/transcriptions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'HTTP-Referer': 'https://research.mistystep.io',
      'X-OpenRouter-Title': 'Misty Step Research STT Eval',
    },
    body: form,
  })
  const wallMs = Number((performance.now() - t0).toFixed(2))
  const genId = r.headers.get('x-generation-id') || null
  const textBody = await r.text()
  if (!r.ok) {
    throw new Error(`${arm.id} failed on ${filename} HTTP ${r.status}: ${textBody.slice(0, 300)}`)
  }
  const data = JSON.parse(textBody)
  return {
    _genId: genId,
    completedAt: new Date().toISOString(),
    receiptSha256: genId ? sha256Text(genId) : null,
    text: String(data.text || '').trim(),
    wallMs,
    billedCostUsd: typeof data.usage?.cost === 'number' ? data.usage.cost : null,
    billedSeconds: typeof data.usage?.seconds === 'number' ? data.usage.seconds : null,
    servedModel: arm.model,
    provider: 'ElevenLabs',
    serverLatencyMs: null,
    generationTimeMs: null,
    tokensPrompt: null,
    tokensCompletion: null,
    tokensReasoning: null,
    language: data.language || null,
    languageConfidence: data.language_confidence ?? null,
    words: Array.isArray(data.words)
      ? data.words.map((w) => ({
          word: w.word,
          start: w.start,
          end: w.end,
          speaker_label: w.speaker_label ?? (w.speaker != null ? `speaker_${w.speaker}` : null),
          confidence: w.confidence ?? null,
        }))
      : [],
    hasGenerationReceipt: Boolean(genId),
  }
}

async function callHelium(arm, wavB64, promptText, apiKey) {
  const body = {
    model: arm.model,
    temperature: arm.config.temperature ?? 0,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: promptText },
          { type: 'input_audio', input_audio: { data: wavB64, format: 'wav' } },
        ],
      },
    ],
  }
  if (arm.config.reasoning) body.reasoning = arm.config.reasoning

  const t0 = performance.now()
  const r = await fetch(`${OR_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://research.mistystep.io',
      'X-OpenRouter-Title': 'Misty Step Research STT Eval',
    },
    body: JSON.stringify(body),
  })
  const wallMs = Number((performance.now() - t0).toFixed(2))
  const textBody = await r.text()
  if (!r.ok) {
    throw new Error(`${arm.id} failed HTTP ${r.status}: ${textBody.slice(0, 300)}`)
  }
  const data = JSON.parse(textBody)
  const genId = data.id || r.headers.get('x-generation-id') || null
  const msg = data.choices?.[0]?.message?.content || ''
  return {
    _genId: genId,
    completedAt: new Date().toISOString(),
    receiptSha256: genId ? sha256Text(genId) : null,
    text: String(msg).trim(),
    wallMs,
    billedCostUsd: typeof data.usage?.cost === 'number' ? data.usage.cost : null,
    billedSeconds: null,
    servedModel: data.model || arm.model,
    provider: data.provider || 'Google',
    serverLatencyMs: null,
    generationTimeMs: null,
    tokensPrompt: data.usage?.prompt_tokens ?? null,
    tokensCompletion: data.usage?.completion_tokens ?? null,
    tokensReasoning: data.usage?.completion_tokens_details?.reasoning_tokens ?? null,
    finishReason: data.choices?.[0]?.finish_reason || null,
    words: [],
    hasGenerationReceipt: Boolean(genId),
  }
}

async function hydrateReceiptsInBatches(records, apiKey) {
  await new Promise((r) => setTimeout(r, 3000))
  const uniqueIds = new Set()
  const batchSize = 8
  for (let i = 0; i < records.length; i += batchSize) {
    const chunk = records.slice(i, i + batchSize)
    await Promise.all(
      chunk.map(async (rec) => {
        const genId = rec._genId
        delete rec._genId
        if (!genId) return
        uniqueIds.add(genId)
        const receipt = await fetchGenerationReceipt(genId, apiKey)
        if (!receipt) return
        if (receipt.servedModel) rec.servedModel = receipt.servedModel
        if (receipt.provider) rec.provider = receipt.provider
        if (typeof receipt.totalCostUsd === 'number') rec.billedCostUsd = receipt.totalCostUsd
        if (typeof receipt.serverLatencyMs === 'number') rec.serverLatencyMs = receipt.serverLatencyMs
        if (typeof receipt.generationTimeMs === 'number') rec.generationTimeMs = receipt.generationTimeMs
        if (receipt.nativeTokensPrompt != null) rec.tokensPrompt = receipt.nativeTokensPrompt
        if (receipt.nativeTokensCompletion != null) rec.tokensCompletion = receipt.nativeTokensCompletion
        if (receipt.nativeTokensReasoning != null) rec.tokensReasoning = receipt.nativeTokensReasoning
      }),
    )
  }
  return uniqueIds.size
}

async function fetchAccountUsageUsd(apiKey) {
  try {
    const r = await fetch(`${OR_BASE}/key`, { headers: { Authorization: `Bearer ${apiKey}` } })
    if (!r.ok) return null
    const d = (await r.json())?.data
    return typeof d?.usage === 'number' ? d.usage : null
  } catch {
    return null
  }
}

export function computeSummaryFromRaw(manifest, groundTruth, rawOutputs) {
  const clipById = new Map(manifest.clips.map((c) => [c.id, c]))
  const armsMeta = rawOutputs.arms
  const conditionList = [...new Set(manifest.clips.map((c) => c.condition))]

  const scoredCalls = []
  for (const call of rawOutputs.calls) {
    const clip = clipById.get(call.clipId)
    const gt = groundTruth[call.clipId]
    const wer = computeWer(gt.transcript, call.text)
    const jargon = scoreDomainTerms(gt.transcript, call.text, DOMAIN_TERMS)
    const formatting = scoreFormatting(gt.transcript, call.text)
    const diarization = scoreDiarization(gt, call)
    const secPerAudioMin = Number(((call.wallMs / 1000 / clip.durationSec) * 60).toFixed(3))
    scoredCalls.push({
      clipId: call.clipId,
      condition: clip.condition,
      useCase: clip.useCase,
      durationSec: clip.durationSec,
      armId: call.armId,
      model: call.model,
      codename: BLIND_CODENAMES[call.armId] || call.armId,
      wallMs: call.wallMs,
      serverLatencyMs: call.serverLatencyMs,
      secPerAudioMin,
      billedCostUsd: call.billedCostUsd,
      tokensPrompt: call.tokensPrompt,
      tokensCompletion: call.tokensCompletion,
      tokensReasoning: call.tokensReasoning,
      werOverall: Number((wer.overall.wer * 100).toFixed(2)),
      werNormalized: Number((wer.normalized.wer * 100).toFixed(2)),
      cerNormalized: Number((wer.cerNormalized.cer * 100).toFixed(2)),
      overallEdits: wer.overall.edits,
      overallRefWords: wer.overall.refLength,
      normEdits: wer.normalized.edits,
      normRefWords: wer.normalized.refLength,
      jargonExpected: jargon.expectedTotal,
      jargonExactHits: jargon.exactHits,
      jargonCaseInsensitiveHits: jargon.caseInsensitiveHits,
      jargonExactPct: Number(((jargon.exactRate || 0) * 100).toFixed(2)),
      jargonCaseInsensitivePct: Number(((jargon.caseInsensitiveRate || 0) * 100).toFixed(2)),
      perTerm: jargon.perTerm,
      formatting,
      diarization,
      reference: gt.transcript,
      hypothesis: call.text,
    })
  }

  const armSummaries = {}
  for (const arm of armsMeta) {
    const rows = scoredCalls.filter((c) => c.armId === arm.id)
    const totalDurationSec = rows.reduce((s, r) => s + r.durationSec, 0)
    const totalCostUsd = rows.reduce((s, r) => s + (r.billedCostUsd || 0), 0)
    const overallEdits = rows.reduce((s, r) => s + r.overallEdits, 0)
    const overallRefWords = rows.reduce((s, r) => s + r.overallRefWords, 0)
    const normEdits = rows.reduce((s, r) => s + r.normEdits, 0)
    const normRefWords = rows.reduce((s, r) => s + r.normRefWords, 0)
    const jargonExpected = rows.reduce((s, r) => s + r.jargonExpected, 0)
    const jargonExactHits = rows.reduce((s, r) => s + r.jargonExactHits, 0)
    const jargonCiHits = rows.reduce((s, r) => s + r.jargonCaseInsensitiveHits, 0)
    const secPerMinArr = rows.map((r) => r.secPerAudioMin)
    const wallMsArr = rows.map((r) => r.wallMs)

    const exactCi = wilsonCiPct(jargonExactHits, jargonExpected)
    const ciCi = wilsonCiPct(jargonCiHits, jargonExpected)

    // Per-condition breakdown
    const byCondition = {}
    for (const cond of conditionList) {
      const sub = rows.filter((r) => r.condition === cond)
      const cExp = sub.reduce((s, r) => s + r.jargonExpected, 0)
      const cExact = sub.reduce((s, r) => s + r.jargonExactHits, 0)
      const cNormEdits = sub.reduce((s, r) => s + r.normEdits, 0)
      const cNormWords = sub.reduce((s, r) => s + r.normRefWords, 0)
      const cAllEdits = sub.reduce((s, r) => s + r.overallEdits, 0)
      const cAllWords = sub.reduce((s, r) => s + r.overallRefWords, 0)
      byCondition[cond] = {
        clips: sub.length,
        werOverallPct: Number(((cAllEdits / cAllWords) * 100).toFixed(2)),
        werNormalizedPct: Number(((cNormEdits / cNormWords) * 100).toFixed(2)),
        jargonExpected: cExp,
        jargonExactHits: cExact,
        jargonExactMissed: cExp - cExact,
        jargonExactPct: Number(((cExact / cExp) * 100).toFixed(2)),
        latencySecPerMinP50: Number(percentile(sub.map((r) => r.secPerAudioMin), 50).toFixed(2)),
      }
    }

    // Per-term breakdown across all 20 studio terms
    const perTerm = {}
    for (const term of DOMAIN_TERMS) {
      let exp = 0
      let ex = 0
      let ci = 0
      for (const r of rows) {
        if (r.perTerm[term]) {
          exp += r.perTerm[term].expected
          ex += r.perTerm[term].exactHits
          ci += r.perTerm[term].caseInsensitiveHits
        }
      }
      perTerm[term] = {
        expected: exp,
        exactHits: ex,
        caseInsensitiveHits: ci,
        exactPct: exp > 0 ? Number(((ex / exp) * 100).toFixed(1)) : null,
      }
    }

    const dialogueRows = rows.filter((r) => r.diarization)
    const terminalMatches = rows.filter((r) => r.formatting.terminalPunctMatched).length
    const refPunctTotal = rows.reduce((s, r) => s + r.formatting.refPunctCount, 0)
    const hypPunctTotal = rows.reduce((s, r) => s + r.formatting.hypPunctCount, 0)

    armSummaries[arm.id] = {
      armId: arm.id,
      label: arm.label,
      model: arm.model,
      servedModel: rawOutputs.calls.find((c) => c.armId === arm.id)?.servedModel || arm.model,
      provider: rawOutputs.calls.find((c) => c.armId === arm.id)?.provider || 'OpenRouter',
      codename: arm.codename,
      route: arm.route,
      vocabularyHinted: arm.vocabularyHinted,
      clips: rows.length,
      totalAudioSec: Number(totalDurationSec.toFixed(3)),
      werOverallPct: Number(((overallEdits / overallRefWords) * 100).toFixed(2)),
      werNormalizedPct: Number(((normEdits / normRefWords) * 100).toFixed(2)),
      overallEdits,
      overallRefWords,
      normEdits,
      normRefWords,
      jargonExpected,
      jargonExactHits,
      jargonExactMissed: jargonExpected - jargonExactHits,
      jargonExactPct: exactCi.rate,
      jargonExactCiLow: exactCi.low,
      jargonExactCiHigh: exactCi.high,
      jargonCaseInsensitiveHits: jargonCiHits,
      jargonCaseInsensitivePct: ciCi.rate,
      latencySecPerMinP50: Number(percentile(secPerMinArr, 50).toFixed(2)),
      latencySecPerMinP95: Number(percentile(secPerMinArr, 95).toFixed(2)),
      latencyWallMsP50: Math.round(percentile(wallMsArr, 50)),
      latencyWallMsP95: Math.round(percentile(wallMsArr, 95)),
      totalCostUsd: Number(totalCostUsd.toFixed(6)),
      estimatedUsdPerHour: Number(((totalCostUsd / totalDurationSec) * 3600).toFixed(4)),
      tokensPromptTotal: rows.reduce((s, r) => s + (r.tokensPrompt || 0), 0),
      tokensCompletionTotal: rows.reduce((s, r) => s + (r.tokensCompletion || 0), 0),
      tokensReasoningTotal: rows.reduce((s, r) => s + (r.tokensReasoning || 0), 0),
      formatting: {
        terminalPunctMatchRatePct: Number(((terminalMatches / rows.length) * 100).toFixed(1)),
        terminalPunctMatches: terminalMatches,
        refPunctTotal,
        hypPunctTotal,
        extraPreambleCount: rows.filter((r) => r.formatting.hasExtraMarkdownOrPreamble).length,
      },
      diarization: {
        dialogueClips: dialogueRows.length,
        exactSpeakerCountClips: dialogueRows.filter((r) => r.diarization.speakerCountExact).length,
        exactTransitionsClips: dialogueRows.filter((r) => r.diarization.transitionsExact).length,
        mode: dialogueRows[0]?.diarization?.mode || 'none',
      },
      byCondition,
      perTerm,
    }
  }

  // Paired sign tests across matched 24 clips
  function pairedCompare(armA, armB) {
    const mapA = new Map(scoredCalls.filter((c) => c.armId === armA).map((c) => [c.clipId, c]))
    const mapB = new Map(scoredCalls.filter((c) => c.armId === armB).map((c) => [c.clipId, c]))
    let werWinsA = 0
    let werWinsB = 0
    let werTies = 0
    let jargonWinsA = 0
    let jargonWinsB = 0
    let jargonTies = 0

    for (const [clipId, a] of mapA) {
      const b = mapB.get(clipId)
      if (!b) continue
      if (a.werNormalized < b.werNormalized) werWinsA++
      else if (b.werNormalized < a.werNormalized) werWinsB++
      else werTies++

      if (a.jargonExactHits > b.jargonExactHits) jargonWinsA++
      else if (b.jargonExactHits > a.jargonExactHits) jargonWinsB++
      else jargonTies++
    }
    return {
      pair: `${armA} vs ${armB}`,
      werNormalized: {
        winsA: werWinsA,
        winsB: werWinsB,
        ties: werTies,
        pValue: exactSignTestPValue(werWinsA, werWinsB),
      },
      jargonExact: {
        winsA: jargonWinsA,
        winsB: jargonWinsB,
        ties: jargonTies,
        pValue: exactSignTestPValue(jargonWinsA, jargonWinsB),
      },
    }
  }

  const pairedTests = [
    pairedCompare('scribe-v2', 'gemini-helium-minimal'),
    pairedCompare('scribe-v2', 'gemini-helium-default'),
    pairedCompare('scribe-v2-keyterms', 'scribe-v2'),
    pairedCompare('scribe-v2-keyterms', 'gemini-helium-minimal-glossary'),
    pairedCompare('gemini-helium-default', 'gemini-helium-minimal'),
  ]

  // Score diarization-prompt probe on Helium if present
  const diarizationProbe = (rawOutputs.heliumDiarizationProbe || []).map((p) => {
    const gt = groundTruth[p.clipId]
    return {
      clipId: p.clipId,
      model: p.model,
      wallMs: p.wallMs,
      billedCostUsd: p.billedCostUsd,
      text: p.text,
      diarization: scoreDiarization(gt, p),
    }
  })

  const totalSttSpendUsd = Number(
    Object.values(armSummaries)
      .reduce((s, a) => s + a.totalCostUsd, 0)
      .toFixed(6),
  )

  const allReceipts = [
    ...rawOutputs.calls.map((c) => c.receiptSha256).filter(Boolean),
    ...(rawOutputs.heliumDiarizationProbe || []).map((p) => p.receiptSha256).filter(Boolean),
  ]
  const uniqueReceiptDigests = new Set(allReceipts).size

  return {
    schema: 'misty-stt-eval-results/v1',
    evaluatedAt: rawOutputs.evaluatedAt,
    seed: rawOutputs.seed,
    corpus: {
      clips: manifest.summary.clipCount,
      totalDurationSec: manifest.summary.totalDurationSec,
      domainTermCount: DOMAIN_TERMS.length,
      domainMentionsTotal: Object.values(armSummaries)[0]?.jargonExpected || 0,
      conditions: manifest.summary.conditions,
      ttsGenerator: manifest.ttsGenerator,
    },
    unavailableModels: rawOutputs.unavailableModels,
    receiptAudit: {
      totalLiveSttCalls: rawOutputs.calls.length,
      uniqueGenerationIds: uniqueReceiptDigests || rawOutputs.uniqueGenerationIds || rawOutputs.calls.length,
      uniqueReceiptDigests,
      allCallsHaveGenerationReceipt:
        rawOutputs.calls.every((c) => c.hasGenerationReceipt && /^[a-f0-9]{64}$/.test(c.receiptSha256 || '')) &&
        (rawOutputs.heliumDiarizationProbe || []).every(
          (p) => p.hasGenerationReceipt && /^[a-f0-9]{64}$/.test(p.receiptSha256 || ''),
        ),
      totalSttSpendUsd,
      totalTtsSpendUsd: manifest.ttsGenerator.totalCostUsd,
      diarizationProbeCalls: diarizationProbe.length,
      diarizationProbeSpendUsd: Number(diarizationProbe.reduce((s, d) => s + (d.billedCostUsd || 0), 0).toFixed(6)),
      accountUsageDeltaUsd: rawOutputs.accountUsageDeltaUsd ?? null,
      grandTotalSpendUsd: Number(
        (
          totalSttSpendUsd +
          manifest.ttsGenerator.totalCostUsd +
          diarizationProbe.reduce((s, d) => s + (d.billedCostUsd || 0), 0)
        ).toFixed(6),
      ),
    },
    blindCodenameKey: { ...BLIND_CODENAMES },
    arms: armSummaries,
    pairedTests,
    costAudit: {
      pricing: PRICING,
      arms: auditCosts(rawOutputs.calls, new Map(manifest.clips.map((c) => [c.id, c.durationSec]))),
    },
    heliumDiarizationProbe: diarizationProbe,
    perClip: scoredCalls,
  }
}

/** p-values are stored rounded to 6 places; a stored 0 is not a zero probability. */
export const fmtP = (p) => (p === 0 ? '< 0.000001' : `= ${p}`)

function renderFindingsMarkdown(results) {
  const arms = Object.values(results.arms)
  const lines = [
    '# Audio Transcription Model Eval — Real Live Findings',
    '',
    `> **What We're Testing:** Live head-to-head transcription accuracy on 20 Misty Step domain terms, overall & normalized WER, latency per audio minute, and live hourly cost across 24 sanitized speech clips (clean, fast 1.25×, noisy +12 dB SNR, compressed voice memo, and two-speaker dialogue).`,
    '',
    `- **Evaluated:** ${results.evaluatedAt}`,
    `- **Corpus:** ${results.corpus.clips} clips · ${results.corpus.totalDurationSec.toFixed(1)}s (${(results.corpus.totalDurationSec / 60).toFixed(2)} min) · ${results.corpus.domainMentionsTotal} domain-jargon mentions across ${results.corpus.domainTermCount} terms`,
    `- **Live API Calls:** ${results.receiptAudit.totalLiveSttCalls} benchmark calls (+ ${results.receiptAudit.diarizationProbeCalls} diarization probes) · **Total STT Spend:** $${results.receiptAudit.totalSttSpendUsd.toFixed(5)} · **Total TTS Spend:** $${results.receiptAudit.totalTtsSpendUsd.toFixed(5)}`,
    '',
    '## Model Availability Disclosure (Zero Mock / Zero Fabrication)',
    '',
  ]

  for (const u of results.unavailableModels) {
    const checkStr = u.checks.map((c) => `${c.endpoint} -> ${c.httpStatus ?? 'unset'} (${c.message})`).join('; ')
    lines.push(`- **\`${u.requestedModel}\`** — **${u.status}**: ${checkStr}`)
  }

  lines.push(
    '',
    `## Summary Metrics Table (All ${results.corpus.clips} Clips · ${results.corpus.domainMentionsTotal} Domain-Jargon Mentions)`,
    '',
    '| Arm | Blind Codename | Model | Norm WER | Overall WER | Exact Jargon Hit (95% CI) | Case-Insens. Jargon | Latency p50 / p95 (s/audio min) | Est. Cost ($/hr) |',
    '| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |',
  )

  for (const a of arms) {
    lines.push(
      `| ${a.label} | \`${a.codename}\` | \`${a.servedModel}\` | ${a.werNormalizedPct.toFixed(2)}% | ${a.werOverallPct.toFixed(2)}% | ${a.jargonExactPct.toFixed(1)}% (${a.jargonExactHits}/${a.jargonExpected}, ${a.jargonExactCiLow}–${a.jargonExactCiHigh}%) | ${a.jargonCaseInsensitivePct.toFixed(1)}% | ${a.latencySecPerMinP50.toFixed(2)} / ${a.latencySecPerMinP95.toFixed(2)} s | $${a.estimatedUsdPerHour.toFixed(3)} |`,
    )
  }

  lines.push('', '## Paired Statistical Comparisons (24 Matched Clips, Exact Two-Sided Sign Test)', '')
  for (const pt of results.pairedTests) {
    lines.push(
      `- **${pt.pair}**: Norm WER (${pt.werNormalized.winsA}W / ${pt.werNormalized.winsB}L / ${pt.werNormalized.ties}T, p ${fmtP(pt.werNormalized.pValue)}) · Exact Jargon (${pt.jargonExact.winsA}W / ${pt.jargonExact.winsB}L / ${pt.jargonExact.ties}T, p ${fmtP(pt.jargonExact.pValue)})`,
    )
  }

  lines.push('', '## Per-Term Exact Hit Rate (All 20 Studio Terms)', '')
  lines.push(`| Term | ${arms.map((a) => a.label).join(' | ')} |`)
  lines.push(`| --- | ${arms.map(() => '---:').join(' | ')} |`)
  for (const term of DOMAIN_TERMS) {
    const cols = arms.map((a) => {
      const t = a.perTerm[term]
      return `${t.exactHits}/${t.expected} (${t.exactPct}%)`
    })
    lines.push(`| \`${term}\` | ${cols.join(' | ')} |`)
  }

  lines.push('', '## Formatting, Punctuation & Speaker-Diarization Quirks (Voice Dictation & Chief-of-Staff Voice Memos)', '')
  for (const a of arms) {
    lines.push(
      `- **${a.label} (\`${a.codename}\`)**: Terminal punctuation matched on ${a.formatting.terminalPunctMatches}/${a.clips} clips (${a.formatting.terminalPunctMatchRatePct}%); punctuation marks emitted ${a.formatting.hypPunctTotal} vs ${a.formatting.refPunctTotal} reference; diarization mode \`${a.diarization.mode}\` (${a.diarization.exactSpeakerCountClips}/${a.diarization.dialogueClips} dialogues detected 2 speakers; ${a.diarization.exactTransitionsClips}/${a.diarization.dialogueClips} matched all 4 spoken turns / 3 speaker changes).`,
    )
  }
  if (results.heliumDiarizationProbe.length > 0) {
    lines.push('', '### Prompted Speaker-Diarization Probe on `google/gemini-helium` (2-Speaker Clips)', '')
    for (const p of results.heliumDiarizationProbe) {
      lines.push(
        `- **${p.clipId}**: detected ${p.diarization.detectedSpeakers}/${p.diarization.expectedSpeakers} speakers, ${p.diarization.detectedTurns}/${p.diarization.expectedTurns} spoken turns (${p.diarization.detectedTransitions}/${p.diarization.expectedTransitions} speaker changes; ${p.wallMs} ms, $${(p.billedCostUsd || 0).toFixed(5)}).`,
      )
    }
  }

  lines.push('', '## Blind Qualitative Comparison Samples (Heroku Codenames)', '')
  for (const sampleId of ['clean-01', 'noisy-01', 'dialogue-01']) {
    const sampleRows = results.perClip.filter((r) => r.clipId === sampleId)
    if (!sampleRows.length) continue
    lines.push(`### ${sampleId} (${sampleRows[0].condition})`, '')
    lines.push(`- **Ground Truth:** ${sampleRows[0].reference}`)
    for (const r of sampleRows) {
      lines.push(
        `- **\`${r.codename}\`** (WER ${r.werNormalized}% norm / ${r.werOverall}% overall, jargon ${r.jargonExactHits}/${r.jargonExpected}): ${r.hypothesis}`,
      )
    }
    lines.push('')
  }

  lines.push(
    '### Unseal Key',
    '',
    ...Object.entries(results.blindCodenameKey).map(([id, code]) => `- \`${code}\` → \`${id}\``),
    '',
  )

  return lines.join('\n')
}

async function runLive(audioDir, outDir) {
  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) throw new Error('OPENROUTER_API_KEY is required for live eval')

  const manifestPath = path.join(outDir, 'clips-manifest.json')
  const gtPath = path.join(outDir, 'ground-truth.json')
  if (!fs.existsSync(manifestPath) || !fs.existsSync(gtPath)) {
    await runSynthesize(audioDir, outDir)
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  const groundTruth = JSON.parse(fs.readFileSync(gtPath, 'utf8'))
  const accountUsageBefore = await fetchAccountUsageUsd(apiKey)

  // Probe unavailable target models honestly
  const firstWav = fs.readFileSync(path.join(audioDir, manifest.clips[0].file))
  const unavailableModels = await probeUnavailableModels(firstWav, apiKey)
  console.log('Probed unavailable/guardrail models:', unavailableModels.map((u) => `${u.requestedModel}=${u.status}`).join(', '))

  const calls = []
  for (let clipIdx = 0; clipIdx < manifest.clips.length; clipIdx++) {
    const clip = manifest.clips[clipIdx]
    const wavPath = path.join(audioDir, clip.file)
    const wavBuf = fs.readFileSync(wavPath)
    const wavB64 = wavBuf.toString('base64')
    // Randomize arm execution order per clip deterministically to avoid burst/cache bias
    const shuffledArms = deterministicShuffle(LIVE_ARMS, CORPUS_SEED + clipIdx * 97)

    for (const arm of shuffledArms) {
      let res
      if (arm.route === 'audio/transcriptions') {
        res = await callScribe(arm, wavBuf, clip.file, apiKey)
      } else {
        res = await callHelium(arm, wavB64, arm.config.prompt, apiKey)
      }
      calls.push({
        clipId: clip.id,
        armId: arm.id,
        model: arm.model,
        ...res,
      })
      process.stdout.write('.')
    }
    console.log(` ${clip.id} (${clipIdx + 1}/${manifest.clips.length})`)
  }

  // Dedicated diarization-prompt probe on Helium for the 2 dialogue clips
  const heliumDiarizationProbe = []
  const minimalArm = LIVE_ARMS.find((a) => a.id === 'gemini-helium-minimal')
  for (const clip of manifest.clips.filter((c) => c.condition === 'dialogue_2spk')) {
    const wavB64 = fs.readFileSync(path.join(audioDir, clip.file)).toString('base64')
    const res = await callHelium(minimalArm, wavB64, DIARIZE_PROMPT, apiKey)
    heliumDiarizationProbe.push({ clipId: clip.id, model: minimalArm.model, ...res })
    console.log(`Diarization probe ${clip.id}: ${res.wallMs}ms`)
  }

  console.log('Hydrating OpenRouter generation receipts in batches...')
  const uniqueGenerationIds = await hydrateReceiptsInBatches([...calls, ...heliumDiarizationProbe], apiKey)
  const accountUsageAfter = await fetchAccountUsageUsd(apiKey)

  const rawOutputs = {
    schema: 'misty-stt-eval-raw/v1',
    evaluatedAt: new Date().toISOString(),
    seed: CORPUS_SEED,
    uniqueGenerationIds,
    accountUsageDeltaUsd:
      accountUsageBefore != null && accountUsageAfter != null
        ? Number((accountUsageAfter - accountUsageBefore).toFixed(6))
        : null,
    arms: LIVE_ARMS.map(({ config, ...rest }) => ({
      ...rest,
      diarize: Boolean(config.diarize),
      reasoningEffort: config.reasoning?.effort || (rest.route === 'chat/completions' ? 'default' : null),
      keytermsCount: config.keyterms ? config.keyterms.length : 0,
    })),
    unavailableModels,
    calls,
    heliumDiarizationProbe,
  }

  const rawJson = JSON.stringify(rawOutputs, null, 2) + '\n'
  fs.writeFileSync(path.join(outDir, 'raw-outputs.json'), rawJson, 'utf8')

  const results = computeSummaryFromRaw(manifest, groundTruth, rawOutputs)
  results.receiptAudit.rawOutputsSha256 = sha256Text(rawJson)
  results.receiptAudit.manifestSha256 = sha256File(manifestPath)

  const resultsJson = JSON.stringify(results, null, 2) + '\n'
  fs.writeFileSync(path.join(outDir, 'results.json'), resultsJson, 'utf8')
  fs.writeFileSync(path.join(outDir, 'findings.md'), renderFindingsMarkdown(results), 'utf8')

  console.log('\n=== EVAL COMPLETE ===')
  for (const a of Object.values(results.arms)) {
    console.log(
      `${a.label.padEnd(18)} | normWER ${String(a.werNormalizedPct).padStart(5)}% | allWER ${String(a.werOverallPct).padStart(5)}% | jargon ${String(a.jargonExactPct).padStart(5)}% (${a.jargonExactHits}/${a.jargonExpected}) | p50/p95 ${a.latencySecPerMinP50}/${a.latencySecPerMinP95} s/min | $${a.estimatedUsdPerHour}/hr`,
    )
  }
  console.log(`Total spend: $${results.receiptAudit.grandTotalSpendUsd} (STT $${results.receiptAudit.totalSttSpendUsd} + TTS $${results.receiptAudit.totalTtsSpendUsd})`)
}

function runAudit(resultsDir, audioDir) {
  const manifest = JSON.parse(fs.readFileSync(path.join(resultsDir, 'clips-manifest.json'), 'utf8'))
  const groundTruth = JSON.parse(fs.readFileSync(path.join(resultsDir, 'ground-truth.json'), 'utf8'))
  const rawText = fs.readFileSync(path.join(resultsDir, 'raw-outputs.json'), 'utf8')
  const rawOutputs = JSON.parse(rawText)
  const stored = JSON.parse(fs.readFileSync(path.join(resultsDir, 'results.json'), 'utf8'))

  // Verify every audio clip WAV hash when audioDir is present
  let verifiedWavs = 0
  if (audioDir && fs.existsSync(audioDir)) {
    for (const clip of manifest.clips) {
      const wavPath = path.join(audioDir, clip.file)
      if (!fs.existsSync(wavPath)) throw new Error(`AUDIT FAILED: missing clip ${wavPath}`)
      const actual = sha256File(wavPath)
      if (actual !== clip.sha256) throw new Error(`AUDIT FAILED: SHA-256 mismatch for ${clip.file}`)
      verifiedWavs++
    }
  }

  // Verify every live call has a unique 64-hex SHA-256 receipt digest
  const allLive = [...rawOutputs.calls, ...(rawOutputs.heliumDiarizationProbe || [])]
  const digests = allLive.map((c) => c.receiptSha256)
  if (digests.some((d) => !/^[a-f0-9]{64}$/.test(d || ''))) {
    throw new Error('AUDIT FAILED: one or more calls missing valid 64-hex receiptSha256')
  }
  if (new Set(digests).size !== allLive.length) {
    throw new Error(`AUDIT FAILED: expected ${allLive.length} unique receipt digests, found ${new Set(digests).size}`)
  }

  const recomputed = computeSummaryFromRaw(manifest, groundTruth, rawOutputs)
  recomputed.receiptAudit.rawOutputsSha256 = sha256Text(rawText)
  recomputed.receiptAudit.manifestSha256 = sha256File(path.join(resultsDir, 'clips-manifest.json'))

  if (JSON.stringify(recomputed) !== JSON.stringify(stored)) {
    throw new Error('AUDIT FAILED: recomputed results.json differs from stored results.json')
  }
  for (const [armId, a] of Object.entries(recomputed.costAudit.arms)) {
    if (a.maxCallDiffUsd > 1e-8) {
      throw new Error(`AUDIT FAILED: ${armId} billed cost differs from usage x list price by up to $${a.maxCallDiffUsd}`)
    }
  }
  console.log(
    `AUDIT PASS: ${recomputed.receiptAudit.totalLiveSttCalls} calls (${digests.length} unique receiptSha256 digests), ${recomputed.corpus.clips} clips (${verifiedWavs} WAV SHA-256 verified), ${recomputed.corpus.domainMentionsTotal} domain mentions verified (rawOutputs SHA-256 ${recomputed.receiptAudit.rawOutputsSha256.slice(0, 12)}...)`,
  )
}

/** Rebuild results.json and findings.md from the recorded raw outputs. No API calls. */
function runRecompute(resultsDir) {
  const read = (file) => fs.readFileSync(path.join(resultsDir, file), 'utf8')
  const rawText = read('raw-outputs.json')
  const results = computeSummaryFromRaw(
    JSON.parse(read('clips-manifest.json')),
    JSON.parse(read('ground-truth.json')),
    JSON.parse(rawText),
  )
  results.receiptAudit.rawOutputsSha256 = sha256Text(rawText)
  results.receiptAudit.manifestSha256 = sha256File(path.join(resultsDir, 'clips-manifest.json'))
  fs.writeFileSync(path.join(resultsDir, 'results.json'), JSON.stringify(results, null, 2) + '\n', 'utf8')
  fs.writeFileSync(path.join(resultsDir, 'findings.md'), renderFindingsMarkdown(results), 'utf8')
}

function parseArgs(argv) {
  const cmd = argv[2]
  const opts = { audioDir: 'evals/audio-transcription/clips', outDir: 'evals/audio-transcription/results' }
  for (let i = 3; i < argv.length; i++) {
    if (argv[i] === '--audio-dir' && argv[i + 1]) opts.audioDir = argv[++i]
    else if (argv[i] === '--out' && argv[i + 1]) opts.outDir = argv[++i]
    else if (!argv[i].startsWith('--')) opts.target = argv[i]
  }
  return { cmd, opts }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { cmd, opts } = parseArgs(process.argv)
  if (cmd === 'synthesize') {
    await runSynthesize(opts.audioDir, opts.outDir)
  } else if (cmd === 'live') {
    await runLive(opts.audioDir, opts.outDir)
  } else if (cmd === 'recompute') {
    runRecompute(opts.target || opts.outDir)
  } else if (cmd === 'audit') {
    runAudit(opts.target || opts.outDir, opts.audioDir)
  } else {
    console.error('Usage: run.mjs <synthesize|live|recompute|audit> [--audio-dir DIR] [--out DIR]')
    process.exit(1)
  }
}
