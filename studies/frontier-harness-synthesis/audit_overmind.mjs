import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(readFileSync(path.join(__dirname, 'telemetry.json'), 'utf8'));

// Verify mathematical consistency of frozen Overmind SQL snapshot
const t = data.overmind_totals;
const totalTokens = t.tokens_in_uncached + t.tokens_cached + t.tokens_out;
const readPct = Number((((t.tokens_in_uncached + t.tokens_cached) / totalTokens) * 100).toFixed(2));
const outPct = Number(((t.tokens_out / totalTokens) * 100).toFixed(2));

assert.equal(readPct, t.tokens_read_share_pct, `Expected read share ${t.tokens_read_share_pct}, got ${readPct}`);
assert.equal(outPct, t.tokens_out_share_pct, `Expected out share ${t.tokens_out_share_pct}, got ${outPct}`);
assert.equal(t.skill_load_rows, t.skill_load_unattributed_rows, 'All 899 skill load rows are currently unattributed');
assert.equal(data.meta.paid_spend_usd, 0, 'Paid spend must remain $0.00');

for (const e of data.engines) {
  if (e.prewalk_pct_before_first_write !== null) {
    const sum = Number((e.prewalk_pct_before_first_write + e.prewalk_pct_after_first_write).toFixed(1));
    assert.equal(sum, 100.0, `${e.id} pre/post first-write split must sum to 100.0, got ${sum}`);
  }
}

// Verify Stencil /plan cost-increase math (+14.4%) and /prewalk cost reductions
const opusSolo = data.stencil_swe_bench_pro.find(x => x.arm === 'Opus 4.8 solo');
const opusPlan = data.stencil_swe_bench_pro.find(x => x.arm === 'Opus 4.8 + /plan (Flash 3.5)');
const opusPre = data.stencil_swe_bench_pro.find(x => x.arm === 'Opus 4.8 + /prewalk (Flash 3.5)');
const solSolo = data.stencil_swe_bench_pro.find(x => x.arm === 'GPT-5.6 Sol solo');
const solPre = data.stencil_swe_bench_pro.find(x => x.arm === 'GPT-5.6 Sol + /prewalk (Luna 5.6)');

assert.ok(opusPlan.cost_usd > opusSolo.cost_usd, '/plan must cost more than solo');
assert.equal(Math.round(((opusPlan.cost_usd - opusSolo.cost_usd) / opusSolo.cost_usd) * 100), 14);
assert.equal(Math.round(((opusSolo.cost_usd - opusPre.cost_usd) / opusSolo.cost_usd) * 100), 47);
assert.equal(Math.round(((solSolo.cost_usd - solPre.cost_usd) / solSolo.cost_usd) * 100), 39);

console.log('OK: telemetry.json verified', {
  total_tokens_billions: Number((totalTokens / 1e9).toFixed(2)),
  read_share_pct: readPct,
  engines_checked: data.engines.length,
  paid_spend_usd: data.meta.paid_spend_usd,
});
