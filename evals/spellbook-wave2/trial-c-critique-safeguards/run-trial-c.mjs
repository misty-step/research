#!/usr/bin/env node
/**
 * Trial C Runner: Executes 4 arms × 4 held-out studio tasks = 16 fresh isolated runs
 * using local subscription `agy` CLI (`--output-format json` for exact token accounting).
 */
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const MODEL = process.argv[2] || 'gemini-4-neon-low'
const CONCURRENCY = Number(process.argv[3] || 4)

const sha256 = (s) => createHash('sha256').update(s).digest('hex')
const suite = JSON.parse(readFileSync(join(HERE, 'suite.json'), 'utf8'))
const oneliner = readFileSync(join(HERE, 'arms/oneliner-1337.md'), 'utf8').trim()

const runsDir = join(HERE, process.argv[4] || 'runs')
const artifactsDir = join(runsDir, 'artifacts')
mkdirSync(artifactsDir, { recursive: true })

function seededShuffle(items, seed) {
  const arr = [...items]
  let h = createHash('sha256').update(seed).digest()
  for (let i = arr.length - 1; i > 0; i--) {
    h = createHash('sha256').update(h).update(String(i)).digest()
    const j = h.readUInt32BE(0) % (i + 1)
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

function extractJs(raw) {
  let text = String(raw || '').trim()
  const fenced = /```(?:js|javascript|mjs)?\s*\n([\s\S]*?)```/i.exec(text)
  if (fenced) text = fenced[1].trim()
  return text
}

const rawTrials = []
for (const arm of suite.arms) {
  for (const task of suite.tasks) {
    const parts = [
      'You are an engineer at Misty Step Software Studio. Write clean, concise, idiomatic, zero-dependency ESM JavaScript.',
    ]
    if (arm.use_safeguard) {
      parts.push(readFileSync(join(HERE, task.safeguard_file), 'utf8').trim())
    }
    if (arm.use_oneliner) {
      parts.push(oneliner)
    }
    const sysPrompt = parts.join('\n\n')
    const brief = readFileSync(join(HERE, task.brief_file), 'utf8').trim()
    const id = `${arm.id}__${task.id}`
    rawTrials.push({
      id,
      arm_id: arm.id,
      task_id: task.id,
      safeguard_skill: task.safeguard_skill,
      export_file: task.export_file,
      system_prompt: sysPrompt,
      task_brief: brief,
      prompt_words: sysPrompt.split(/\s+/).filter(Boolean).length,
      prompt_sha256: sha256(sysPrompt + '\n---\n' + brief),
    })
  }
}

const shuffled = seededShuffle(rawTrials, suite.seed)
const plan = {
  suite_id: suite.suite_id,
  seed: suite.seed,
  model: MODEL,
  n_arms: suite.arms.length,
  n_tasks: suite.tasks.length,
  n_trials: shuffled.length,
  blind_order: shuffled.map((t, idx) => ({
    blind_code: `${suite.blind_prefix}-${String(idx + 1).padStart(2, '0')}`,
    id: t.id,
    arm_id: t.arm_id,
    task_id: t.task_id,
    safeguard_skill: t.safeguard_skill,
    prompt_words: t.prompt_words,
    prompt_sha256: t.prompt_sha256,
  })),
}
const blindById = Object.fromEntries(plan.blind_order.map((b) => [b.id, b.blind_code]))
writeFileSync(join(runsDir, 'trials-plan.json'), JSON.stringify(plan, null, 2) + '\n')

function runOne(trial) {
  const blindCode = blindById[trial.id]
  return new Promise((resolve, reject) => {
    const outPath = join(artifactsDir, `${trial.id}.mjs`)
    const metaPath = join(artifactsDir, `${trial.id}.meta.json`)
    if (existsSync(outPath) && existsSync(metaPath) && readFileSync(outPath, 'utf8').length > 200) {
      resolve(JSON.parse(readFileSync(metaPath, 'utf8')))
      return
    }
    const sandbox = join('/tmp/wave2-trial-c-sandbox', blindCode)
    rmSync(sandbox, { recursive: true, force: true })
    mkdirSync(sandbox, { recursive: true })

    const prompt = [
      trial.system_prompt,
      '',
      '---',
      '',
      trial.task_brief,
      '',
      'CRITICAL OUTPUT FORMAT: Print ONLY valid ESM JavaScript code. Do NOT use any tools. Do NOT include prose before or after the code.',
    ].join('\n')

    const started = Date.now()
    const child = spawn(
      'agy',
      [
        '--disable-slash-commands',
        '--model', MODEL,
        '--output-format', 'json',
        '--print-timeout', '180s',
        `--print=${prompt}`,
      ],
      { cwd: sandbox, stdio: ['ignore', 'pipe', 'pipe'] },
    )
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (c) => { stdout += c })
    child.stderr.on('data', (c) => { stderr += c })
    child.on('error', reject)
    child.on('close', (code) => {
      const elapsed_ms = Date.now() - started
      let parsed = null
      try {
        const lines = stdout.trim().split('\n').filter(Boolean)
        parsed = JSON.parse(lines[lines.length - 1])
      } catch {}
      const rawText = parsed?.response || stdout
      const codeStr = extractJs(rawText)
      if (code !== 0 || codeStr.length < 150 || !/\bexport\b/.test(codeStr)) {
        reject(new Error(`Trial ${trial.id} (${blindCode}) failed (code=${code}, len=${codeStr.length}): ${stderr.slice(0, 200)} | ${rawText.slice(0, 200)}`))
        return
      }
      writeFileSync(outPath, codeStr + '\n', 'utf8')
      const linesOfCode = codeStr.split('\n').filter((l) => l.trim().length > 0).length
      const meta = {
        id: trial.id,
        blind_code: blindCode,
        arm_id: trial.arm_id,
        task_id: trial.task_id,
        safeguard_skill: trial.safeguard_skill,
        model: MODEL,
        elapsed_ms,
        duration_seconds: parsed?.duration_seconds ?? Number((elapsed_ms / 1000).toFixed(2)),
        usage: parsed?.usage ?? null,
        bytes: Buffer.byteLength(codeStr, 'utf8'),
        non_empty_lines: linesOfCode,
        prompt_words: trial.prompt_words,
        prompt_sha256: trial.prompt_sha256,
        artifact_sha256: sha256(codeStr),
      }
      writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n')
      console.log(`DONE ${blindCode} (${trial.id}) loc=${linesOfCode} out_tok=${meta.usage?.output_tokens ?? '?'} think_tok=${meta.usage?.thinking_tokens ?? '?'} elapsed=${(elapsed_ms / 1000).toFixed(1)}s`)
      resolve(meta)
    })
  })
}

const queue = [...shuffled]
const completed = []
const failed = []

async function worker() {
  while (queue.length) {
    const trial = queue.shift()
    try {
      completed.push(await runOne(trial))
    } catch (err) {
      console.error(`FAIL ${trial.id}:`, err.message)
      failed.push({ id: trial.id, error: err.message })
    }
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))
writeFileSync(
  join(runsDir, 'provenance.json'),
  JSON.stringify({
    suite_id: suite.suite_id,
    runner: 'agy-cli-isolated-sandbox-json',
    model: MODEL,
    paid_spend_usd: 0,
    completed_at: new Date().toISOString(),
    completed: completed.length,
    failed,
    trials: completed,
  }, null, 2) + '\n',
)
console.log(`Trial C generation finished: ${completed.length}/${shuffled.length} (failed=${failed.length})`)
if (failed.length) process.exit(1)
