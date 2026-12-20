import { JOURNAL_META, PAPERS } from './data/papers.mjs'
import { RADAR_META, RADAR_ITEMS } from './data/radar.mjs'

/**
 * Single canonical route table for Misty Step Science Journal.
 * Both static HTML generation, /llms.txt, /openapi.json, and Worker checks
 * derive directly from this manifest so agent documentation can never drift.
 */
export function getRouteTable() {
  const staticPages = [
    {
      path: '/',
      method: 'GET',
      kind: 'page',
      contentType: 'text/html; charset=utf-8',
      title: 'Misty Step Science Journal — Index',
      description: 'Journal front page summarizing all published controlled experiments, key empirical metrics, and quick entry into papers, RADAR, and machine-readable APIs.',
    },
    ...PAPERS.map((p) => ({
      path: `/papers/${p.slug}`,
      method: 'GET',
      kind: 'paper',
      paperNumber: p.number,
      slug: p.slug,
      contentType: 'text/html; charset=utf-8',
      title: `Paper ${p.number}: ${p.shortTitle}`,
      description: `${p.title} (${p.sampleBadge}). Includes interactive charts, statistical tables, scientific method, limitations, and downloadable JSON/CSV raw ledgers.`,
    })),
    {
      path: '/radar',
      method: 'GET',
      kind: 'page',
      contentType: 'text/html; charset=utf-8',
      title: 'Misty Step RADAR — Two-Tier Technology & Model Picks',
      description: 'Live two-tier technology radar separating House/Ergonomic defaults from Experimental/Eval-Backed picks with cost, latency, and accuracy tables linked to papers.',
    },
    {
      path: '/privacy',
      method: 'GET',
      kind: 'legal',
      contentType: 'text/html; charset=utf-8',
      title: 'Privacy Policy',
      description: 'Plain-English Privacy Policy for research.mistystep.io disclosing zero accounts, zero tracking pixels, optional local theme storage, and Cloudflare edge logs.',
    },
    {
      path: '/terms',
      method: 'GET',
      kind: 'legal',
      contentType: 'text/html; charset=utf-8',
      title: 'Terms of Service',
      description: 'Plain-English Terms of Service and MIT open-source attribution notice for research.mistystep.io.',
    },
  ]

  const apiRoutes = [
    {
      path: '/api/health',
      method: 'GET',
      kind: 'api',
      contentType: 'application/json; charset=utf-8',
      title: 'Service Health & Release Version',
      description: 'Returns { ok, status, service, environment, version, release, commit_sha } with Cache-Control: no-store.',
    },
    {
      path: '/api/papers.json',
      method: 'GET',
      kind: 'api',
      contentType: 'application/json; charset=utf-8',
      title: 'Published Papers Index (JSON)',
      description: 'Machine-readable catalog of all published papers with abstracts, headline metrics, verdicts, reproducibility references, and ledger URLs.',
    },
    {
      path: '/api/radar.json',
      method: 'GET',
      kind: 'api',
      contentType: 'application/json; charset=utf-8',
      title: 'Two-Tier RADAR Registry (JSON)',
      description: 'Complete structured JSON export of House/Ergonomic defaults and Experimental/Eval-Backed picks with cost, latency, accuracy, and paper links.',
    },
    ...PAPERS.flatMap((p) => [
      {
        path: `/api/papers/${p.slug}.json`,
        method: 'GET',
        kind: 'ledger-json',
        slug: p.slug,
        contentType: 'application/json; charset=utf-8',
        title: `Paper ${p.number} Raw Empirical Ledger (JSON)`,
        description: `Complete structured empirical dataset, statistical summaries, and row-level records for ${p.shortTitle}.`,
      },
      {
        path: `/api/papers/${p.slug}.csv`,
        method: 'GET',
        kind: 'ledger-csv',
        slug: p.slug,
        contentType: 'text/csv; charset=utf-8',
        title: `Paper ${p.number} Raw Empirical Ledger (CSV)`,
        description: `Flat tabular CSV export of row-level empirical observations for ${p.shortTitle}.`,
      },
    ]),
    {
      path: '/llms.txt',
      method: 'GET',
      kind: 'discovery',
      contentType: 'text/plain; charset=utf-8',
      title: 'Agent Discovery Index (llms.txt)',
      description: 'Route-generated plain-text guide for LLMs and autonomous agents listing every paper, raw ledger, RADAR endpoint, and citation rule.',
    },
    {
      path: '/openapi.json',
      method: 'GET',
      kind: 'discovery',
      contentType: 'application/json; charset=utf-8',
      title: 'OpenAPI 3.1 Specification',
      description: 'Route-generated OpenAPI schema covering all public JSON, CSV, health, and discovery endpoints.',
    },
  ]

  return { pages: staticPages, api: apiRoutes, all: [...staticPages, ...apiRoutes] }
}

