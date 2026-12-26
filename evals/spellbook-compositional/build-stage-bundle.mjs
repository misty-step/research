#!/usr/bin/env node
/**
 * Packages the built Misty Step Research anti-newspaper report into a self-contained
 * folder (/tmp/stage-report) with relative paths for `overmind show`.
 */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '../..')
const DIST = join(ROOT, 'dist')
const OUT = process.argv[2] || '/tmp/stage-report'
const SLUG = 'spellbook-anti-newspaper-eval'

rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })

// Copy assets and artifacts locally so every link, font, stylesheet, script, and PNG works standalone
cpSync(join(DIST, 'assets'), join(OUT, 'assets'), { recursive: true })
cpSync(join(DIST, 'artifacts', SLUG), join(OUT, 'artifacts', SLUG), { recursive: true })
cpSync(join(DIST, 'experiments', `${SLUG}.json`), join(OUT, 'experiments', `${SLUG}.json`), { recursive: true })
cpSync(join(DIST, 'favicon.svg'), join(OUT, 'favicon.svg'))

let html = readFileSync(join(DIST, 'experiments', `${SLUG}.html`), 'utf8')
// Rewrite root-relative asset/artifact URLs to relative paths for Stage hosting
html = html
  .replaceAll('href="/assets/', 'href="./assets/')
  .replaceAll('src="/assets/', 'src="./assets/')
  .replaceAll('href="/favicon.svg"', 'href="./favicon.svg"')
  .replaceAll(`src="/artifacts/${SLUG}/`, `src="./artifacts/${SLUG}/`)
  .replaceAll(`href="/artifacts/${SLUG}/`, `href="./artifacts/${SLUG}/`)
  .replaceAll(`href="/experiments/${SLUG}.json"`, `href="./experiments/${SLUG}.json"`)
  .replaceAll('href="/"', 'href="https://research.mistystep.io/"')
  .replaceAll('href="/radar"', 'href="https://research.mistystep.io/radar"')
  .replaceAll('href="/api"', 'href="https://research.mistystep.io/api"')
  .replaceAll('href="/llms.txt"', 'href="https://research.mistystep.io/llms.txt"')
  .replaceAll('href="/releases"', 'href="https://research.mistystep.io/releases"')
  .replaceAll('href="/privacy"', 'href="https://research.mistystep.io/privacy"')
  .replaceAll('href="/terms"', 'href="https://research.mistystep.io/terms"')
  .replaceAll(`href="/api/experiments/${SLUG}"`, `href="https://research.mistystep.io/api/experiments/${SLUG}"`)

writeFileSync(join(OUT, 'index.html'), html, 'utf8')
console.log(`Built self-contained Stage bundle -> ${OUT}/index.html`)
