import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderAdaptiveFaviconSvg } from '../src/brand.mjs'
import { experiments, hasFullPage } from '../src/data/experiments.mjs'
import { getRadarPayload } from '../src/data/radar.mjs'
import { detailPayloads, listPayload } from '../src/data/api.mjs'
import { renderApiPage } from '../src/templates/api.mjs'
import { COUNCIL_SLUG, documents } from '../src/data/council.mjs'
import { renderCouncilPage, renderDocumentPage } from '../src/templates/council.mjs'
import { renderReleasesPage } from '../src/templates/releases.mjs'
import { generateLlmsTxt, generateOpenApiJson } from '../src/routes.mjs'
import { renderHomePage } from '../src/templates/experiments.mjs'
import { renderExperiment } from '../src/templates/experiments.mjs'
import { renderRadarPage } from '../src/templates/radar.mjs'
import { render404Page, renderPrivacyPage, renderTermsPage } from '../src/templates/legal.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const DIST = join(ROOT, 'dist')
const MANABURN_SRC = join(ROOT, 'node_modules', '@misty-step', 'manaburn', 'src')

function writeOut(relPath, content) {
  const full = join(DIST, relPath)
  mkdirSync(dirname(full), { recursive: true })
  writeFileSync(full, content, 'utf8')
}

// Keep the original /assets URLs for bookmarks and cached HTML. Relative
// module imports and CSS font URLs stay inside the same immutable snapshot.
function snapshotAssets() {
  const root = join(DIST, 'assets')
  const hash = createHash('sha256')
  for (const path of readdirSync(root, { recursive: true }).sort()) {
    const file = join(root, path)
    if (!statSync(file).isFile()) continue
    const bytes = readFileSync(file)
    hash.update(JSON.stringify([path, bytes.length])).update(bytes)
  }
  const prefix = 'static/' + hash.digest('hex').slice(0, 20)
  cpSync(root, join(DIST, prefix), { recursive: true })
  return '/' + prefix
}

