import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import Ajv from 'ajv'
import { build } from '../scripts/build.mjs'
import { detailPayloads, listPayload } from '../src/data/api.mjs'
import { COUNCIL, COUNCIL_SLUG, documents, voices } from '../src/data/council.mjs'
import schema from '../src/data/experiments-api.schema.json' with { type: 'json' }
import ledger from '../src/data/ledgers/overmind-intent-ergonomics.json' with { type: 'json' }
import pkg from '../package.json' with { type: 'json' }

const validate = new Ajv({ allowUnionTypes: true }).compile(schema)
const root = new URL('../', import.meta.url)
const file = (p) => readFileSync(new URL(p, root), 'utf8')
const text = (html) =>
  html.replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')

/** The committed source documents. Changing one must be deliberate. */
const HASHES = {
  'astra-6-3-max.md': '80172da00d442da9cf7bd28d437ff63eac40972787c6a18fde910830bb782576',
  'neon-high.md': '2a658d5759bb5196ffeaa606f1a506992768e094e9cd168f88ae3e8150d3dfac',
  'opus-5-6-max.md': 'b514f3f4f14171e32a2b0ad873ea637f74240bd1448054b78e588602a7613e97',
  'shared-sql-board-synthesis.md': 'e67f1263c62ddaaab0206677989c5f77d38c6eb5ab7bbf7bef28ad7e8a9ffbc9',
  'sonnet-5-6-high.md': 'e6c1474c083356a36b43778ff85adc880bc3a1d2b15cb1d6f196fcc8063878c5',
}

test('all five source documents are published byte for byte', () => {
  build()
  assert.equal(documents.length, 5)
  for (const d of documents) {
    const source = file(`sources/ousterhout-council/${d.file}`)
    assert.equal(createHash('sha256').update(source).digest('hex'), HASHES[d.file], d.file)
    assert.equal(file(`dist/artifacts/${COUNCIL_SLUG}/${d.file}`), source)
    assert.equal(JSON.parse(file(`dist/api/experiments/${d.slug}.json`)).markdown, source)
  }
})

