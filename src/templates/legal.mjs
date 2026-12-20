import { JOURNAL_META } from '../data/papers.mjs'
import { renderPage, escapeHtml } from './layout.mjs'

export function renderPrivacyPage() {
  const bodyHtml = `
    <div class="rj-container-narrow">
      <nav class="rj-breadcrumb" aria-label="Breadcrumb">
        <a href="/">Journal</a>
        <span aria-hidden="true">/</span>
        <span>Privacy Policy</span>
      </nav>
      <section class="rj-hero">
        <h1 class="rj-paper-hero-title">Privacy Policy</h1>
        <p class="rj-hero-lead">Plain-English disclosure of what research.mistystep.io collects (almost nothing) and how to contact Misty Step.</p>
        <div class="rj-ledger-strip">
          <span class="rj-ledger-fact"><strong>Operator</strong> Misty Step</span>
          <span class="rj-ledger-fact"><strong>Effective</strong> December 20, 2026</span>
          <span class="rj-ledger-fact"><strong>Contact</strong> ${escapeHtml(JOURNAL_META.contact)}</span>
        </div>
      </section>

      <div class="rj-legal-doc">
        <section>
          <h2>1. Zero Accounts, Zero Tracking Pixels</h2>
          <p>Misty Step Science Journal (<code>research.mistystep.io</code>) is an open-access scientific publication. You can read every paper, use every interactive chart, browse RADAR, and download all JSON and CSV raw ledgers without creating an account, signing in, or providing personal information.</p>
          <p>This site does not load third-party advertising networks, Meta Pixel, Google Ads tags, or cross-site tracking cookies. All fonts are self-hosted directly on this domain.</p>
        </section>

        <section>
          <h2>2. Local Browser Storage</h2>
          <p>If you manually toggle the Light or Dark appearance control, your browser saves a single local preference key (<code>manaburn.theme</code>) in <code>localStorage</code> so your reading theme persists across pages. Switching back to System removes that key. This value never leaves your device.</p>
        </section>

        <section>
          <h2>3. Infrastructure Logs</h2>
          <p>This service runs on Cloudflare Workers. Cloudflare processes standard HTTP request metadata (such as IP address, user agent, requested path, and status code) strictly to deliver pages, protect against abuse, and monitor service availability (<code>/api/health</code>). Misty Step does not sell or share visitor logs with third-party data brokers.</p>
        </section>

        <section>
          <h2>4. Published Research Datasets</h2>
          <p>All published benchmark datasets and raw ledgers contain evaluation telemetry, anonymized model outputs, and curated engineering or game benchmarks. They contain no private customer records, credentials, or personal contact lists.</p>
        </section>

        <section>
          <h2>5. Requests &amp; Data Deletion</h2>
          <p>If you email us or have any privacy question or deletion request, contact <a href="mailto:${escapeHtml(JOURNAL_META.contact)}">${escapeHtml(JOURNAL_META.contact)}</a> with the subject line <strong>Data Deletion Request</strong>. Misty Step responds to and completes verified deletion requests within 30 days.</p>
        </section>

        <section>
          <h2>6. Changes to This Policy</h2>
          <p>If we ever add optional accounts, newsletter signups, or product analytics to <code>research.mistystep.io</code>, we will update this page with the new effective date before enabling them.</p>
        </section>
      </div>
    </div>
  `
  return renderPage({
    title: 'Privacy Policy',
    description: 'Plain-English Privacy Policy for Misty Step Science Journal (research.mistystep.io).',
    canonicalPath: '/privacy',
    activeNav: '',
    bodyHtml,
    pageKind: 'legal',
  })
}

