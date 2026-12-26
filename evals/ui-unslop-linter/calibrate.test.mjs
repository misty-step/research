import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CdpBrowser } from './cdp-browser.mjs';
import { auditUrlWithCdp, RULE_META } from './dom-unslop-probe.mjs';

const DIR = dirname(fileURLToPath(import.meta.url));
const ALL_RULES = Object.keys(RULE_META);

function startFixtureServer() {
  const srv = http.createServer((req, res) => {
    const file = req.url === '/golden' ? 'clean-golden.html' : 'planted-bugs.html';
    const html = readFileSync(join(DIR, 'fixtures', file), 'utf8');
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(html);
  });
  return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve(srv)));
}

test('Try 1 · Calibration: 18/18 planted rules recalled & 0/18 golden false positives (Light & Dark)', async () => {
  const srv = await startFixtureServer();
  const port = srv.address().port;
  const browser = new CdpBrowser();
  await browser.launch();

  try {
    const planted = await auditUrlWithCdp(browser, `http://127.0.0.1:${port}/planted`, {
      width: 1440,
      height: 900,
      colorScheme: 'light',
      waitMs: 500,
    });
    const goldenLight = await auditUrlWithCdp(browser, `http://127.0.0.1:${port}/golden`, {
      width: 1440,
      height: 900,
      colorScheme: 'light',
      waitMs: 300,
    });
    const goldenDark = await auditUrlWithCdp(browser, `http://127.0.0.1:${port}/golden`, {
      width: 1440,
      height: 900,
      colorScheme: 'dark',
      waitMs: 300,
    });
    const goldenMobile = await auditUrlWithCdp(browser, `http://127.0.0.1:${port}/golden`, {
      width: 390,
      height: 844,
      colorScheme: 'dark',
      waitMs: 300,
    });

    const caughtRules = Object.keys(planted.byRule);
    const missedRules = ALL_RULES.filter((r) => !planted.byRule[r]);

    const receipt = {
      calibrated_at: new Date().toISOString(),
      total_rules: ALL_RULES.length,
      planted: {
        caught: caughtRules.length,
        missed: missedRules,
        recall: Number((caughtRules.length / ALL_RULES.length).toFixed(4)),
        metrics: planted.metrics,
        byRule: planted.byRule,
      },
      golden: {
        light_findings: goldenLight.findings,
        dark_findings: goldenDark.findings,
        mobile_dark_findings: goldenMobile.findings,
        total_false_positives: goldenLight.findings.length + goldenDark.findings.length + goldenMobile.findings.length,
        fpr: Number(((goldenLight.findings.length + goldenDark.findings.length + goldenMobile.findings.length) / (ALL_RULES.length * 3)).toFixed(4)),
      },
    };
    writeFileSync(join(DIR, 'results', 'calibration.json'), JSON.stringify(receipt, null, 2));

    console.log('CALIBRATION SUMMARY:', JSON.stringify({
      recall: `${caughtRules.length}/${ALL_RULES.length}`,
      missed: missedRules,
      goldenFP: receipt.golden.total_false_positives,
      clsPlanted: planted.metrics.cls,
      clsGolden: goldenLight.metrics.cls,
      broadsheetPlanted: planted.metrics.broadsheetScore,
      broadsheetGolden: goldenLight.metrics.broadsheetScore,
    }));

    assert.deepEqual(missedRules, [], `Missed planted rules: ${missedRules.join(', ')}`);
    assert.deepEqual(goldenLight.findings, [], `False positives on clean golden (light): ${JSON.stringify(goldenLight.findings)}`);
    assert.deepEqual(goldenDark.findings, [], `False positives on clean golden (dark): ${JSON.stringify(goldenDark.findings)}`);
    assert.deepEqual(goldenMobile.findings, [], `False positives on clean golden (390px dark): ${JSON.stringify(goldenMobile.findings)}`);
  } finally {
    await browser.close();
    srv.close();
  }
});
