import { readFileSync } from 'node:fs'
import { marked } from 'marked'
import pkg from '../../package.json' with { type: 'json' }
import { renderPage } from './layout.mjs'

/** The public release history is CHANGELOG.md itself, with each technical note folded away. */
export function renderReleasesPage() {
  const [intro, ...entries] = readFileSync(new URL('../../CHANGELOG.md', import.meta.url), 'utf8').split(/^## /m)
  const releases = entries.map((entry) => {
    const [heading, ...rest] = entry.split('\n')
    const [version, date] = heading.split(' · ')
    const [plain, technical] = rest.join('\n').split(/^Technical: /m)
    return `<section aria-labelledby="${version}"><h2 id="${version}">${version}</h2><p class="eg-note"><time datetime="${date}">${new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</time></p>
      ${marked.parse(plain)}${technical ? `<details><summary>Technical notes</summary>${marked.parse(technical)}</details>` : ''}</section>`
  })
  return renderPage({
    title: 'Releases',
    description: `What changed in each release. The current version is v${pkg.version}.`,
    canonicalPath: '/releases',
    stylesheet: ['/assets/council.css', '/assets/ergonomics-report.css'],
    bodyHtml: `
    <article class="workbench cn eg cn-releases">
      <h1>Releases</h1>
      <p class="cn-answer">The current version is v${pkg.version}.</p>
      ${marked.parse(intro.replace(/^# .*$/m, ''))}
      ${releases.join('\n')}
      <div class="actions"><a href="/CHANGELOG.md">Markdown</a></div>
      <a class="return" href="/">All experiments</a>
    </article>`,
  })
}
