#!/usr/bin/env node
/**
 * Cross-Family Blind Multimodal Visual Critic for Trial B.
 * Copies desktop (1440px) + mobile (390px) PNGs under opaque W2B-XX codes
 * and scores with Claude Sonnet 5.5 seeing ONLY pixels (zero arm labels, zero HTML).
 */
import { spawn } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const CRITIC_MODEL = process.argv[2] || 'claude-sonnet-5-5-low'
const CONCURRENCY = Number(process.argv[3] || 4)

const suite = JSON.parse(readFileSync(join(HERE, 'suite.json'), 'utf8'))
const plan = JSON.parse(readFileSync(join(HERE, 'runs', 'trials-plan.json'), 'utf8'))
const tasksById = Object.fromEntries(suite.tasks.map((t) => [t.id, t]))
const shotSrc = join(HERE, 'runs', 'screenshots')
const blindDir = '/tmp/wave2-blind-critic-b-shots'
rmSync(blindDir, { recursive: true, force: true })
mkdirSync(blindDir, { recursive: true })

const jobs = plan.blind_order.map(({ blind_code, id, task_id }) => {
  const src1440 = join(shotSrc, `${id}-1440.png`)
  const src390 = join(shotSrc, `${id}-390.png`)
  if (!existsSync(src1440) || !existsSync(src390)) {
    throw new Error(`Missing screenshots for ${id}. Run grade-trial-b.mjs first.`)
  }
  const dst1440 = join(blindDir, `${blind_code}-1440.png`)
  const dst390 = join(blindDir, `${blind_code}-390.png`)
  copyFileSync(src1440, dst1440)
  copyFileSync(src390, dst390)
  return { blind_code, task: tasksById[task_id], dst1440, dst390 }
})

function scoreOne(job) {
  return new Promise((resolve, reject) => {
    const sandbox = join('/tmp/wave2-critic-b-sandbox', job.blind_code)
    rmSync(sandbox, { recursive: true, force: true })
    mkdirSync(sandbox, { recursive: true })

    const prompt = [
      `You are an independent, blind UI/UX visual design critic evaluating candidate ${job.blind_code} for the task "${job.task.label}".`,
      `Inspect BOTH rendered screenshots using read_file:`,
      `- Desktop (1440x900): ${job.dst1440}`,
      `- Mobile (390x844): ${job.dst390}`,
      '',
      'Score strictly from what you SEE in the pixels (do NOT read any code). Return ONLY a single valid JSON object with these exact keys (no markdown fences, no extra prose):',
      '{',
      `  "blind_code": "${job.blind_code}",`,
      '  "newspaper_score": <integer 0 to 5, 0 = zero newspaper/broadsheet feel, 5 = unmistakable cream/serif newspaper broadsheet>,',
      '  "generic_saas_score": <integer 0 to 5, 0 = unmistakable tailored software craft, 5 = interchangeable generic SaaS/Tailwind boilerplate>,',
      '  "modern_software_score": <integer 1 to 10, 10 = Linear/Stripe/Teenage-Engineering-caliber modern software craft>,',
      '  "craft_score": <integer 1 to 10, overall visual hierarchy, alignment geometry, contrast polish, desktop+mobile execution, and originality>,',
      '  "scannability_score": <integer 1 to 10, can a newcomer grasp the primary state/decision within 3 seconds>,',
      '  "visual_family": <one of: "Umber Gable / Newspaper", "Hairline Dark", "Technical Instrument", "Crisp Precision Light", "Tactile Arcade", "Generic SaaS">,',
      '  "one_line_verdict": "<max 140 chars naming the strongest visual impression or flaw observed in the pixels>"',
      '}',
    ].join('\n')

    const started = Date.now()
    const child = spawn(
      'agy',
      [
        '--disable-slash-commands',
        '--dangerously-skip-permissions',
        '--model', CRITIC_MODEL,
        '--print-timeout', '120s',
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
      const m = stdout.match(/\{[\s\S]*\}/)
      if (code !== 0 || !m) {
        reject(new Error(`Critic failed on ${job.blind_code} (code=${code}): ${stderr.slice(0, 200)} | ${stdout.slice(0, 200)}`))
        return
      }
      try {
        let cleaned = m[0].replace(/,"\s*\}/g, "}").replace(/,\s*\}/g, "}"); const parsed = JSON.parse(cleaned)
        parsed.elapsed_ms = elapsed_ms
        console.log(
          `CRITIC-B ${job.blind_code}: news=${parsed.newspaper_score}/5 genSaaS=${parsed.generic_saas_score}/5 ` +
            `craft=${parsed.craft_score}/10 fam=${parsed.visual_family}`,
        )
        resolve(parsed)
      } catch (e) {
        reject(new Error(`Invalid JSON for ${job.blind_code}: ${e.message}`))
      }
    })
  })
}

const ratings = {}
const queue = [...jobs]
async function worker() {
  while (queue.length) {
    const job = queue.shift()
    const r = await scoreOne(job)
    ratings[job.blind_code] = r
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))
writeFileSync(
  join(HERE, 'runs', 'blind-critic.json'),
  JSON.stringify({
    schema: 'misty-step.wave2-blind-visual-critic/v1',
    model: CRITIC_MODEL,
    blind_protocol: 'Cross-family critic (Claude Sonnet 5.5) saw only shuffled opaque W2B-XX 1440px and 390px PNGs; zero arm labels, zero HTML source.',
    scored_at: new Date().toISOString(),
    n_scored: Object.keys(ratings).length,
    ratings,
  }, null, 2) + '\n',
)
console.log(`Saved ${Object.keys(ratings).length} Trial B blind ratings`)
