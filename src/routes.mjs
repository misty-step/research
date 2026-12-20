import { experiments } from './data/experiments.mjs'
const origin = 'https://research.mistystep.io'
export const routes = {
  '/': 'Experiment index',
  '/radar': 'RADAR · current technology choices',
  '/privacy': 'Privacy',
  '/terms': 'Terms',
  '/api/health': 'Release health',
  '/api/radar.json': 'RADAR data',
  '/llms.txt': 'Agent guide',
  '/openapi.json': 'Route catalog',
  '/experiment.schema.json': 'Experiment JSON Schema',
}
for (const e of experiments) {
  routes['/experiments/' + e.slug] = e.title
  routes['/experiments/' + e.slug + '.json'] = e.title + ' · raw ledger'
}
export function generateLlmsTxt() {
  return [
    '# Misty Step Research',
    '',
    ...experiments.map(
      (e) =>
        `## ${e.title} · ${e.date} · N=${e.sample_size} ${e.sample_unit}
Hypothesis: ${e.hypothesis}
${e.verdict}: ${e.takeaway}
JSON: ${origin}/experiments/${e.slug}.json\n`,
    ),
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
      path.endsWith('.json') || path.startsWith('/api/')
        ? 'application/json'
        : path.endsWith('.txt')
          ? 'text/plain'
          : 'text/html'
    paths[path] = { get: { summary, responses: { 200: { description: summary, content: { [mime]: {} } } } } }
  }
  return {
    openapi: '3.1.0',
    info: { title: 'Misty Step Research', version: '2.0.0' },
    servers: [{ url: origin }],
    paths,
  }
}
