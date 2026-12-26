import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { experiments } from '../src/data/experiments.mjs'
import { report } from '../evals/agent-pilots/report.mjs'

const read = (k) => JSON.parse(readFileSync(new URL('../evals/agent-pilots/' + k + '.json', import.meta.url)))
const [a, b, r] = ['a', 'b', 'r'].map(read)

test('the locked harness matrix matches the attempted tasks and briefs', () => {
  const { common, goals } = read('tasks')
  const matrix = read('matrix')
  assert.equal(matrix.length, 16)
  for (const { task, harness, prompt } of matrix) {
    assert.equal(prompt, common + ' ' + goals[task])
    assert.equal(a.filter((row) => row.task === task && row.arm === harness).length, 1)
  }
  assert.equal(new Set(matrix.map(({ task, harness }) => task + '/' + harness)).size, 16)
})

test('release, prompts and Goose follow-up have distinct complete blocks', () => {
  const rows = [...a, ...b, ...r]
  assert.equal(new Set(rows.map((t) => t.id)).size, 32)
  for (const [sample, arms, tasks] of [
    [a, 4, 4],
    [b, 3, 2],
    [r, 1, 4],
  ]) {
    assert.equal(sample.length, arms * 4)
    assert.equal(new Set(sample.map((t) => t.task)).size, tasks)
    for (const arm of new Set(sample.map((t) => t.arm))) {
      const group = sample.filter((t) => t.arm === arm)
      assert.equal(new Set(group.map((t) => t.task + t.rep)).size, 4)
      assert.equal(group.length, 4)
    }
  }
  for (const t of rows) {
    assert.equal(t.paid_usd, 0)
    assert.ok(t.seconds <= 180)
    assert.equal(t.sha256, createHash('sha256').update(t.artifact).digest('hex'))
    if (t.steps) {
      assert.ok(t.steps.length <= 6)
      assert.equal(t.returned_tools, t.tools)
      assert.equal(t.denied, 0)
      if (t.started) assert.equal(t.truncated, false)
    }
    assert.equal(t.passed, t.complete && !t.failures.length && !t.grade.cheat && t.grade.passed !== false)
  }
  assert.deepEqual(
    [a, b, r].map((rows) => rows.filter((t) => t.passed).length),
    [12, 11, 4],
  )
  assert.equal(read('audit').filter((t) => t.passed !== t.expected).length, 0)
})

test('the two publication records reconcile to the blinded artifacts', () => {
  for (const [rows, slug] of [
    [a, 'open-harness-pilot'],
    [b, 'scout-prompt-pilot'],
  ]) {
    const ledger = experiments.find((e) => e.slug === slug)
    assert.deepEqual(
      ledger.trials,
      rows.map(({ artifact, ...rest }) => rest),
    )
    for (const arm of ledger.series) {
      const key =
        { 'Prime Agent': 'prime', 'Short cue': 'Cue', 'Scout memo': 'Memo', Bare: 'Bare' }[arm.label] ||
        arm.label.toLowerCase()
      const subset = rows.filter((t) => t.arm === key)
      assert.equal(arm.verified, subset.filter((t) => t.passed).length)
      assert.equal(arm.seconds, +subset.reduce((s, t) => s + t.seconds, 0).toFixed(2))
      assert.equal(
        arm.actions,
        subset.reduce((s, t) => s + t.tools, 0),
      )
    }
  }
  const html = report()
  assert.equal(html, readFileSync(new URL('../evals/agent-pilots/report.html', import.meta.url), 'utf8'))
  assert.doesNotMatch(html, /<script src=|<link rel="stylesheet"/)
  assert.equal(html.match(/data:font\/woff2/g).length, 4)
})

test('one additional URL changes the memo bug rate, never the locked verdict', () => {
  const scores = (arm) =>
    b.filter((t) => t.arm === arm).sort((a, b) => (a.task + a.rep).localeCompare(b.task + b.rep))
  const base = scores('Bare')
  const score = (t) => (t.passed ? t.grade.simplicity + t.grade.elegance : -1)
  for (const [arm, expected] of [
    ['Memo', 2],
    ['Cue', 0],
  ]) {
    const rr = scores(arm)
    const net = rr.reduce((n, t, i) => n + Math.sign(score(t) - score(base[i])), 0)
    const seconds = (rs) => rs.reduce((n, t) => n + t.seconds, 0)
    assert.equal(net, expected)
    assert.equal(net >= 2 && seconds(rr) <= 1.25 * seconds(base), false)
  }
  assert.equal(b.filter((t) => t.extra_failures?.length).length, 1)
  assert.equal(b.find((t) => t.extra_failures?.length).arm, 'Memo')
})
