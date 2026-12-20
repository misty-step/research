import { JOURNAL_META } from '../data/papers.mjs'

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Custom 1-ink Misty Step Science Journal mark:
 * Calibrated confidence-interval vernier reticle echoing Misty Step's slanted bars.
 * Crisp at 16px favicon, 26px header, and cover.
 */
export const JOURNAL_MARK_SVG = `<svg class="rj-brand-mark" viewBox="0 0 28 28" fill="none" aria-hidden="true">
  <rect x="2" y="2" width="24" height="24" rx="6" stroke="currentColor" stroke-width="1.5"/>
  <line x1="6.5" y1="14" x2="21.5" y2="14" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
  <line x1="9.5" y1="9.5" x2="7.5" y2="18.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
  <line x1="20.5" y1="9.5" x2="18.5" y2="18.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
  <circle cx="14" cy="14" r="2.8" fill="var(--mb-accent)"/>
</svg>`

export function renderPage({
  title,
  description = JOURNAL_META.tagline,
  canonicalPath = '/',
  activeNav = 'papers',
  bodyHtml = '',
  extraScripts = [],
  pageKind = 'default',
}) {
  const fullTitle = title ? `${title} — ${JOURNAL_META.name}` : JOURNAL_META.name
  const canonicalUrl = `${JOURNAL_META.domain}${canonicalPath === '/' ? '' : canonicalPath}`
  const scriptTags = [
    '<script type="module" src="/assets/js/chrome.mjs"></script>',
    ...extraScripts.map((src) => `<script type="module" src="${escapeHtml(src)}"></script>`),
  ].join('\n  ')

  return `<!doctype html>
<html lang="en" data-register="editorial-ink">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>${escapeHtml(fullTitle)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  <link rel="icon" type="image/svg+xml" href="/assets/favicon.svg">
  <link rel="preload" as="font" type="font/woff2" href="/assets/manaburn/fonts/instrument-serif-latin-400-normal.woff2" crossorigin>
  <link rel="preload" as="font" type="font/woff2" href="/assets/manaburn/fonts/instrument-serif-latin-400-italic.woff2" crossorigin>
  <link rel="preload" as="font" type="font/woff2" href="/assets/manaburn/fonts/ibm-plex-sans-latin-400-normal.woff2" crossorigin>
  <link rel="preload" as="font" type="font/woff2" href="/assets/manaburn/fonts/ibm-plex-sans-latin-500-normal.woff2" crossorigin>
  <link rel="preload" as="font" type="font/woff2" href="/assets/manaburn/fonts/ibm-plex-mono-latin-400-normal.woff2" crossorigin>
  <script src="/assets/manaburn/theme-init.js"></script>
  <link rel="stylesheet" href="/assets/manaburn/manaburn.css">
  <link rel="stylesheet" href="/assets/manaburn/primitives.css">
  <link rel="stylesheet" href="/assets/manaburn/feedback.css">
  <link rel="stylesheet" href="/assets/journal.css">
</head>
<body class="mb mb-page mb-feedback" data-page="${escapeHtml(pageKind)}">
  <a class="rj-skip" href="#main-content">Skip to content</a>
  <div class="mb-page-main rj-masthead-band">
    <header class="rj-header">
      <div class="rj-header-inner">
        <a class="rj-brand" href="/">
          ${JOURNAL_MARK_SVG}
          <span class="rj-brand-title"><span class="rj-brand-full">${escapeHtml(JOURNAL_META.shortName)}</span><span class="rj-brand-compact" aria-hidden="true">Research</span></span>
        </a>
        <div class="rj-nav-wrap">
          <nav class="rj-nav" aria-label="Primary">
            <a href="/"${activeNav === 'papers' ? ' aria-current="page"' : ''}>Papers</a>
            <a href="/radar"${activeNav === 'radar' ? ' aria-current="page"' : ''}>Radar</a>
            <a href="/llms.txt">API</a>
          </nav>
          <button type="button" class="rj-theme-btn" id="rj-theme-toggle" aria-label="Theme: System. Switch to Light." title="Switch theme">
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" data-theme-icon>
              <circle cx="10" cy="10" r="6.5" stroke="currentColor" stroke-width="1.5"/>
              <path d="M10 3.5A6.5 6.5 0 0 1 10 16.5Z" fill="currentColor"/>
            </svg>
          </button>
        </div>
      </div>
    </header>

    <main id="main-content">
      ${bodyHtml}
    </main>
  </div>

  <footer class="mb-studio-footer">
    <div class="rj-footer-wrap">
      <div class="rj-footer-inner">
        <div class="rj-footer-brand">
          <span>${escapeHtml(JOURNAL_META.name)}</span>
          <span>·</span>
          <span>MIT Open Data</span>
        </div>
        <nav class="rj-footer-links" aria-label="Footer">
          <a href="/">Papers</a>
          <a href="/radar">Radar</a>
          <a href="/api/papers.json">Papers JSON</a>
          <a href="/llms.txt">llms.txt</a>
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
          <a href="${escapeHtml(JOURNAL_META.repo)}" target="_blank" rel="noopener noreferrer">GitHub</a>
        </nav>
        <div class="rj-footer-credit">
          By <a href="https://mistystep.io" target="_blank" rel="noopener noreferrer">Misty Step</a>
        </div>
      </div>
    </div>
  </footer>

  ${scriptTags}
</body>
</html>
`
}
