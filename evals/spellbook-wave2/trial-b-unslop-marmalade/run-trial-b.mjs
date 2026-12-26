#!/usr/bin/env node
/**
 * Trial B Runner: Executes 4 arms × 4 tasks = 16 fresh isolated builds in shuffled blind order
 * using local subscription `agy` CLI (`--output-format json` for exact token & latency provenance).
 */
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { extractHtml } from '../../spellbook-compositional/lib/runner.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const MODEL = process.argv[2] || 'gemini-4-neon-low'
const CONCURRENCY = Number(process.argv[3] || 4)

const sha256 = (s) => createHash('sha256').update(s).digest('hex')

const suite = JSON.parse(readFileSync(join(HERE, 'suite.json'), 'utf8'))
const runsDir = join(HERE, 'runs')
const artifactsDir = join(runsDir, 'artifacts')
mkdirSync(artifactsDir, { recursive: true })

// Deterministic shuffle using suite seed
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

const rawTrials = []
for (const arm of suite.arms) {
  const sysPrompt = arm.blocks.map((b) => readFileSync(join(HERE, b), 'utf8').trim()).join('\n\n')
  for (const task of suite.tasks) {
    const brief = readFileSync(join(HERE, task.brief_file), 'utf8').trim()
    const id = `${arm.id}__${task.id}`
    rawTrials.push({
      id,
      arm_id: arm.id,
      task_id: task.id,
      task_label: task.label,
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
    prompt_words: t.prompt_words,
    prompt_sha256: t.prompt_sha256,
  })),
}
const blindById = Object.fromEntries(plan.blind_order.map((b) => [b.id, b.blind_code]))
writeFileSync(join(runsDir, 'trials-plan.json'), JSON.stringify(plan, null, 2) + '\n')

function runOne(trial) {
  const blindCode = blindById[trial.id]
  return new Promise((resolve, reject) => {
    const outPath = join(artifactsDir, `${trial.id}.html`)
    const metaPath = join(artifactsDir, `${trial.id}.meta.json`)
    if (existsSync(outPath) && existsSync(metaPath) && readFileSync(outPath, 'utf8').length > 500) {
      resolve(JSON.parse(readFileSync(metaPath, 'utf8')))
      return
    }
    const sandbox = join('/tmp/wave2-trial-b-sandbox', blindCode)
    rmSync(sandbox, { recursive: true, force: true })
    mkdirSync(sandbox, { recursive: true })

    const prompt = [
      trial.system_prompt,
      '',
      '---',
      '',
      trial.task_brief,
      '',
      'CRITICAL OUTPUT FORMAT: Print ONLY the complete standalone HTML document starting with <!doctype html> and ending with </html>. Do NOT use any tools. Do NOT wrap in markdown code fences. Do NOT include any explanation before or after the HTML.',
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
      } catch {
        // fallback below
      }
      const rawText = parsed?.response || stdout
      const html = extractHtml(rawText)
      if (code !== 0 || !/<html[\s>]/i.test(html) || html.length < 500) {
        reject(new Error(`Trial ${trial.id} (${blindCode}) failed (code=${code}, len=${html.length}): ${stderr.slice(0, 240)} | ${rawText.slice(0, 200)}`))
        return
      }
      writeFileSync(outPath, html, 'utf8')
      const meta = {
        id: trial.id,
        blind_code: blindCode,
        arm_id: trial.arm_id,
        task_id: trial.task_id,
        model: MODEL,
        elapsed_ms,
        duration_seconds: parsed?.duration_seconds ?? Number((elapsed_ms / 1000).toFixed(2)),
        usage: parsed?.usage ?? null,
        bytes: Buffer.byteLength(html, 'utf8'),
        prompt_words: trial.prompt_words,
        prompt_sha256: trial.prompt_sha256,
        artifact_sha256: sha256(html),
      }
      writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n')
      console.log(`DONE ${blindCode} (${trial.id}) bytes=${meta.bytes} out_tok=${meta.usage?.output_tokens ?? '?'} elapsed=${(elapsed_ms / 1000).toFixed(1)}s`)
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
console.log(`Trial B generation finished: ${completed.length}/${shuffled.length} (failed=${failed.length})`)
if (failed.length) process.exit(1)