export function build() {
  rmSync(DIST, { recursive: true, force: true })
  mkdirSync(DIST, { recursive: true })

  // 1. Copy @misty-step/manaburn upstream assets cleanly (zero forks/patches)
  const mbOut = join(DIST, 'assets', 'manaburn')
  mkdirSync(mbOut, { recursive: true })
  for (const file of [
    'manaburn.css',
    'primitives.css',
    'theme.mjs',
    'theme-init.js',
  ]) {
    cpSync(join(MANABURN_SRC, file), join(mbOut, file))
  }
  cpSync(join(MANABURN_SRC, 'fonts'), join(mbOut, 'fonts'), { recursive: true })

  // 2. Copy research styles, client ESM modules, and adaptive Light/Dark favicon
  cpSync(join(ROOT, 'src', 'styles', 'research.css'), join(DIST, 'assets', 'research.css'))
  cpSync(join(ROOT, 'src', 'client'), join(DIST, 'assets', 'js'), { recursive: true })
  for (const css of ['audio-report.css', 'effort-report.css', 'council.css', 'ergonomics-report.css', 'gpu-reports.css']) cpSync(join(ROOT, 'src', 'styles', css), join(DIST, 'assets', css))
  writeOut('favicon.svg', renderAdaptiveFaviconSvg())

  const assets = snapshotAssets()
  function writePage(path, html) {
    const end = html.indexOf('</head>')
    const head = html.slice(0, end).replaceAll('="/assets/', `="${assets}/`)
    writeOut(path, head + html.slice(end))
  }

  // 3. Render all HTML pages (true HTTP 200 standalone routes + bespoke 404)
  writePage('index.html', renderHomePage())
  for (const e of experiments) {
    writePage(`experiments/${e.slug}.html`, renderExperiment(e))
    if (hasFullPage(e)) writePage(`experiments/${e.slug}/full.html`, renderExperiment(e, { full: true }))
  }
  writePage(`experiments/${COUNCIL_SLUG}.html`, renderCouncilPage())
  for (const d of documents) {
    writePage(`experiments/${d.slug}.html`, renderDocumentPage(d))
    writeOut(`artifacts/${COUNCIL_SLUG}/${d.file}`, d.markdown)
  }
  writePage('radar.html', renderRadarPage())
  writePage('api.html', renderApiPage())
  writePage('releases.html', renderReleasesPage())
  cpSync(join(ROOT, 'CHANGELOG.md'), join(DIST, 'CHANGELOG.md'))
  writePage('privacy.html', renderPrivacyPage())
  writePage('terms.html', renderTermsPage())
  writePage('404.html', render404Page())

  // 4. Generate route-driven agent discovery & machine-queryable JSON APIs
  writeOut('llms.txt', generateLlmsTxt())
  writeOut('openapi.json', JSON.stringify(generateOpenApiJson(), null, 2) + '\n')
  cpSync(join(ROOT, 'src/data/experiment.schema.json'), join(DIST, 'experiment.schema.json'))
  writeOut('api/radar.json', JSON.stringify(getRadarPayload(), null, 2) + '\n')

  writeOut('api/experiments.json', JSON.stringify(listPayload()) + '\n')
  for (const [slug, payload] of Object.entries(detailPayloads())) {
    writeOut(`api/experiments/${slug}.json`, JSON.stringify(payload) + '\n')
  }
  cpSync(join(ROOT, 'src/data/experiments-api.schema.json'), join(DIST, 'experiments-api.schema.json'))

  for (const e of experiments) {
    writeOut(`experiments/${e.slug}.json`, JSON.stringify(e, null, 2) + '\n')
  }

  // 4b. Publish self-contained reproducible proof bundles (JSON, Markdown, and canonical 16 kHz WAV clips)
  const sttProofDir = join(ROOT, 'evals', 'audio-transcription', 'results')
  const sttClipsDir = join(ROOT, 'evals', 'audio-transcription', 'clips')
  const sttProofOut = join(DIST, 'artifacts', 'audio-transcription-model-eval')
  mkdirSync(sttProofOut, { recursive: true })
  for (const file of [
    'clips-manifest.json',
    'ground-truth.json',
    'raw-outputs.json',
    'results.json',
    'findings.md',
    'rewrite-provenance.json',
  ]) {
    cpSync(join(sttProofDir, file), join(sttProofOut, file))
  }
  cpSync(sttClipsDir, join(sttProofOut, 'clips'), { recursive: true })

  for (const slug of ['wave1-go-prompt-sweep', 'real-icp-buyer-simulacra']) {
    cpSync(join(ROOT, 'evals', slug, 'results.json'), join(DIST, 'artifacts', slug, 'results.json'), { recursive: true })
  }

  const effortEval = join(ROOT, 'evals', 'claude-56-effort-and-pdf')
  const effortOut = join(DIST, 'artifacts', 'claude-56-effort-and-pdf-eval')
  cpSync(join(effortEval, 'results'), effortOut, { recursive: true })
  cpSync(effortEval, join(effortOut, 'harness'), { recursive: true, filter: (f) => f !== join(effortEval, 'results') && !f.includes('__pycache__') })

  const ergonomics = join(ROOT, 'evals', 'overmind-ergonomics')
  cpSync(ergonomics, join(DIST, 'artifacts', 'overmind-intent-ergonomics'), { recursive: true, filter: (f) => !f.includes('__pycache__') })

  // 5. Cloudflare Pages / Workers static headers (strict CSP, zero inline scripts)
  const headers = `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'

/favicon.svg
  Content-Type: image/svg+xml; charset=utf-8
  Cache-Control: public, max-age=3600
  Access-Control-Allow-Origin: *

/assets/js/*.mjs
  Content-Type: text/javascript; charset=utf-8
  Cache-Control: public, max-age=300

/assets/manaburn/*.mjs
  Content-Type: text/javascript; charset=utf-8
  Cache-Control: public, max-age=3600

/assets/manaburn/fonts/*
  Cache-Control: public, max-age=31536000, immutable

${assets}/*
  Cache-Control: public, max-age=31536000, immutable

/llms.txt
  Content-Type: text/plain; charset=utf-8
  Access-Control-Allow-Origin: *

/openapi.json
  Content-Type: application/json; charset=utf-8
  Access-Control-Allow-Origin: *

/api/*
  Access-Control-Allow-Origin: *
`
  writeOut('_headers', headers)

  return {
    experiments: experiments.length,
    dist: DIST,
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const res = build()
  console.log(`Built Misty Step Research (${res.experiments} experiments) -> ${res.dist}`)
}
