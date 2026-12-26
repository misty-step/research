/** Double-blind brief export & artifact ingestion using opaque BLIND-XX codes. */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { sha256 } from './composer.mjs'

export function exportOpaqueBriefs(plan, outDir = '/tmp/eval-briefs') {
  mkdirSync(outDir, { recursive: true })
  const manifest = []
  for (const trial of plan.trials) {
    const briefPath = join(outDir, `${trial.blind_code}.md`)
    const body = [
      trial.system_prompt,
      '',
      '---',
      '',
      trial.task_brief,
    ].join('\n')
    writeFileSync(briefPath, body, 'utf8')
    manifest.push({
      blind_code: trial.blind_code,
      trial_id: trial.id,
      arm_id: trial.arm_id,
      task_id: trial.task_id,
      brief_path: briefPath,
      brief_sha256: sha256(body),
    })
  }
  return manifest
}

export function ingestOpaqueArtifacts(plan, inDir = '/tmp/eval-out', destDir) {
  mkdirSync(destDir, { recursive: true })
  const provenance = []
  for (const trial of plan.trials) {
    const src = join(inDir, `${trial.blind_code}.html`)
    if (!existsSync(src)) throw new Error(`Missing blind output: ${src} (for ${trial.id})`)
    const html = readFileSync(src, 'utf8')
    const dst = join(destDir, `${trial.id}.html`)
    copyFileSync(src, dst)
    provenance.push({
      blind_code: trial.blind_code,
      trial_id: trial.id,
      arm_id: trial.arm_id,
      task_id: trial.task_id,
      prompt_sha256: trial.prompt_sha256,
      artifact_sha256: sha256(html),
      bytes: Buffer.byteLength(html, 'utf8'),
    })
  }
  return provenance
}
