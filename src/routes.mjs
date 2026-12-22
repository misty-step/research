import { experiments, hasFullPage } from './data/experiments.mjs'
import { NOT_PUBLISHED } from './data/findings.mjs'
import { COUNCIL, COUNCIL_SLUG, documents } from './data/council.mjs'
import pkg from '../package.json' with { type: 'json' }
import { RADAR_DOMAINS, RADAR_ITEMS, RADAR_META } from './data/radar.mjs'

const origin = 'https://research.mistystep.io'

export const routes = {
  '/': 'Experiment index',
  '/radar': 'Radar · active studio models and tools',
  '/releases': 'Release notes',
  '/CHANGELOG.md': 'Release notes as Markdown',
  '/privacy': 'Privacy',
  '/terms': 'Terms',
  '/api': 'Experiment API index and schema card',
  '/api/experiments': 'All experiments as typed JSON: arms, samples, winners, metrics, limits',
  '/experiments-api.schema.json': 'Experiment API JSON Schema',
  '/api/health': 'Release health',
  '/api/radar.json': 'Radar data',
  '/llms.txt': 'Agent guide',
  '/openapi.json': 'Route catalog',
  '/experiment.schema.json': 'Experiment JSON Schema',
}

for (const { slug, title } of [...experiments, ...NOT_PUBLISHED]) {
  routes['/api/experiments/' + slug] = title + ' · API record'
}

for (const e of experiments) {
  routes['/experiments/' + e.slug] = e.title
  if (hasFullPage(e)) routes['/experiments/' + e.slug + '/full'] = e.title + ' · full page'
  routes['/experiments/' + e.slug + '.json'] = e.title + ' · raw ledger'
  for (const link of e.artifact_links || []) {
    if (link.startsWith('/artifacts/')) {
      routes[link] = e.title + ' · ' + link.split('/').pop()
    }
  }
}

for (const { slug, title } of [{ slug: COUNCIL_SLUG, title: COUNCIL.title }, ...documents]) {
  routes['/experiments/' + slug] = title
  routes['/api/experiments/' + slug] = title + ' · API record'
}
for (const d of documents) routes[`/artifacts/${COUNCIL_SLUG}/${d.file}`] = d.title + ' · original Markdown'

export function generateLlmsTxt() {
  const radarSections = RADAR_DOMAINS.flatMap((domain) => {
    const items = RADAR_ITEMS.filter((item) => item.domainId === domain.id)
    return [
      `### ${domain.label}`,
      ...items.map((item) => {
        const metrics = [item.costDisplay, item.latencyDisplay, item.accuracyDisplay]
          .filter((v) => v && v !== '—' && v !== 'Not scored here')
          .join(' · ')
        const ledger = item.experimentSlug ? ` · Ledger: ${origin}/experiments/${item.experimentSlug}.json` : ''
        return `- \`${item.pick}\` [${item.ringLabel} · ${item.status}] — ${item.problemClass}${metrics ? ` (${metrics})` : ''}${ledger}`
      }),
      '',
    ]
  })

  return [
    '# Misty Step Research',
    '',
    `Version ${pkg.version}. Before 1.0, pages, fields and links can change. Release notes: ${origin}/releases`,
    `Query every experiment in one call: ${origin}/api/experiments (one: ${origin}/api/experiments/<slug>). Schema: ${origin}/experiments-api.schema.json`,
    '',
    ...experiments.map(
      (e) =>
        `## ${e.title} · ${e.date} · N=${e.sample_size} ${e.sample_unit}
Hypothesis: ${e.hypothesis}
${e.verdict}: ${e.takeaway}
JSON: ${origin}/experiments/${e.slug}.json\n`,
    ),
    `## ${COUNCIL.title}
${COUNCIL.answer}
Agreement, differences and all five full texts in one call: ${origin}/api/experiments/${COUNCIL_SLUG}
${documents.map((d) => `- ${d.voice}: ${d.position} ${origin}/api/experiments/${d.slug}`).join('\n')}\n`,
    `## Studio Tech RADAR · Updated ${RADAR_META.updatedAt}`,
    `JSON: ${origin}/api/radar.json`,
    '',
    ...radarSections,
    '## Routes',
    ...Object.entries(routes).map(([path, label]) => `- [${label}](${origin}${path})`),
    '',
    'Cite the date, sample unit and controls. A baseline is not an intervention result. MIT licensed.',
    '',
  ].join('\n')
}

export function generateOpenApiJson() {
  const paths = {}
  for (const [path, summary] of Object.entries(routes)) {
    const mime =
      path.endsWith('.json') || (path.startsWith('/api/'))
        ? 'application/json'
        : path.endsWith('.md')
          ? 'text/markdown'
          : path.endsWith('.txt')
            ? 'text/plain'
            : 'text/html'
    paths[path] = { get: { summary, responses: { 200: { description: summary, content: { [mime]: {} } } } } }
  }
  return {
    openapi: '3.1.0',
    info: { title: 'Misty Step Research', version: pkg.version },
    servers: [{ url: origin }],
    paths,
  }
}
