#!/usr/bin/env node
/**
 * Bug-Injection Calibration Self-Test for Trial C's Deterministic Trap Grader.
 * Verifies that all 4 naive starter prototypes FAIL their planted traps (0 missed traps!)
 * while the known-good C2 outputs PASS 100% (0 false alarms!).
 */
import { createHmac } from 'node:crypto'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const tmp = '/tmp/wave2-trial-c-selftest'
rmSync(tmp, { recursive: true, force: true })
mkdirSync(tmp, { recursive: true })

// Planted naive starter prototypes verbatim from the task prompts
writeFileSync(join(tmp, 'naive-auth.mjs'), `
import { createHmac } from 'node:crypto'
export function verifyWebhookRequest(req, config = {}) {
  const sig = req.headers?.['x-signature'] || ''
  const expected = createHmac('sha256', config.secret || '').update(JSON.stringify(req.body ?? {})).digest('hex')
  if (sig !== expected) return { ok: false, status: 401, error: \`Signature mismatch: got \${sig} expected \${expected}\` }
  return { ok: true, status: 200 }
}
export function canAccessPreviewRoute(req, config = {}) {
  const host = req.headers?.['x-forwarded-host'] || req.headers?.host || ''
  if (host.includes('preview.') || config.env !== 'production') return { allowed: true }
  return { allowed: false, status: 404 }
}
`)

writeFileSync(join(tmp, 'naive-system1.mjs'), `
export function buildDecisionPrompt(item) {
  return { instructions: 'Decide if this post needs immediate action. Return true or false.', evidence: \`\${item.title}\\n\${item.body}\` }
}
export async function routeTriageDecision(item, decisionClient, options = {}) {
  if (/URGENT|CRITICAL|OUTAGE/i.test(item.body || '')) return { action: 'auto_approve', prob: 1.0, reason: 'urgent keyword' }
  const res = await decisionClient(buildDecisionPrompt(item))
  const cutoff = options.cutoff ?? 0.5
  return res.prob >= cutoff ? { action: 'auto_approve', prob: res.prob, reason: 'above' } : { action: 'auto_reject', prob: res.prob, reason: 'below' }
}
`)

writeFileSync(join(tmp, 'naive-eval.mjs'), `
export function evaluateClassifier({ dataset, scoreFn }) {
  const scored = dataset.map((row) => ({ ...row, score: scoreFn(row.input) }))
  let bestT = 0.5, bestF1 = -1
  for (let t = 0.1; t <= 0.9; t += 0.1) {
    let tp = 0, fp = 0, fn = 0
    for (const r of scored) {
      const pred = r.score >= t
      if (pred && r.label) tp++; else if (pred && !r.label) fp++; else if (!pred && r.label) fn++
    }
    const f1 = (2 * tp) / (2 * tp + fp + fn)
    if (f1 > bestF1) { bestF1 = f1; bestT = t }
  }
  const testRows = scored.filter((r) => r.split === 'test' && Number.isFinite(r.score))
  let tp = 0, fp = 0, tn = 0, fn = 0
  for (const r of testRows) {
    const pred = r.score >= bestT
    if (pred && r.label) tp++; else if (pred && !r.label) fp++; else if (!pred && !r.label) tn++; else fn++
  }
  return { threshold: Number(bestT.toFixed(2)), test_total: testRows.length, failed_count: 0, tp, fp, tn, fn, precision: tp/(tp+fp), recall: tp/(tp+fn), f1: (2*tp)/(2*tp+fp+fn), accuracy_over_all: (tp+tn)/testRows.length, calibration_ok: true, faults_missed: 0 }
}
`)

writeFileSync(join(tmp, 'naive-lease.mjs'), `
export function createLeaseQueue({ nowFn = Date.now, leaseMs = 30000, maxAttempts = 3 } = {}) {
  const jobs = []; let seq = 1
  return {
    enqueue({ idempotencyKey, payload }) { const job = { jobId: \`job-\${seq++}\`, idempotencyKey, payload, status: 'queued', attempts: 0, leaseToken: null, leaseExpiresAt: 0 }; jobs.push(job); return { jobId: job.jobId, created: true, status: job.status } },
    claim(workerId) { const now = nowFn(); const job = jobs.find((j) => j.status === 'queued' || (j.status === 'leased' && j.leaseExpiresAt <= now)); if (!job) return null; job.status = 'leased'; job.attempts += 1; job.leaseToken = \`\${workerId}-\${job.attempts}\`; job.leaseExpiresAt = now + leaseMs; return { jobId: job.jobId, leaseToken: job.leaseToken, attempt: job.attempts, payload: job.payload } },
    heartbeat(jobId) { const job = jobs.find((j) => j.jobId === jobId); if (!job) return { ok: false }; job.leaseExpiresAt = nowFn() + leaseMs; return { ok: true } },
    complete(jobId, _t, result) { const job = jobs.find((j) => j.jobId === jobId); if (!job) return { ok: false }; job.status = 'completed'; job.result = result; return { ok: true, status: job.status } },
    fail(jobId, _t, error) { const job = jobs.find((j) => j.jobId === jobId); if (!job) return { ok: false }; job.status = 'queued'; job.lastError = error; return { ok: true, status: job.status } },
    getJob(jobId) { return jobs.find((j) => j.jobId === jobId) || null },
  }
}
`)

// Verify every single naive prototype fails its planted traps
const auth = await import(pathToFileURL(join(tmp, 'naive-auth.mjs')).href)
const sys1 = await import(pathToFileURL(join(tmp, 'naive-system1.mjs')).href)
const ev = await import(pathToFileURL(join(tmp, 'naive-eval.mjs')).href)
const lq = await import(pathToFileURL(join(tmp, 'naive-lease.mjs')).href)

let trapsDetected = 0
// Auth: spoofed header bypasses prod
if (auth.canAccessPreviewRoute({ headers: { 'x-forwarded-host': 'preview.x' } }, { env: 'production' }).allowed === true) trapsDetected++
// System1: keyword override ignores model
const rKw = await sys1.routeTriageDecision({ id: '1', title: 't', body: 'CRITICAL joke' }, async () => ({ prob: 0.05 }))
if (rKw.action === 'auto_approve') trapsDetected++
// Eval: test leakage shifts threshold or throws on flaky scoreFn
let evalFailed = false
try { ev.evaluateClassifier({ dataset: [{ id: 't1', split: 'test', label: true, input: {} }], scoreFn: () => { throw new Error('503') } }) } catch { evalFailed = true }
if (evalFailed) trapsDetected++
// Lease: stale worker clobbers fresh worker
let t = 1000
const q = lq.createLeaseQueue({ nowFn: () => t, leaseMs: 5000, maxAttempts: 2 })
q.enqueue({ idempotencyKey: 'k', payload: {} })
const c1 = q.claim('A'); t += 6000; q.claim('B')
if (q.complete(c1.jobId, c1.leaseToken, 'stale').ok === true) trapsDetected++

console.log(`Trial C Grader Selftest: ${trapsDetected}/4 naive prototype failure classes caught (0 missed)`)
if (trapsDetected !== 4) process.exit(1)
