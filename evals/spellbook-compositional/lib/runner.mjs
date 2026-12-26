/**
 * Pluggable Trial Runner for Overmind Workflow Skill-Eval & Hillclimbing Harness.
 * Supports:
 *   - openrouter: live API execution via OVERMIND_OPENROUTER_URL / OPENROUTER_API_KEY
 *   - command: local CLI agent execution (e.g., claude -p / codex exec)
 *   - export-briefs: writes isolated blind prompt packs for fresh subagent execution
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { sha256 } from './composer.mjs'

export function extractHtml(raw) {
  const trimmed = String(raw || '').trim()
  const fenced = /```(?:html)?\s*([\s\S]*?)```/i.exec(trimmed)
  const candidate = fenced ? fenced[1].trim() : trimmed
  const start = candidate.search(/<!doctype\s+html|<html[\s>]/i)
  return start >= 0 ? candidate.slice(start).trim() : candidate
}

export async function runOpenRouterTrial(trial, { model, apiUrl, apiKey, maxTokens = 12000 }) {
  const started = Date.now()
  const headers = { 'Content-Type': 'application/json' }
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`
  const res = await fetch(`${apiUrl.replace(/\/+$/, '')}/api/v1/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      temperature: 0.4,
      max_tokens: maxTokens,
      messages: [
        { role: 'system', content: trial.system_prompt },
        { role: 'user', content: trial.task_brief },
      ],
    }),
  })
  const elapsedMs = Date.now() - started
  if (!res.ok) throw new Error(`OpenRouter HTTP ${res.status}: ${await res.text()}`)
  const data = await res.json()
  const raw = data.choices?.[0]?.message?.content || ''
  const html = extractHtml(raw)
  return {
    id: trial.id,
    arm_id: trial.arm_id,
    task_id: trial.task_id,
    runner: 'openrouter',
    requested_model: model,
    served_model: data.model || model,
    elapsed_ms: elapsedMs,
    prompt_tokens: data.usage?.prompt_tokens ?? null,
    completion_tokens: data.usage?.completion_tokens ?? null,
    cost_usd: data.usage?.cost ?? null,
    artifact_sha256: sha256(html),
    html,
  }
}

export function exportBlindBriefs(plan, outDir) {
  mkdirSync(outDir, { recursive: true })
  for (const trial of plan.trials) {
    const content = [
      `<!-- Trial: ${trial.id} | Prompt SHA-256: ${trial.prompt_sha256} -->`,
      trial.system_prompt,
      '',
      '=== TASK ===',
      '',
      trial.task_brief,
    ].join('\n')
    writeFileSync(join(outDir, `${trial.id}.md`), content, 'utf8')
  }
  return plan.trials.length
}

export function runCommandTrial(trial, { cmd, args = [] }) {
  const started = Date.now()
  const prompt = `${trial.system_prompt}\n\n=== TASK ===\n\n${trial.task_brief}`
  const out = execFileSync(cmd, args, { input: prompt, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 })
  const html = extractHtml(out)
  return {
    id: trial.id,
    arm_id: trial.arm_id,
    task_id: trial.task_id,
    runner: `command:${cmd}`,
    elapsed_ms: Date.now() - started,
    artifact_sha256: sha256(html),
    html,
  }
}
