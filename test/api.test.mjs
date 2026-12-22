import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import Ajv from 'ajv'
import { build } from '../scripts/build.mjs'
import { detailPayloads, record } from '../src/data/api.mjs'
import { startServer } from '../scripts/serve.mjs'
import { experiments } from '../src/data/experiments.mjs'
import { FINDINGS, NOT_PUBLISHED } from '../src/data/findings.mjs'
import schema from '../src/data/experiments-api.schema.json' with { type: 'json' }
import { parity } from '../scripts/parity-check.mjs'

const validate = new Ajv({ allowUnionTypes: true }).compile(schema)

async function withServer(fn) {
  build()
  const srv = await startServer({ port: 0, host: '127.0.0.1' })
  try {
    await fn('http://127.0.0.1:' + srv.address().port)
  } finally {
    srv.close()
  }
}

test('every ledger has findings and no finding is orphaned', () => {
  assert.deepEqual(Object.keys(FINDINGS).sort(), experiments.map((e) => e.slug).sort())
})

test('list and every single record are schema-valid', () =>
  withServer(async (base) => {
    const res = await fetch(base + '/api/experiments')
    assert.equal(res.status, 200)
    assert.match(res.headers.get('content-type'), /application\/json/)
    assert.equal(res.headers.get('access-control-allow-origin'), '*')
    const list = await res.json()
    assert.ok(validate(list), JSON.stringify(validate.errors?.slice(0, 3)))
    assert.equal(list.count, experiments.length)
    for (const slug of [...experiments.map((e) => e.slug), ...NOT_PUBLISHED.map((n) => n.slug)]) {
      const one = await (await fetch(`${base}/api/experiments/${slug}`)).json()
      assert.equal(one.slug, slug)
      assert.ok(validate(one), slug + JSON.stringify(validate.errors?.slice(0, 3)))
    }
    assert.ok(!validate({ ...list.experiments[0], schema_version: 1, details: {}, arms: [] }), 'schema rejects empty arms')
  }))

test('effort eval records name real models and dollar units', () => {
  const r = record(experiments.find((e) => e.slug === 'claude-56-effort-and-pdf-eval'))
  assert.deepEqual([...new Set(r.arms.map((a) => a.model))], ['claude-opus-5-6', 'claude-sonnet-5-6'])
  assert.equal(r.arms.flatMap((a) => a.samples).reduce((sum, s) => sum + s.n, 0), r.sample_size.n)
  assert.equal(r.variables.measured.find((m) => m.key === 'list_price').unit, '$')
})

test('every arm reference in the details resolves to an arms[].id', () => {
  for (const [slug, payload] of Object.entries(detailPayloads())) {
    if (payload.status !== 'published') continue
    const ids = new Set(payload.arms.map((a) => a.id))
    const d = payload.details
    const refs = [
      ...[d.arms, d.jargon_matrix, d.word_error, d.observations].flatMap((rows) => (rows || []).map((r) => r.arm_id)),
      ...Object.keys(d.cost_audit?.arms || {}),
      ...(d.review_pairs || []).flatMap((p) => [p.a, p.b]),
      ...(d.real_forms || []).flatMap((f) => Object.keys(f.arms)),
    ]
    for (const ref of refs) assert.ok(ids.has(ref), `${slug}: ${ref}`)
  }
})

test('unpublished studies carry no numbers', () => {
  for (const n of NOT_PUBLISHED) assert.deepEqual(Object.keys(n).sort(), ['reason', 'slug', 'status', 'title'])
})

test('unknown slugs are JSON 404s and writes are refused', () =>
  withServer(async (base) => {
    for (const path of ['nope', 'ASYNC', 'a/b', 'async-drift-monitor.json', '%2e%2e%2fradar']) {
      const res = await fetch(`${base}/api/experiments/${path}`)
      assert.equal(res.status, 404, path)
      assert.equal((await res.json()).error, 'not_found')
    }
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE'])
      for (const path of ['', '/async-drift-monitor']) {
        const res = await fetch(`${base}/api/experiments${path}`, { method, body: method === 'DELETE' ? undefined : '{}' })
        assert.equal(res.status, 405, method + path)
        assert.match(res.headers.get('allow'), /GET/)
      }
    const head = await fetch(base + '/api/experiments', { method: 'HEAD' })
    assert.equal(head.status, 200)
    assert.equal(await head.text(), '')
    const after = await (await fetch(base + '/api/experiments')).json()
    assert.equal(after.count, experiments.length)
  }))

test('HTML reports and JSON endpoints agree', () => withServer((base) => parity(base)))

test('new ledgers match their published result files', () => {
  const json = (p) => JSON.parse(readFileSync(new URL('../' + p, import.meta.url)))
  const wave = experiments.find((e) => e.slug === 'wave1-go-prompt-sweep')
  const builds = json('evals/wave1-go-prompt-sweep/results.json').builds
  assert.equal(builds.length, 16)
  for (const row of wave.series) {
    const mine = builds.filter((b) => b.prompt_bytes === row.prompt_bytes)
    assert.equal(mine.length, 4)
    for (const [key, field] of [['composite', 'composite'], ['coverage', 'coverage_pct'], ['tests', 'tests']])
      assert.ok(Math.abs(mine.reduce((s, b) => s + b[field], 0) / 4 - row[key]) <= 0.051, row.label + key)
  }
  const sim = experiments.find((e) => e.slug === 'real-icp-buyer-simulacra')
  const buyers = json('evals/real-icp-buyer-simulacra/results.json').buyers
  for (const row of sim.series) {
    const mine = buyers.filter((b) => b.product === row.label)
    assert.equal(mine.length, 5)
    assert.equal(mine.filter((b) => b.preferred === 'pay-per-use').length, row.prefers_credits)
    assert.equal(mine.map((b) => b.credit_price_usd).sort((a, b) => a - b)[2], row.median_credit_price)
  }
})