export function generateLlmsTxt() {
  const routes = getRouteTable()
  const lines = [
    `# ${JOURNAL_META.name}`,
    '',
    `> ${JOURNAL_META.tagline}`,
    '',
    `- Canonical URL: ${JOURNAL_META.domain}`,
    `- Source Repository: ${JOURNAL_META.repo} (${JOURNAL_META.license} License)`,
    `- Issue: ${JOURNAL_META.volume} · ${JOURNAL_META.issue}`,
    `- Contact: ${JOURNAL_META.contact}`,
    '',
    '## Published Empirical Papers',
    '',
    ...PAPERS.flatMap((p) => [
      `### Paper ${p.number} — ${p.shortTitle} (${p.sampleBadge})`,
      `- Article: ${JOURNAL_META.domain}/papers/${p.slug}`,
      `- Raw JSON Ledger: ${JOURNAL_META.domain}/api/papers/${p.slug}.json`,
      `- Raw CSV Ledger: ${JOURNAL_META.domain}/api/papers/${p.slug}.csv`,
      `- Verdict: ${p.verdictLabel}`,
      `- Headline Result: ${p.headlineMetric.value} — ${p.headlineMetric.label}`,
      `- Summary: ${p.abstract}`,
      '',
    ]),
    '## Live Two-Tier RADAR',
    '',
    `- Web View: ${JOURNAL_META.domain}/radar`,
    `- JSON Export: ${JOURNAL_META.domain}/api/radar.json`,
    `- Coverage: ${RADAR_ITEMS.filter((i) => i.tier === 'house').length} House/Ergonomic defaults + ${RADAR_ITEMS.filter((i) => i.tier === 'eval').length} Experimental/Eval-Backed model picks (updated ${RADAR_META.updatedAt}).`,
    '',
    '## Complete Live Route Table (Auto-Generated)',
    '',
    ...routes.all.map((r) => `- ${r.method} ${r.path} (${r.contentType.split(';')[0]}) — ${r.description}`),
    '',
    '## Citation & Scientific Honesty Notes',
    '',
    '- Every paper separates primary empirical records from limitations and power status.',
    '- Small-sample non-significant or underpowered tests are explicitly flagged (never presented as proof of equivalence).',
    '- All datasets and website source code are published under the MIT License.',
    '',
  ]
  return lines.join('\n')
}

export function generateOpenApiJson() {
  const routes = getRouteTable()
  const paths = {}
  for (const r of routes.api) {
    const mediaType = r.contentType.split(';')[0]
    paths[r.path] = {
      get: {
        summary: r.title,
        description: r.description,
        responses: {
          '200': {
            description: 'Successful response',
            content: {
              [mediaType]: {
                schema: mediaType === 'application/json' ? { type: 'object' } : { type: 'string' },
              },
            },
          },
        },
      },
    }
  }
  return {
    openapi: '3.1.0',
    info: {
      title: `${JOURNAL_META.name} API`,
      version: '1.0.0',
      description: JOURNAL_META.tagline,
      license: { name: 'MIT', url: `${JOURNAL_META.repo}/blob/master/LICENSE` },
    },
    servers: [{ url: JOURNAL_META.domain }],
    paths,
  }
}
