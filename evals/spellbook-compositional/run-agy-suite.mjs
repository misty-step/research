#!/usr/bin/env node
/**
 * Runs all trials in suite.json using isolated fresh `agy` CLI sessions ($0.00 paid spend).
 * Each trial runs in an empty /tmp/eval-sandbox/<blind_code> directory with --disable-slash-commands.
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { composeSuitePlan, sha256 } from './lib/composer.mjs'
import { extractHtml } from './lib/runner.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const MODEL = process.argv[2] || 'gemini-4-neon-low'
const CONCURRENCY = Number(process.argv[3] || 3)

const plan = composeSuitePlan(HERE)
const runsDir = join(HERE, 'runs')
const artifactsDir = join(runsDir, 'artifacts')
mkdirSync(artifactsDir, { recursive: true })
writeFileSync(join(runsDir, 'trials-plan.json'), JSON.stringify(plan, null, 2) + '\n')

function runOne(trial) {
  return new Promise((resolve, reject) => {
    const outPath = join(artifactsDir, `${trial.id}.html`)
    if (existsSync(outPath) && readFileSync(outPath, 'utf8').length > 500) {
      const html = readFileSync(outPath, 'utf8')
      resolve({
        id: trial.id,
        blind_code: trial.blind_code,
        arm_id: trial.arm_id,
        task_id: trial.task_id,
        model: MODEL,
        cached: true,
        elapsed_ms: 0,
        bytes: Buffer.byteLength(html, 'utf8'),
        artifact_sha256: sha256(html),
      })
      return
    }
    const sandbox = join('/tmp/eval-sandbox', trial.blind_code)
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
      const html = extractHtml(stdout)
      if (code !== 0 || !/<html[\s>]/i.test(html) || html.length < 400) {
        reject(new Error(`Trial ${trial.id} failed (code=${code}, len=${html.length}): ${stderr.slice(0, 300)} | out=${stdout.slice(0, 200)}`))
        return
      }
      writeFileSync(outPath, html, 'utf8')
      console.log(`DONE ${trial.blind_code} (${trial.id}) bytes=${Buffer.byteLength(html)} elapsed=${(elapsed_ms / 1000).toFixed(1)}s`)
      resolve({
        id: trial.id,
        blind_code: trial.blind_code,
        arm_id: trial.arm_id,
        task_id: trial.task_id,
        model: MODEL,
        cached: false,
        elapsed_ms,
        bytes: Buffer.byteLength(html, 'utf8'),
        prompt_sha256: trial.prompt_sha256,
        artifact_sha256: sha256(html),
      })
    })
  })
}

// Run in shuffled blind order with bounded concurrency
const queue = plan.blind_order.map((b) => plan.trials.find((t) => t.id === b.id))
const provenance = []
let failed = []

async function worker() {
  while (queue.length) {
    const trial = queue.shift()
    try {
      provenance.push(await runOne(trial))
    } catch (err) {
      console.error(`FAIL ${trial.id}:`, err.message)
      failed.push({ id: trial.id, error: err.message })
    }
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))
writeFileSync(
  join(runsDir, 'provenance.json'),
  JSON.stringify(
    {
      runner: 'agy-cli-isolated-sandbox',
      model: MODEL,
      paid_spend_usd: 0,
      completed_at: new Date().toISOString(),
      completed: provenance.length,
      failed,
      trials: provenance,
    },
    null,
    2,
  ) + '\n',
)
console.log(`Completed ${provenance.length}/${plan.trials.length} trials (failed=${failed.length})`)
if (failed.length) process.exit(1)