test('every word of every document reaches its page', () => {
  build()
  for (const d of documents) {
    const page = text(file(`dist/experiments/${d.slug}.html`)).replace(/[^\p{L}\p{N}]+/gu, ' ')
    const words = d.markdown.replace(/\]\([^)]*\)/g, ']').replace(/^\s*(```\w*|\d+\.)/gm, ' ').split(/[^\p{L}\p{N}]+/u).filter(Boolean)
    const have = new Set(page.split(' '))
    assert.deepEqual([...new Set(words)].filter((w) => !have.has(w)), [], d.slug)
  }
})

test('every answer in the comparison is backed by words in that proposal', () => {
  const flat = (s) => s.replace(/\s+/g, ' ')
  for (const row of [...COUNCIL.consensus, ...COUNCIL.disagreements])
    for (const v of voices) {
      if (row.quotes[v.id]) assert.ok(flat(v.markdown).includes(row.quotes[v.id]), `${row.id}: ${v.id}`)
      else assert.equal(row.positions, undefined, `${row.id}: ${v.id} has a position but no quote`)
    }
  assert.deepEqual(COUNCIL.consensus.filter((c) => !voices.every((v) => c.quotes[v.id])).map((c) => c.id), ['keys'])
})

test('one call returns positions, agreement, differences and full texts', () => {
  const one = detailPayloads()[COUNCIL_SLUG]
  assert.ok(validate(one), JSON.stringify(validate.errors?.slice(0, 3)))
  assert.equal(one.documents.length, 5)
  assert.ok(one.documents.every((d) => d.markdown.length > 1000))
  assert.ok(one.consensus.length && one.disagreements.length)
  for (const d of one.disagreements) assert.deepEqual(Object.keys(d.positions), voices.map((v) => v.slug))
  const list = listPayload()
  assert.deepEqual(list.documents.map((d) => d.slug), [COUNCIL_SLUG, ...documents.map((d) => d.slug)])
  for (const d of list.documents) assert.ok(validate(detailPayloads()[d.slug]), d.slug)
})

test('published trial figures recompute from the recorded sessions', () => {
  const before = file('src/data/ledgers/overmind-intent-ergonomics.json')
  execFileSync('python3', ['-B', 'export.py'], { cwd: new URL('evals/overmind-ergonomics/', root) })
  assert.equal(file('src/data/ledgers/overmind-intent-ergonomics.json'), before)
  execFileSync('python3', ['-B', '-m', 'unittest'], { cwd: new URL('evals/overmind-ergonomics/', root), stdio: 'pipe' })
  const [none, pointer, guide] = ledger.series
  assert.ok(ledger.takeaway.includes(`${guide.handled} of 60`) && ledger.takeaway.includes(`it, ${none.handled}`) && ledger.takeaway.includes(`reached ${pointer.handled}`))
  const e = ledger.ergonomics
  for (const [i, s] of e.setups.entries()) {
    assert.equal(e.tasks.reduce((n, t) => n + t.results[s.id], 0), ledger.series[i].handled)
    assert.equal(e.by_model.reduce((n, m) => n + m.results[s.id], 0), ledger.series[i].handled)
  }
  assert.equal(e.command_help.failing.length, 9)
  assert.deepEqual([e.found_guide.none, e.found_guide.signpost, e.wrong_field], [5, 58, 7])
  assert.deepEqual(e.writing.problems.recipe, { none: 6, skill: 2 })
  assert.equal(e.writing.controls.correct_by_both, 24)
  assert.deepEqual(e.writing.problems.old_name, { none: 1, skill: 0 })
  assert.deepEqual(e.writing.clean_if_any_old_name_counts, { none: 27, skill: 29 })
})

test('counting each session’s own score gives the published totals', () => {
  const { operating, writing } = JSON.parse(file('evals/overmind-ergonomics/results.json'))
  assert.equal(operating.length + writing.length, ledger.sample_size)
  assert.ok(operating.every((t) => typeof t.score.handled === 'boolean') && writing.every((t) => typeof t.score.clean === 'boolean'))
  for (const [i, s] of ledger.ergonomics.setups.entries()) assert.equal(operating.filter((t) => t.guide === s.id && t.score.handled).length, ledger.series[i].handled)
  for (const g of ['none', 'skill']) assert.equal(writing.filter((t) => t.guide === g && t.score.clean).length, ledger.ergonomics.writing.clean[g])
})

test('quoted failures appear in the recorded sessions, and no sign-in leaked', () => {
  const raw = file('evals/overmind-ergonomics/results.json')
  const sessions = JSON.parse(raw)
  const finals = sessions.operating.map((t) => t.final.replace(/\*\*/g, '')).join('\n')
  for (const f of ledger.ergonomics.failures) assert.ok(finals.includes(f.quote), f.quote)
  const drafts = sessions.writing.flatMap((t) => Object.values(t.files)).join('\n')
  for (const x of ['bad', 'good']) assert.ok(drafts.includes(ledger.ergonomics.examples[x].text), x)
  assert.doesNotMatch(raw, /sk-ant-|eyJhbGci|op-local-|\/home\/user/)
})

test('the repository stays on v0 until it is graduated', () => {
  assert.match(pkg.version, /^0\./)
  assert.match(file('CHANGELOG.md'), new RegExp(`## v${pkg.version.replaceAll('.', '\\.')} `))
  build()
  const page = file('dist/releases.html')
  assert.ok(page.includes(`The current version is v${pkg.version}.`))
  for (const [, version] of file('CHANGELOG.md').matchAll(/^## (v\S+)/gm)) assert.ok(page.includes(`id="${version}"`), version)
  assert.ok(file('dist/index.html').includes(`<a href="/releases">v${pkg.version}</a>`))
  assert.ok(file('dist/llms.txt').includes(`Version ${pkg.version}.`))
})
