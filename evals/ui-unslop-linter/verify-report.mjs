#!/usr/bin/env node
/**
 * Try 3 · Dogfood self-lint & 4-state Chrome visual verification of report/index.html
 * Checks 1440x900 Light, 1440x900 Dark, 390x844 Light, 390x844 Dark:
 *  - 0 deterministic errors across all 18 rules
 *  - 0/100 newspaper broadsheet score
 *  - 0px horizontal overflow
 *  - CLS <= 0.01
 *  - 0 console/page/4xx errors
 *  - Saves 4 PNG proofs to /tmp/unslop-report-proofs/ for direct read_file visual inspection.
 */
import http from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { CdpBrowser } from './cdp-browser.mjs';
import { auditUrlWithCdp } from './dom-unslop-probe.mjs';

const DIR = dirname(fileURLToPath(import.meta.url));
const REPORT_DIR = join(DIR, 'report');
const PROOF_DIR = '/tmp/unslop-report-proofs';
mkdirSync(PROOF_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
};

function startStaticServer() {
  const srv = http.createServer((req, res) => {
    const clean = (req.url || '/').split('?')[0];
    const rel = clean === '/' ? 'index.html' : clean.replace(/^\/+/, '');
    const full = resolve(REPORT_DIR, rel);
    if (!full.startsWith(REPORT_DIR) || !existsSync(full) || statSync(full).isDirectory()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'content-type': MIME[extname(full)] || 'application/octet-stream' });
    res.end(readFileSync(full));
  });
  return new Promise((resolvePromise) => srv.listen(0, '127.0.0.1', () => resolvePromise(srv)));
}

const srv = await startStaticServer();
const baseUrl = `http://127.0.0.1:${srv.address().port}/`;
const browser = new CdpBrowser();
await browser.launch();

const MATRIX = [
  { key: '1440-light', width: 1440, height: 900, colorScheme: 'light' },
  { key: '1440-dark', width: 1440, height: 900, colorScheme: 'dark' },
  { key: '390-light', width: 390, height: 844, colorScheme: 'light' },
  { key: '390-dark', width: 390, height: 844, colorScheme: 'dark' },
];

const reportSummary = {};
try {
  for (const m of MATRIX) {
    const shot = join(PROOF_DIR, `report-${m.key}.png`);
    const res = await auditUrlWithCdp(browser, baseUrl, {
      width: m.width,
      height: m.height,
      colorScheme: m.colorScheme,
      waitMs: 500,
      screenshotPath: shot,
    });
    reportSummary[m.key] = { metrics: res.metrics, findings: res.findings, runtime: res.runtime, screenshot: shot };
    console.log(`[self-lint ${m.key}] err=${res.metrics.errors} warn=${res.metrics.warnings} cls=${res.metrics.cls} ovf=${res.metrics.overflowPx}px broadsheet=${res.metrics.broadsheetScore} consoleErr=${res.runtime.consoleErrors.length} netErr=${res.runtime.failedRequests.length}`);
    if (res.findings.length > 0) console.log('  findings:', JSON.stringify(res.findings));
    assert.equal(res.metrics.errors, 0, `${m.key} had self-lint errors: ${JSON.stringify(res.findings)}`);
    assert.equal(res.metrics.overflowPx, 0, `${m.key} horizontal overflow`);
    assert.equal(res.metrics.broadsheetScore, 0, `${m.key} broadsheet score != 0`);
    assert.ok(res.metrics.cls <= 0.01, `${m.key} CLS ${res.metrics.cls} > 0.01`);
    assert.equal(res.runtime.consoleErrors.length, 0, `${m.key} console errors: ${res.runtime.consoleErrors}`);
    assert.equal(res.runtime.pageErrors.length, 0, `${m.key} page errors: ${res.runtime.pageErrors}`);
    assert.equal(res.runtime.failedRequests.length, 0, `${m.key} failed requests: ${res.runtime.failedRequests}`);
  }
  writeFileSync(join(DIR, 'results', 'self-lint.json'), JSON.stringify(reportSummary, null, 2));
  console.log('ALL 4 REPORT STATES PASSED SELF-LINT GATE!');
} finally {
  await browser.close();
  srv.close();
}
