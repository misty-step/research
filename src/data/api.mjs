/** Read-only JSON API records, derived from the same ledgers the HTML reports render. */
import { experiments, hasFullPage } from './experiments.mjs'
import { FINDINGS, NOT_PUBLISHED } from './findings.mjs'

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
    ]
  }
  const fixed = {
    'audio-transcription-model-eval': [24, 'speech clips'],
    'review-topology-bakeoff': [90, 'reviews'],
    'decision-model-bakeoff': [120, 'requests'],
    'openrouter-value-bench': [12, 'tasks'],
    'maelstrom-system1-bot-eval': [36, 'mirrored games'],
    'async-drift-monitor': [row.count, 'builds'],
    'wave1-go-prompt-sweep': [4, 'Go builds'],
    'real-icp-buyer-simulacra': [5, 'simulated buyers'],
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

/** Deeper structured findings, returned only by the single-experiment endpoint. */
function details(e) {
  const out = {}
  if (e.synthesis) out.findings = e.synthesis
  if (e.cost_audit) {
    const stt = Object.values(e.source.arms)
    out.cost_audit = e.cost_audit
    out.jargon_matrix = stt.map((a) => ({ arm: a.label, terms: a.perTerm }))
    out.word_error = stt.map((a) => ({
      arm: a.label,
      normalized_pct: a.werNormalizedPct,
      strict_pct: a.werOverallPct,
      by_condition: a.byCondition,
      usd_per_hour: a.estimatedUsdPerHour,
    }))
  }
  if (e.effort_sweep)
    Object.assign(out, pick(e.effort_sweep, ['tasks', 'arms', 'review_pairs', 'review_controls', 'real_forms']))
  if (['wave1-go-prompt-sweep', 'real-icp-buyer-simulacra'].includes(e.slug)) out.observations = e.trials
  return out
}

export function listPayload() {
  return {
    schema_version: API_VERSION,
    schema: `${ORIGIN}/experiments-api.schema.json`,
    count: experiments.length,
    experiments: experiments.map(record),
    not_published: NOT_PUBLISHED,
  }
}

export function detailPayloads() {
  return Object.fromEntries([
    ...experiments.map((e) => [e.slug, { schema_version: API_VERSION, ...record(e), details: details(e) }]),
    ...NOT_PUBLISHED.map((n) => [n.slug, { schema_version: API_VERSION, ...n }]),
  ])
}
