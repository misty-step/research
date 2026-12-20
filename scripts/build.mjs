import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PAPERS, getPapersIndexPayload } from '../src/data/papers.mjs'
import { getRadarPayload } from '../src/data/radar.mjs'
import { generateLlmsTxt, generateOpenApiJson } from '../src/routes.mjs'
import { renderHomePage } from '../src/templates/home.mjs'
import { renderPaperPage } from '../src/templates/paper.mjs'
import { renderRadarPage } from '../src/templates/radar.mjs'
import { render404Page, renderPrivacyPage, renderTermsPage } from '../src/templates/legal.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const DIST = join(ROOT, 'dist')
const MANABURN_SRC = join(ROOT, 'node_modules', '@misty-step', 'manaburn', 'src')
const LEDGER_SRC = join(ROOT, 'src', 'data', 'ledgers')

function writeOut(relPath, content) {
  const full = join(DIST, relPath)
  mkdirSync(dirname(full), { recursive: true })
  writeFileSync(full, content, 'utf8')
}

export function build() {
  rmSync(DIST, { recursive: true, force: true })
  mkdirSync(DIST, { recursive: true })

  // 1. Copy @misty-step/manaburn upstream assets cleanly (zero forks/patches)
  const mbOut = join(DIST, 'assets', 'manaburn')
  mkdirSync(mbOut, { recursive: true })
  for (const file of ['manaburn.css', 'primitives.css', 'feedback.css', 'theme.mjs', 'theme-init.js']) {
    cpSync(join(MANABURN_SRC, file), join(mbOut, file))
  }
  cpSync(join(MANABURN_SRC, 'fonts'), join(mbOut, 'fonts'), { recursive: true })

  // 2. Copy journal styles, client ESM modules, and favicon
  cpSync(join(ROOT, 'src', 'styles', 'journal.css'), join(DIST, 'assets', 'journal.css'))
  cpSync(join(ROOT, 'src', 'client'), join(DIST, 'assets', 'js'), { recursive: true })

  const faviconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" fill="none">
  <rect x="2" y="2" width="24" height="24" rx="6" fill="#ECE7DB" stroke="#1B1A16" stroke-width="1.6"/>
  <line x1="6.5" y1="14" x2="21.5" y2="14" stroke="#1B1A16" stroke-width="1.5" stroke-linecap="round"/>
  <line x1="9.5" y1="9.5" x2="7.5" y2="18.5" stroke="#1B1A16" stroke-width="1.6" stroke-linecap="round"/>
  <line x1="20.5" y1="9.5" x2="18.5" y2="18.5" stroke="#1B1A16" stroke-width="1.6" stroke-linecap="round"/>
  <circle cx="14" cy="14" r="3" fill="#D23F1E"/>
</svg>`
  writeOut('assets/favicon.svg', faviconSvg)

  // 3. Render all HTML pages (true HTTP 200 standalone routes + bespoke 404)
  writeOut('index.html', renderHomePage())
  for (const paper of PAPERS) {
    writeOut(`papers/${paper.slug}/index.html`, renderPaperPage(paper))
  }
  writeOut('radar/index.html', renderRadarPage())
  writeOut('privacy/index.html', renderPrivacyPage())
  writeOut('terms/index.html', renderTermsPage())
  writeOut('404.html', render404Page())

  // 4. Generate route-driven agent discovery & machine-queryable JSON/CSV APIs
  writeOut('llms.txt', generateLlmsTxt())
  writeOut('openapi.json', JSON.stringify(generateOpenApiJson(), null, 2) + '\n')
  writeOut('api/papers.json', JSON.stringify(getPapersIndexPayload(), null, 2) + '\n')
  writeOut('api/radar.json', JSON.stringify(getRadarPayload(), null, 2) + '\n')

  for (const paper of PAPERS) {
    const jsonRaw = readFileSync(join(LEDGER_SRC, `${paper.slug}.json`), 'utf8')
    const csvRaw = readFileSync(join(LEDGER_SRC, `${paper.slug}.csv`), 'utf8')
    writeOut(`api/papers/${paper.slug}.json`, jsonRaw)
    writeOut(`api/papers/${paper.slug}.csv`, csvRaw)
  }

  // 5. Cloudflare Pages / Workers static headers (strict CSP, zero inline scripts)
  const headers = `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'

/assets/*.mjs
  Content-Type: text/javascript; charset=utf-8
  Cache-Control: public, max-age=300

/assets/manaburn/*.mjs
  Content-Type: text/javascript; charset=utf-8
  Cache-Control: public, max-age=3600

/assets/manaburn/fonts/*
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
    papers: PAPERS.length,
    dist: DIST,
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const res = build()
  console.log(`Built Misty Step Science Journal (${res.papers} papers) -> ${res.dist}`)
}
