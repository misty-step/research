import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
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
  const all = JSON.stringify(e) + ['results.json', 'provenance.jsonl', 'planted-changes.json', 'findings.md', 'policy-reports.jsonl', 'format-follow-up-reports.jsonl', 'extra-items-judged.jsonl'].map(read).join('')
  for (const leak of ['/bench/', '/home/', 'session_id', 'msg_0', 'renewaldiff', 'sk-ant', 'internal/compare']) assert.ok(!all.includes(leak), leak)
})

test('both price bases recompute from the published tokens', () => {
  for (const t of s.code_trials) {
    const [i, o] = t.model.includes('opus') ? [4, 20] : [2, 10]
    assert.ok(Math.abs((t.input_tokens * i + t.output_tokens * o) / 1e6 - t.list_usd_uncached) < 0.0002)
    assert.ok(t.list_usd < t.list_usd_uncached)
  }
})

test('every published report and diff is the one that was scored', () => {
  const rows = (f) => read(f).trim().split('\n').map(JSON.parse)
  const sha = (v) => createHash('sha256').update(v).digest('hex')
  const reports = new Map(rows('policy-reports.jsonl').map((r) => [r.run, r]))
  assert.equal(reports.size, s.pdf_trials.length)
  for (const t of s.pdf_trials) assert.equal(sha(reports.get(`${t.pair}__${t.arm}__r${t.rep}`).report), t.output_sha256)
  const scored = new Set(s.code_trials.map((t) => t.diff_sha256))
  for (const r of rows('coding-diffs.jsonl')) assert.ok(scored.has(sha(r.diff)))
})

test('real-form recall and the provenance table count everything', () => {
  for (const g of s.real_forms) {
    assert.equal(g.coverage_changes, g.labels.filter((l) => l.label === 'coverage').length)
    for (const a of Object.values(g.arms)) assert.ok(a.found === a.matched_by_quote + a.read_by_hand && a.found <= g.coverage_changes)
  }
  assert.equal(sum(s.served, (r) => r.responses), s.totals.all_responses)
})

test('every unplanted item was judged, and the judge caught the planted false claims', () => {
  const x = s.extra_items
  assert.equal(sum(s.pdf_trials, (t) => t.extras.length), x.extras)
  assert.equal(x.invented, 0)
  assert.equal(x.judge_fakes_caught, x.judge_fakes)
})
