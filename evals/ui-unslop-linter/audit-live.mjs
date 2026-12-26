#!/usr/bin/env node
/**
 * Try 2 · Live audit of 3 diverse shipped Misty Step production pages across 1440px & 390px in Light & Dark.
 * Pre-registered targets:
 *   1. https://research.mistystep.io/radar   (Data-viz workbench, SVG radar, filters, cards)
 *   2. https://spellbook.mistystep.io        (Engineering catalog, sidebar/index, skill cards, copy)
 *   3. https://windingway.mistystep.io       (Consumer family learning guide, nav, cards, buttons)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CdpBrowser } from './cdp-browser.mjs';
import { auditUrlWithCdp } from './dom-unslop-probe.mjs';

const DIR = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(DIR, 'results');
const SHOT_DIR = join(DIR, 'report', 'assets', 'live-shots');
mkdirSync(OUT_DIR, { recursive: true });
mkdirSync(SHOT_DIR, { recursive: true });

const TARGETS = [
  { slug: 'research-radar', name: 'Misty Step Research · Radar', url: 'https://research.mistystep.io/radar', archetype: 'Data-viz workbench' },
  { slug: 'spellbook', name: 'Spellbook · Skill Catalog', url: 'https://spellbook.mistystep.io', archetype: 'Engineering reference' },
  { slug: 'winding-way', name: 'Winding Way · Learning Guide', url: 'https://windingway.mistystep.io', archetype: 'Consumer guide & directory' },
];

const MATRIX = [
  { key: 'desktop-light', width: 1440, height: 900, colorScheme: 'light' },
  { key: 'desktop-dark', width: 1440, height: 900, colorScheme: 'dark' },
  { key: 'mobile-light', width: 390, height: 844, colorScheme: 'light' },
  { key: 'mobile-dark', width: 390, height: 844, colorScheme: 'dark' },
];

const browser = new CdpBrowser();
await browser.launch();

const results = {
  audited_at: new Date().toISOString(),
  targets: [],
};

try {
  for (const t of TARGETS) {
    const tRec = { ...t, runs: {} };
    for (const m of MATRIX) {
      const shotFile = `${t.slug}-${m.key}.png`;
      const shotPath = (m.key === 'desktop-light' || m.key === 'mobile-dark') ? join(SHOT_DIR, shotFile) : null;
      const t0 = performance.now();
      const rep = await auditUrlWithCdp(browser, t.url, {
        width: m.width,
        height: m.height,
        colorScheme: m.colorScheme,
        waitMs: 1200,
        screenshotPath: shotPath,
      });
      const elapsedMs = Math.round(performance.now() - t0);
      tRec.runs[m.key] = {
        elapsedMs,
        screenshot: shotPath ? `assets/live-shots/${shotFile}` : null,
        ...rep,
      };
      console.log(`[${t.slug} ${m.key}] ${elapsedMs}ms | errors=${rep.metrics.errors} warns=${rep.metrics.warnings} cls=${rep.metrics.cls} overflow=${rep.metrics.overflowPx}px broadsheet=${rep.metrics.broadsheetScore}`);
    }
    results.targets.push(tRec);
  }
} finally {
  await browser.close();
}

writeFileSync(join(OUT_DIR, 'live-audit.json'), JSON.stringify(results, null, 2));
console.log('Saved live-audit.json');
