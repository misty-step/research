import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { binaryMetrics, fitBestTau, fitBands, evaluateBands, round4 } from '../lib/metrics.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ds = JSON.parse(fs.readFileSync(path.join(__dirname, 'dataset.json'), 'utf8'));

function heuristicMetrics(splitItems) {
  const rows = splitItems.map((it) => {
    const s = it.stats;
    const p = Math.min(
      1,
      (s.net_loc > 90 ? 0.55 : 0) +
      (s.max_prior_churn_14d >= 12 && s.net_loc > 0 ? 0.35 : 0) +
      (s.code_add > 120 && s.code_del < 15 ? 0.35 : 0),
    );
    return { y: it.is_smell ? 1 : 0, p };
  });
  return binaryMetrics(rows, 0.5);
}

const bySplit = {
  train: ds.items.filter((i) => i.split === 'train'),
  val: ds.items.filter((i) => i.split === 'val'),
  test: ds.items.filter((i) => i.split === 'test'),
};

const heuristic = {
  train: heuristicMetrics(bySplit.train),
  val: heuristicMetrics(bySplit.val),
  test: heuristicMetrics(bySplit.test),
};

const iterations = [];
for (const iter of [1, 2, 3]) {
  const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'results', `iter${iter}.json`), 'utf8'));
  const getRecs = (sp) => bySplit[sp].map((it) => data.records[it.id]);
  const toBinary = (recs) => recs.map((r) => ({ y: r.is_smell ? 1 : 0, p: r.p_smell }));
  const toGood = (recs) => recs.map((r) => ({ good: !r.is_smell, p_good: r.p_good }));

  const valRecs = getRecs('val');
  const testRecs = getRecs('test');
  const trainRecs = getRecs('train');
  const allRecs = [...trainRecs, ...valRecs, ...testRecs];

  const valFitTau = fitBestTau(toBinary(valRecs));
  const valBands = fitBands(toGood(valRecs), { maxFalseFailRate: 0.10, maxAutoPassMissRate: 0.20 });
  const testAtValTau = binaryMetrics(toBinary(testRecs), valFitTau.tau);
  const testAt050 = binaryMetrics(toBinary(testRecs), 0.5);
  const testBands = evaluateBands(toGood(testRecs), valBands.fail_threshold, valBands.pass_threshold);

  const totalCost = allRecs.reduce((s, r) => s + (r.cost_usd || 0), 0);
  const avgCost1k = (totalCost / allRecs.length) * 1000;
  const latencies = allRecs.map((r) => r.latency_ms).sort((a, b) => a - b);
  const medianMs = latencies[Math.floor(latencies.length / 2)];
  const avgInputTokens = Math.round(allRecs.reduce((s, r) => s + (r.input_tokens || 0), 0) / allRecs.length);

  iterations.push({
    iter,
    name: iter === 1 ? 'Iter 1 · Raw Diff + Single Question'
      : iter === 2 ? 'Iter 2 · Git Metadata + Rubric Anchors'
      : 'Iter 3 · 3-Facet Decomposed Truth Table + Diff Cues',
    model: data.model,
    served_model: allRecs[0]?.served_model || null,
    total_calls: allRecs.length,
    total_cost_usd: round4(totalCost),
    cost_per_1k_usd: round4(avgCost1k),
    median_latency_ms: medianMs,
    avg_input_tokens: avgInputTokens,
    train_at_050: binaryMetrics(toBinary(trainRecs), 0.5),
    val_at_050: binaryMetrics(toBinary(valRecs), 0.5),
    val_fitted_tau: valFitTau,
    test_at_050: testAt050,
    test_at_val_tau: testAtValTau,
    val_bands: valBands,
    test_bands: testBands,
    test_misses: testRecs
      .filter((r) => (r.p_smell >= valFitTau.tau) !== r.is_smell)
      .map((r) => ({ hash: r.hash, label: r.label, subtype: r.subtype, p_smell: r.p_smell, p_good: r.p_good, probs: r.probs })),
  });
}

const summary = {
  battery: 'post-merge-diff-smell',
  model: 'liquid/d1.3-ultra',
  dataset: ds.dataset,
  counts: ds.counts,
  heuristic_baseline: heuristic,
  iterations,
  winner: iterations[2],
};

fs.writeFileSync(path.join(__dirname, 'results', 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
console.log('=== BATTERY #1 SUMMARY ===');
console.log('Heuristic baseline (test):', JSON.stringify(heuristic.test));
for (const it of iterations) {
  console.log(`\n${it.name}:`);
  console.log(`  Cost/1k: $${it.cost_per_1k_usd} | Median: ${it.median_latency_ms}ms | Avg InTok: ${it.avg_input_tokens}`);
  console.log(`  VAL  @0.50: F1=${it.val_at_050.f1} P=${it.val_at_050.precision} R=${it.val_at_050.recall} κ=${it.val_at_050.kappa} AUROC=${it.val_at_050.auroc} Brier=${it.val_at_050.brier}`);
  console.log(`  VAL  @τ=${it.val_fitted_tau.tau}: F1=${it.val_fitted_tau.f1} P=${it.val_fitted_tau.precision} R=${it.val_fitted_tau.recall} κ=${it.val_fitted_tau.kappa}`);
  console.log(`  TEST @0.50: F1=${it.test_at_050.f1} P=${it.test_at_050.precision} R=${it.test_at_050.recall} κ=${it.test_at_050.kappa} AUROC=${it.test_at_050.auroc} Brier=${it.test_at_050.brier}`);
  console.log(`  TEST @val_τ=${it.val_fitted_tau.tau}: F1=${it.test_at_val_tau.f1} P=${it.test_at_val_tau.precision} R=${it.test_at_val_tau.recall} κ=${it.test_at_val_tau.kappa}`);
  console.log(`  BANDS (p_good <= ${it.val_bands.fail_threshold} FAIL | >= ${it.val_bands.pass_threshold} PASS) on TEST: coverage=${it.test_bands.coverage}, auto_fail_P=${it.test_bands.auto_fail.precision} (${it.test_bands.counts.failBad}/${it.test_bands.auto_fail.total}, FP=${it.test_bands.counts.failGood}), auto_pass_miss=${it.test_bands.auto_pass.miss_rate} (${it.test_bands.counts.passBad}/${it.test_bands.auto_pass.total}), escalated=${it.test_bands.escalated}`);
  if (it.iter === 3) console.log('  Test misses (Iter 3):', JSON.stringify(it.test_misses));
}
