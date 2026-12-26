/** Read-only JSON API records, derived from the same ledgers the HTML reports render. */
import { experiments, hasFullPage } from './experiments.mjs'
import { FINDINGS, NOT_PUBLISHED } from './findings.mjs'
import { COUNCIL, COUNCIL_DATE, COUNCIL_SLUG, documents, voices } from './council.mjs'

export const ORIGIN = 'https://research.mistystep.io'
export const API_VERSION = 1

const slugify = (label) =>
  label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

function armSample(e, row) {
  if (e.effort_sweep) {
    const arm = e.effort_sweep.arms.find((a) => a.arm === row.model)
    return [
      { n: arm.code.runs, unit: 'coding runs' },
      { n: arm.pdf.runs, unit: 'policy comparison runs' },
      { n: arm.iso.runs, unit: 'published-form comparison runs' },
    ]
  }
  if (e.taste_critic)
    return Object.entries(e.taste_critic.benchmarks).map(([id, b]) => ({ n: b.pairs, unit: `design pairs in Benchmark ${id.toUpperCase()}` }))
  const fixed = {
    'open-harness-pilot': [4, 'harness attempts'],
    'scout-prompt-pilot': [4, 'coding attempts'],
    'audio-transcription-model-eval': [24, 'speech clips'],
    'review-topology-bakeoff': [90, 'reviews'],
    'decision-model-bakeoff': [120, 'requests'],
    'openrouter-value-bench': [12, 'tasks'],
    'maelstrom-system1-bot-eval': [36, 'mirrored games'],
    'async-drift-monitor': [row.count, 'builds'],
    'wave1-go-prompt-sweep': [4, 'Go builds'],
    'real-icp-buyer-simulacra': [5, 'simulated buyers'],
    'overmind-intent-ergonomics': [60, 'requests'],
    'moku-katago-puzzles': [row.puzzles, 'puzzles'],
    'moku-katago-puzzles-v2': [row.puzzles, 'puzzles'],
    'moku-katago-puzzles-v5': [row.puzzles, 'puzzles'],
  }[e.slug]
  return fixed ? [{ n: fixed[0], unit: fixed[1] }] : []
}

function arms(e) {
  return e.series.map((row) => ({
    id: slugify(row.label),
    label: row.label,
    // The effort ledger keys rows by setup id; report the model that actually ran.
    model: e.effort_sweep ? e.effort_sweep.arms.find((a) => a.arm === row.model).model : row.model || null,
    samples: armSample(e, row),
    metrics: Object.fromEntries(
      Object.entries(row).filter(([k, v]) => !['label', 'model', 'highlight'].includes(k) && typeof v === 'number'),
    ),
  }))
}

/** Arm ids holding the best exact value of each metric that has a direction. */
function leaders(e, better) {
  return Object.fromEntries(
    Object.entries(better).map(([key, direction]) => {
      const values = e.series.map((r) => r[key])
      const best = direction === 'higher' ? Math.max(...values) : Math.min(...values)
      return [key, e.series.filter((r) => r[key] === best).map((r) => slugify(r.label))]
    }),
  )
}

function provenance(e) {
  const links = e.artifact_links.map((link) => ({
    label: link.split('/').pop(),
    url: link.startsWith('/') ? ORIGIN + link : link,
    access: link.startsWith('/') ? 'public' : 'repository',
  }))
  if (e.source?.artifact_id)
    links.push({
      label: e.source.title,
      url: `https://overmind.mistystep.io/api/artifacts/published/${e.source.artifact_id}`,
      access: 'studio',
      sha256: e.source.sha256,
    })
  return links
}

export function record(e) {
  const f = FINDINGS[e.slug]
  if (!f) throw Error(`No findings entry for ${e.slug}`)
  const winners = f.winner.arms.map((label) => {
    if (!e.series.some((r) => r.label === label)) throw Error(`Unknown winner ${label} in ${e.slug}`)
    return slugify(label)
  })
  return {
    slug: e.slug,
    title: e.title,
    status: 'published',
    date: e.date,
    hypothesis: e.hypothesis,
    verdict: e.verdict,
    takeaway: e.takeaway,
    variables: {
      varied: f.varied,
      held_constant: e.controls,
      measured: Object.entries(e.metrics).map(([key, m]) => ({
        key,
        label: m.label,
        unit: f.units?.[key] ?? m.unit,
        better: f.better[key] || null,
      })),
    },
    sample_size: { n: e.sample_size, unit: e.sample_unit },
    arms: arms(e),
    winner: { arm_ids: winners, statement: f.winner.statement },
    metric_leaders: leaders(e, f.better),
    ...(e.summary ? { summary: e.summary } : {}),
    limitations: f.limitations,
    method: e.method,
    provenance: provenance(e),
    links: {
      report: `${ORIGIN}/experiments/${e.slug}`,
      ...(hasFullPage(e) ? { full_report: `${ORIGIN}/experiments/${e.slug}/full` } : {}),
      ledger: `${ORIGIN}/experiments/${e.slug}.json`,
      api: `${ORIGIN}/api/experiments/${e.slug}`,
    },
  }
}

const pick = (obj, keys) => Object.fromEntries(keys.map((k) => [k, obj[k]]))

