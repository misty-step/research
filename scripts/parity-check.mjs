/** Checks a running site: each JSON record matches its ledger and its HTML report. */
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const unescape = (s) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')

export async function parity(base) {
  const get = async (path) => {
    const res = await fetch(base + path, { headers: { 'User-Agent': 'MistyStep-QA/1.0' } })
    assert.equal(res.status, 200, path)
    return res
  }
  const list = await (await get('/api/experiments')).json()
  assert.equal(list.count, list.experiments.length)
  for (const r of list.experiments) {
    const ledger = await (await get(`/experiments/${r.slug}.json`)).json()
    const html = unescape(await (await get(`/experiments/${r.slug}`)).text())
    assert.equal(r.date, ledger.date, r.slug)
    assert.deepEqual(r.sample_size, { n: ledger.sample_size, unit: ledger.sample_unit }, r.slug)
    assert.deepEqual(r.arms.map((a) => a.label), ledger.series.map((s) => s.label), r.slug)
    r.arms.forEach((arm, i) => {
      for (const [k, v] of Object.entries(arm.metrics)) assert.equal(v, ledger.series[i][k], `${r.slug} ${arm.label} ${k}`)
      assert.ok(html.includes(arm.label), `${r.slug} report names ${arm.label}`)
    })
    assert.ok(html.includes(ledger.title), `${r.slug} title`)
  }
  return list.count
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const base = process.argv[2] || 'https://research.mistystep.io'
  console.log(`Parity holds for ${await parity(base)} experiments on ${base}`)
}
