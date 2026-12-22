import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { experiments } from '../src/data/experiments.mjs'

const read = (f) => readFileSync(new URL(`../evals/claude-56-effort-and-pdf/results/${f}`, import.meta.url), 'utf8')
const e = experiments.find((x) => x.slug === 'claude-56-effort-and-pdf-eval')
const s = e.effort_sweep
const sum = (rows, f) => rows.reduce((n, r) => n + f(r), 0)

test('published totals recompute from the individual runs, evenly for all six setups', () => {
  assert.equal(s.arms.length, 6)
  for (const a of s.arms) {
    const code = s.code_trials.filter((t) => t.arm === a.arm)
    const pdf = s.pdf_trials.filter((t) => t.arm === a.arm)
    assert.equal(code.length, 12)
    assert.equal(a.code.pass_first, code.filter((t) => t.pass_first).length)
    const reviews = code.map((t) => (t.review.astra + t.review.neon) / 2)
    assert.ok(Math.abs(sum(reviews, (v) => v) / 12 - a.code.review_mean) < 0.006)
    assert.ok(Math.abs(sum(code, (t) => t.list_usd) / 12 - a.code.list_usd_mean) < 0.0006)
    assert.equal(pdf.length, s.arms[0].pdf.runs)
    assert.equal(a.pdf.found, sum(pdf, (t) => t.found))
    assert.equal(a.pdf.complete_reports, pdf.filter((t) => t.found === t.planted).length)
    for (const t of pdf) assert.equal(t.planted - t.missed.length, t.found)
  }
  assert.equal(e.sample_size, s.code_trials.length + s.pdf_trials.length + e.trials.length)
})

test('every response has provenance, and any substitution would be counted', () => {
  const rows = read('provenance.jsonl').trim().split('\n').map(JSON.parse)
  assert.equal(rows.length, s.totals.all_responses)
  assert.equal(new Set(rows.map((r) => r.response_id_sha256)).size, rows.length)
  assert.equal(rows.filter((r) => r.requested_model !== r.served_model).length, s.totals.mismatched)
  const runs = new Set(rows.map((r) => r.run))
  assert.equal(runs.size, e.sample_size + s.format_check.runs)
})

test('policy prompt carries the anti-truncation instruction, and nothing private is published', () => {
  assert.ok(s.prompts[0].text.includes('Never shorten by leaving points out; the reader uses this as the full record.'))
  const all = JSON.stringify(e) + ['results.json', 'provenance.jsonl', 'planted-changes.json', 'findings.md'].map(read).join('')
  for (const leak of ['/bench/', '/home/', 'session_id', 'msg_0', 'renewaldiff', 'sk-ant', 'internal/compare']) assert.ok(!all.includes(leak), leak)
})
