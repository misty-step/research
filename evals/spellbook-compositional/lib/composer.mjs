/** Composes atomic Spellbook rules and Marmalade anchor blocks into reproducible experimental arms. */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export function sha256(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

export function seededShuffle(items, seed = 20261226) {
  const out = [...items]
  let s = seed >>> 0
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 0x100000000
  }
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

export function composeSuitePlan(suiteDir) {
  const suite = JSON.parse(readFileSync(join(suiteDir, 'suite.json'), 'utf8'))
  const compiledArms = suite.arms.map((arm) => {
    const parts = arm.blocks.map((rel) => ({
      file: rel,
      content: readFileSync(join(suiteDir, rel), 'utf8').trim(),
    }))
    const systemPrompt = parts.map((p) => p.content).join('\n\n---\n\n')
    return {
      ...arm,
      prompt_sha256: sha256(systemPrompt),
      word_count: systemPrompt.split(/\s+/).filter(Boolean).length,
      byte_count: Buffer.byteLength(systemPrompt, 'utf8'),
      system_prompt: systemPrompt,
    }
  })

  const compiledTasks = suite.tasks.map((task) => {
    const brief = readFileSync(join(suiteDir, task.file), 'utf8').trim()
    return {
      ...task,
      brief_sha256: sha256(brief),
      brief,
    }
  })

  const trials = []
  for (const arm of compiledArms) {
    for (const task of compiledTasks) {
      const id = `${arm.id}__${task.id}`
      trials.push({
        id,
        arm_id: arm.id,
        task_id: task.id,
        prompt_sha256: sha256(arm.system_prompt + '\n\n' + task.brief),
        system_prompt: arm.system_prompt,
        task_brief: task.brief,
      })
    }
  }

  // Assign deterministic opaque blind codes in shuffled order so visual critics never see arm names
  const shuffled = seededShuffle(trials, suite.seed || 20261226)
  shuffled.forEach((t, idx) => {
    t.blind_code = `BLIND-${String(idx + 1).padStart(2, '0')}`
  })

  return {
    suite_id: suite.id,
    title: suite.title,
    seed: suite.seed || 20261226,
    pre_registered_decision_rule: suite.decision_rule,
    arms: compiledArms,
    tasks: compiledTasks,
    trials,
    blind_order: shuffled.map((t) => ({ blind_code: t.blind_code, id: t.id, task_id: t.task_id })),
  }
}