export function renderTermsPage() {
  const bodyHtml = `
    <div class="rj-container-narrow">
      <nav class="rj-breadcrumb" aria-label="Breadcrumb">
        <a href="/">Journal</a>
        <span aria-hidden="true">/</span>
        <span>Terms of Service</span>
      </nav>
      <section class="rj-hero">
        <h1 class="rj-paper-hero-title">Terms of Service</h1>
        <p class="rj-hero-lead">Clear terms for reading, citing, and reusing open research published on research.mistystep.io.</p>
        <div class="rj-ledger-strip">
          <span class="rj-ledger-fact"><strong>Operator</strong> Misty Step</span>
          <span class="rj-ledger-fact"><strong>License</strong> MIT Open Source</span>
          <span class="rj-ledger-fact"><strong>Governing Law</strong> Tennessee, USA</span>
        </div>
      </section>

      <div class="rj-legal-doc">
        <section>
          <h2>1. Acceptance</h2>
          <p>By accessing <code>research.mistystep.io</code> or its public API endpoints (<code>/llms.txt</code>, <code>/api/*</code>), you agree to these Terms of Service. If you do not agree, do not use the service.</p>
        </section>

        <section>
          <h2>2. Open-Source Code &amp; Published Data (MIT License)</h2>
          <p>The source code, interactive visualizations, published prose, and downloadable JSON/CSV empirical ledgers in <a href="${escapeHtml(JOURNAL_META.repo)}" target="_blank" rel="noopener noreferrer">misty-step/research</a> are released under the MIT License. You may copy, cite, transform, and reuse them freely provided you retain the copyright and MIT license notice. Misty Step retains trademark rights in the Misty Step name and studio marks.</p>
        </section>

        <section>
          <h2>3. Acceptable Use</h2>
          <p>Both humans and automated AI agents are welcome to query our HTML pages, <code>/llms.txt</code>, and <code>/api/*</code> endpoints at reasonable request rates. Do not attempt to disrupt service availability, bypass Cloudflare protections, or misrepresent modified benchmark numbers as original Misty Step findings.</p>
        </section>

        <section>
          <h2>4. Scientific &amp; Research Disclaimer (“AS IS”)</h2>
          <p>All experiments, model scores, cost measurements, and RADAR picks reflect controlled measurements taken on the dates and model snapshots stated in each paper. AI model behavior, vendor pricing, and API contracts change over time. Content is provided “AS IS” for research and engineering reference without warranties of merchantability, fitness for a particular purpose, or ongoing third-party model performance.</p>
        </section>

        <section>
          <h2>5. Limitation of Liability &amp; Indemnification</h2>
          <p>To the maximum extent permitted by law, Misty Step is not liable for indirect, incidental, consequential, or lost-profit damages arising from your use of published benchmarks, code, or API outputs. You agree to indemnify Misty Step against claims arising from your unlawful misuse of this service.</p>
        </section>

        <section>
          <h2>6. Governing Law &amp; Contact</h2>
          <p>These terms are governed by the laws of the State of Tennessee, USA, without regard to conflict-of-law rules. Questions may be sent to <a href="mailto:${escapeHtml(JOURNAL_META.contact)}">${escapeHtml(JOURNAL_META.contact)}</a>.</p>
        </section>
      </div>
    </div>
  `
  return renderPage({
    title: 'Terms of Service',
    description: 'Terms of Service and MIT open-source attribution notice for research.mistystep.io.',
    canonicalPath: '/terms',
    activeNav: '',
    bodyHtml,
    pageKind: 'legal',
  })
}

export function render404Page() {
  const bodyHtml = `
    <div class="rj-container-narrow">
      <section class="rj-404">
        <h1 class="rj-hero-title">This citation did not <em>resolve.</em></h1>
        <p class="rj-hero-lead">The page or ledger path you requested is not in the current issue of Misty Step Science Journal.</p>
        <div class="rj-btn-row">
          <a class="rj-pill" href="/">Return to Journal</a>
          <a class="rj-pill rj-pill-secondary" href="/radar">Open RADAR</a>
          <a class="rj-pill rj-pill-secondary rj-pill-mono" href="/llms.txt">Inspect llms.txt</a>
        </div>
      </section>
    </div>
  `
  return renderPage({
    title: 'Not Found',
    description: 'Page not found on Misty Step Science Journal.',
    canonicalPath: '/404',
    activeNav: '',
    bodyHtml,
    pageKind: 'not-found',
  })
}
