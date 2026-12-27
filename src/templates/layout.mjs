import pkg from '../../package.json' with { type: 'json' }
import { renderInlineMarkSvg } from '../brand.mjs'

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function renderPage({ title, description, canonicalPath, bodyHtml, stylesheet, bare = false }) {
  const radar = canonicalPath === '/radar'
  return `<!doctype html>
<html lang="en" data-register="research-instrument"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} · Misty Step Research</title>
<meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="https://research.mistystep.io${canonicalPath}">
<meta name="color-scheme" content="light dark">
<script src="/assets/manaburn/theme-init.js"></script>
<link rel="modulepreload" href="/assets/manaburn/theme.mjs">
${['ibm-plex-sans-latin-400', 'ibm-plex-sans-latin-500', 'ibm-plex-sans-latin-600', 'ibm-plex-mono-latin-400', 'ibm-plex-mono-latin-500'].map((f) => `<link rel="preload" href="/assets/manaburn/fonts/${f}-normal.woff2" as="font" type="font/woff2" crossorigin>`).join('')}
<link rel="icon" href="/favicon.svg" type="image/svg+xml" sizes="any">
<link rel="stylesheet" href="/assets/manaburn/manaburn.css">
<link rel="stylesheet" href="/assets/research.css">${[stylesheet ?? []].flat().map((href) => `\n<link rel="stylesheet" href="${href}">`).join('')}
<script type="module" src="/assets/js/chrome.mjs"></script>
${radar ? '<script type="module" src="/assets/js/radar-app.mjs"></script>' : ''}
</head><body class="mb-page">
${bare ? '' : `<header><nav class="wrap" aria-label="Main">
<a class="brand" href="/" aria-label="Misty Step Research home">${renderInlineMarkSvg()}<span class="brand-lockup"><span class="brand-parent">Misty Step</span> <span class="brand-pillar">Research</span></span></a>
<a href="/" ${canonicalPath === '/' ? 'aria-current="page"' : ''}>Experiments</a>
<a href="/radar" ${radar ? 'aria-current="page"' : ''}>Radar</a>
<button id="rj-theme-toggle"${canonicalPath === '/' ? ' data-live-feel' : ''} aria-label="Theme: System"><svg aria-hidden="true" data-theme-icon width="21" height="21" viewBox="0 0 20 20" fill="none"></svg></button>
</nav></header>`}
<main class="wrap mb-page-main">${bodyHtml}</main>
${bare ? '' : `<footer class="wrap"><a href="https://mistystep.io">Misty Step</a><a href="/api">API</a><a href="/llms.txt">llms.txt</a><a href="/releases">v${pkg.version}</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></footer>`}
</body></html>`
}