/** The audio harness names setups its own way; every detail table is re-keyed to arms[].id. */
const AUDIO_ARMS = {
  'scribe-v2-keyterms': 'Scribe + word list',
  'gemini-helium-minimal-glossary': 'Helium + word list',
  'gemini-helium-default': 'Helium, default reasoning',
  'gemini-helium-minimal': 'Helium, minimal reasoning',
  'scribe-v2': 'Scribe v2',
}

function audioArmId(key) {
  if (!AUDIO_ARMS[key]) throw Error(`Unknown audio arm ${key}`)
  return slugify(AUDIO_ARMS[key])
}

/** Deeper structured findings, returned only by the single-experiment endpoint. */
function details(e) {
  const out = {}
  if (e.synthesis) out.findings = e.synthesis
  if (e.cost_audit) {
    const stt = Object.entries(e.source.arms)
    out.cost_audit = {
      ...e.cost_audit,
      arms: Object.fromEntries(Object.entries(e.cost_audit.arms).map(([k, v]) => [audioArmId(k), v])),
    }
    out.jargon_matrix = stt.map(([k, a]) => ({ arm_id: audioArmId(k), terms: a.perTerm }))
    out.word_error = stt.map(([k, a]) => ({
      arm_id: audioArmId(k),
      normalized_pct: a.werNormalizedPct,
      strict_pct: a.werOverallPct,
      by_condition: a.byCondition,
      usd_per_hour: a.estimatedUsdPerHour,
    }))
  }
  if (e.effort_sweep) {
    Object.assign(out, pick(e.effort_sweep, ['tasks', 'review_pairs', 'review_controls', 'real_forms']))
    out.arms = e.effort_sweep.arms.map(({ arm, ...rest }) => ({ arm_id: arm, ...rest }))
  }
  if (e.ergonomics) Object.assign(out, e.ergonomics)
  if (e.taste_critic) Object.assign(out, e.taste_critic)
  if (e.puzzle_bank) Object.assign(out, e.puzzle_bank)
  if (e.slug === 'wave1-go-prompt-sweep')
    out.observations = e.trials.map((t) => ({
      arm_id: slugify(e.series.find((r) => r.prompt_bytes === t.prompt_bytes).label),
      ...t,
    }))
  if (e.slug === 'real-icp-buyer-simulacra')
    out.observations = e.trials.map((t) => ({ arm_id: slugify(t.product), ...t }))
  return out
}

/** Keys a comparison row by document slug. A proposal that does not address it gets null. */
const bySlug = (row) => Object.fromEntries(voices.map((v) => [v.slug, row[v.id] ?? null]))

const documentLinks = (slug, file) => ({
  page: `${ORIGIN}/experiments/${slug}`,
  api: `${ORIGIN}/api/experiments/${slug}`,
  ...(file ? { markdown: `${ORIGIN}/artifacts/${COUNCIL_SLUG}/${file}` } : {}),
})

/** One source document. The list omits its text; the single record carries all of it. */
function documentRecord(d) {
  return {
    slug: d.slug,
    kind: d.model ? 'proposal' : 'note',
    status: 'published',
    title: d.title,
    date: COUNCIL_DATE,
    author: d.voice,
    model: d.model,
    effort: d.effort,
    position: d.position,
    choices: Object.fromEntries(d.choices),
    words: d.words,
    sha256: d.sha256,
    links: documentLinks(d.slug, d.file),
  }
}

/** The comparison: where the proposals agree and differ, in one record. */
function councilRecord() {
  return {
    slug: COUNCIL_SLUG,
    kind: 'comparison',
    status: 'published',
    title: COUNCIL.title,
    date: COUNCIL_DATE,
    question: COUNCIL.question,
    answer: COUNCIL.answer,
    background: COUNCIL.background,
    positions: documents.map((d) => ({ slug: d.slug, author: d.voice, position: d.position })),
    consensus: COUNCIL.consensus.map((c) => ({
      id: c.id,
      idea: c.idea,
      detail: c.detail,
      stated_by: voices.filter((v) => c.quotes[v.id]).map((v) => v.slug),
      unanimous: voices.every((v) => c.quotes[v.id]),
      quotes: bySlug(c.quotes),
    })),
    disagreements: COUNCIL.disagreements.map((d) => ({
      id: d.id,
      question: d.question,
      positions: bySlug(d.positions),
      quotes: bySlug(d.quotes),
    })),
    limitations: COUNCIL.limitations,
    links: documentLinks(COUNCIL_SLUG),
  }
}

export const documentRecords = () => [councilRecord(), ...documents.map(documentRecord)]

export function listPayload() {
  return {
    schema_version: API_VERSION,
    schema: `${ORIGIN}/experiments-api.schema.json`,
    count: experiments.length,
    experiments: experiments.map(record),
    documents: documentRecords(),
    not_published: NOT_PUBLISHED,
  }
}

export function detailPayloads() {
  return Object.fromEntries([
    ...experiments.map((e) => [e.slug, { schema_version: API_VERSION, ...record(e), details: details(e) }]),
    [
      COUNCIL_SLUG,
      { schema_version: API_VERSION, ...councilRecord(), documents: documents.map((d) => ({ ...documentRecord(d), markdown: d.markdown })) },
    ],
    ...documents.map((d) => [d.slug, { schema_version: API_VERSION, ...documentRecord(d), markdown: d.markdown }]),
    ...NOT_PUBLISHED.map((n) => [n.slug, { schema_version: API_VERSION, ...n }]),
  ])
}
