import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { binaryMetrics, fitBestTau, fitBands, evaluateBands, round4 } from '../lib/metrics.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ds = JSON.parse(fs.readFileSync(path.join(__dirname, 'dataset.json'), 'utf8'));

const bySplit = {
  train: ds.items.filter((i) => i.split === 'train'),
  val: ds.items.filter((i) => i.split === 'val'),
  test: ds.items.filter((i) => i.split === 'test'),
};

const DIMS = [
  { key: 'readable_above_fold_mobile', polarity: 1, label: 'Readable Above Fold' },
  { key: 'newspaper_or_slop_tell', polarity: -1, label: 'No Newspaper / Slop' },
  { key: 'matches_project_aesthetic', polarity: 1, label: 'Matches Project Aesthetic' },
];

const iterations = [];
for (const iter of [1, 2, 3]) {
  const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'results', `iter${iter}.json`), 'utf8'));
  const getRecs = (sp) => bySplit[sp].map((it) => data.records[it.id]);
  const trainRecs = getRecs('train');
  const valRecs = getRecs('val');
  const testRecs = getRecs('test');
  const allRecs = [...trainRecs, ...valRecs, ...testRecs];

  const dimStats = {};
  for (const d of DIMS) {
    const mkRows = (recs) => recs.map((r) => ({ y: r.labels[d.key] ? 1 : 0, p: r.dims[d.key] }));
    const mkGood = (recs) => recs.map((r) => ({
      good: d.polarity === 1 ? Boolean(r.labels[d.key]) : !r.labels[d.key],
      p_good: d.polarity === 1 ? r.dims[d.key] : round4(1 - r.dims[d.key]),
    }));
    const valM05 = binaryMetrics(mkRows(valRecs), 0.5);
    const valTau = fitBestTau(mkRows(valRecs));
    const testM05 = binaryMetrics(mkRows(testRecs), 0.5);
    const testAtValTau = binaryMetrics(mkRows(testRecs), valTau.tau);
    const valBands = fitBands(mkGood(valRecs), { maxFalseFailRate: 0.10, maxAutoPassMissRate: 0.15 });
    const testBands = evaluateBands(mkGood(testRecs), valBands.fail_threshold, valBands.pass_threshold);

    dimStats[d.key] = {
      polarity: d.polarity,
      val_at_050: valM05,
      val_fitted_tau: valTau,
      test_at_050: testM05,
      test_at_val_tau: testAtValTau,
      val_bands: valBands,
      test_bands: testBands,
    };
  }

  // Overall Pre-Stage Gate (stage_pass = readable && !newspaper_or_slop && matches_aesthetic)
  const mkStageGood = (recs) => recs.map((r) => ({ good: Boolean(r.stage_pass), p_good: r.p_stage_ready }));
  const mkStageBin = (recs) => recs.map((r) => ({ y: r.stage_pass ? 1 : 0, p: r.p_stage_ready }));
  const stageValTau = fitBestTau(mkStageBin(valRecs));
  const stageValBands = fitBands(mkStageGood(valRecs), { maxFalseFailRate: 0.10, maxAutoPassMissRate: 0.15 });
  const stageTestBands = evaluateBands(mkStageGood(testRecs), stageValBands.fail_threshold, stageValBands.pass_threshold);
  const stageTest05 = binaryMetrics(mkStageBin(testRecs), 0.5);
  const stageTestValTau = binaryMetrics(mkStageBin(testRecs), stageValTau.tau);

  // Mobile-only subset metrics on test for readable_above_fold_mobile
  const mobileTest = testRecs.filter((r) => r.viewport === 'mobile');
  const mobileReadTest = binaryMetrics(
    mobileTest.map((r) => ({ y: r.labels.readable_above_fold_mobile ? 1 : 0, p: r.dims.readable_above_fold_mobile })),
    0.5,
  );

  const totalCost = allRecs.reduce((s, r) => s + (r.cost_usd || 0), 0);
  const avgCost1k = (totalCost / allRecs.length) * 1000;
  const latencies = allRecs.map((r) => r.latency_ms).sort((a, b) => a - b);
  const medianMs = latencies[Math.floor(latencies.length / 2)];

  iterations.push({
    iter,
    name: iter === 1 ? 'Iter 1 · Zero-Shot 3-Question Visual Probe'
      : iter === 2 ? 'Iter 2 · Phaedrus Taste Anchors + Project Context'
      : 'Iter 3 · Per-Viewport Framing + Split Broadsheet/Slop Truth Table',
    model: data.model,
    served_model: allRecs[0]?.served_model || null,
    total_calls: allRecs.length,
    total_cost_usd: round4(totalCost),
    cost_per_1k_usd: round4(avgCost1k),
    median_latency_ms: medianMs,
    dimensions: dimStats,
    mobile_only_readable_test_at_050: mobileReadTest,
    stage_gate: {
      val_at_050: binaryMetrics(mkStageBin(valRecs), 0.5),
      val_fitted_tau: stageValTau,
      test_at_050: stageTest05,
      test_at_val_tau: stageTestValTau,
      val_bands: stageValBands,
      test_bands: stageTestBands,
    },
  });
}

const summary = {
  battery: 'pre-stage-eyes',
  model: 'google/gemini-decision-2',
  dataset: ds.dataset,
  counts: ds.counts,
  iterations,
  winner: iterations[2],
};
fs.writeFileSync(path.join(__dirname, 'results', 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
console.log('=== BATTERY #2 SUMMARY ===');
for (const it of iterations) {
  console.log(`\n${it.name} ($${it.cost_per_1k_usd}/1k, median ${it.median_latency_ms}ms):`);
  for (const d of DIMS) {
    const s = it.dimensions[d.key];
    console.log(`  ${d.key.padEnd(28)} VAL@0.5 F1=${s.val_at_050.f1} κ=${s.val_at_050.kappa} AUC=${s.val_at_050.auroc} | TEST@0.5 F1=${s.test_at_050.f1} P=${s.test_at_050.precision} R=${s.test_at_050.recall} κ=${s.test_at_050.kappa} AUC=${s.test_at_050.auroc} Brier=${s.test_at_050.brier}`);
  }
  const sg = it.stage_gate;
  console.log(`  STAGE GATE (p_ready <= ${sg.val_bands.fail_threshold} BOUNCE | >= ${sg.val_bands.pass_threshold} PASS) on TEST: F1@0.5=${sg.test_at_050.f1} κ=${sg.test_at_050.kappa} AUC=${sg.test_at_050.auroc} | coverage=${sg.test_bands.coverage}, caught_or_esc_bad=${sg.test_bands.caught_or_escalated_bad_rate}, false_bounce_good=${sg.test_bands.false_bounce_good_rate} (${sg.test_bands.counts.failGood}/${sg.test_bands.counts.passGood + sg.test_bands.counts.failGood + sg.test_bands.counts.escGood})`);
}
