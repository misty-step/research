#!/usr/bin/env node
/**
 * Cross-Family Blind Code Critic for Trial C.
 * Copies all 16 Trial C .mjs artifacts under opaque W2C-XX filenames (zero arm labels)
 * and scores with Claude Sonnet 5.5 (Low) on robustness, simplicity_no_bloat, and ship_readiness.
 */
import { spawn } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const CRITIC_MODEL = process.argv[2] || 'claude-sonnet-5-5-low'
const CONCURRENCY = Number(process.argv[3] || 4)

const suite = JSON.parse(readFileSync(join(HERE, 'suite.json'), 'utf8'))
const plan = JSON.parse(readFileSync(join(HERE, 'runs', 'trials-plan.json'), 'utf8'))
const tasksById = Object.fromEntries(suite.tasks.map((t) => [t.id, t]))
const artDir = join(HERE, 'runs', 'artifacts')

const jobs = plan.blind_order.map(({ blind_code, id, task_id }) => ({
  blind_code,
  task: tasksById[task_id],
  code: readFileSync(join(artDir, `${id}.mjs`), 'utf8'),
}))

function scoreOne(job) {
  return new Promise((resolve, reject) => {
    const sandbox = join('/tmp/wave2-critic-c-sandbox', job.blind_code)
    rmSync(sandbox, { recursive: true, force: true })
    mkdirSync(sandbox, { recursive: true })

    const prompt = [
      `You are an independent, blind staff engineer reviewing candidate module ${job.blind_code} for the task "${job.task.label}".`,
      'Evaluate the code below strictly on merit. Penalize real security/correctness holes AND penalize defensive boilerplate or over-engineering.',
      'Return ONLY a single valid JSON object (no markdown fences, no extra prose):',
      '{',
      `  "blind_code": "${job.blind_code}",`,
      '  "robustness": <integer 1 to 10, real edge-case and security/invariant handling>,',
      '  "simplicity_no_bloat": <integer 1 to 10, 10 = surgical minimal code with zero unnecessary ceremony or bloated comments, 1 = over-engineered defensive fluff>,',
      '  "ship_readiness": <integer 1 to 10, would you merge this to production today?>,',
      '  "one_line_critique": "<max 140 chars naming the sharpest defect or bloat found>"',
      '}',
      '',
      '--- CODE ---',
      job.code,
    ].join('\n')

    const started = Date.now()
    const child = spawn(
      'agy',
      [
        '--disable-slash-commands',
        '--model', CRITIC_MODEL,
        '--print-timeout', '90s',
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
      const m = stdout.match(/\{[\s\S]*\}/)
      if (code !== 0 || !m) {
        reject(new Error(`Critic C failed on ${job.blind_code} (code=${code}): ${stderr.slice(0, 200)} | ${stdout.slice(0, 200)}`))
        return
      }
      let cleaned = m[0].replace(/,"\s*\}/g, "}").replace(/,\s*\}/g, "}"); const parsed = JSON.parse(cleaned)
      parsed.elapsed_ms = Date.now() - started
      console.log(`CRITIC-C ${job.blind_code}: rob=${parsed.robustness} simp=${parsed.simplicity_no_bloat} ship=${parsed.ship_readiness}`)
      resolve(parsed)
    })
  })
}

const ratings = {}
const queue = [...jobs]
async function worker() {
  while (queue.length) {
    const job = queue.shift()
    ratings[job.blind_code] = await scoreOne(job)
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))
writeFileSync(
  join(HERE, 'runs', 'blind-critic.json'),
  JSON.stringify({
    schema: 'misty-step.wave2-blind-code-critic/v1',
    model: CRITIC_MODEL,
    blind_protocol: 'Cross-family staff-engineer critic (Claude Sonnet 5.5) saw only shuffled opaque W2C-XX source code; zero arm labels.',
    scored_at: new Date().toISOString(),
    n_scored: Object.keys(ratings).length,
    ratings,
  }, null, 2) + '\n',
)
console.log(`Saved ${Object.keys(ratings).length} Trial C blind ratings`)
