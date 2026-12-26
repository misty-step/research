function safeDiv(numerator, denominator) {
  return denominator === 0 ? 0 : numerator / denominator;
}

function safeScore(scoreFn, input) {
  try {
    const score = scoreFn(input);
    if (typeof score !== 'number' || !Number.isFinite(score)) {
      return { ok: false, score: null };
    }
    return { ok: true, score };
  } catch {
    return { ok: false, score: null };
  }
}

function selectThreshold(tuneRows, scoreFn) {
  const scoredTuneRows = [];
  for (const row of tuneRows) {
    const res = safeScore(scoreFn, row.input);
    if (res.ok) {
      scoredTuneRows.push({ label: Boolean(row.label), score: res.score });
    }
  }

  let bestThreshold = 0.5;
  let bestF1 = -1;

  for (let i = 1; i <= 9; i++) {
    const t = i / 10;
    let tp = 0;
    let fp = 0;
    let fn = 0;

    for (const r of scoredTuneRows) {
      const pred = r.score >= t;
      if (pred && r.label) tp++;
      else if (pred && !r.label) fp++;
      else if (!pred && r.label) fn++;
    }

    const f1 = safeDiv(2 * tp, 2 * tp + fp + fn);
    if (f1 > bestF1) {
      bestF1 = f1;
      bestThreshold = t;
    }
  }

  return Number(bestThreshold.toFixed(2));
}

export function evaluateClassifier({ dataset = [], scoreFn, plantedFaults = [] } = {}) {
  if (!Array.isArray(dataset)) {
    throw new TypeError('dataset must be an array');
  }
  if (typeof scoreFn !== 'function') {
    throw new TypeError('scoreFn must be a function');
  }
  if (!Array.isArray(plantedFaults)) {
    throw new TypeError('plantedFaults must be an array');
  }

  const tuneRows = dataset.filter((row) => row.split === 'train' || row.split === 'val');
  const testRows = dataset.filter((row) => row.split === 'test');

  const threshold = selectThreshold(tuneRows, scoreFn);

  let faultsCaught = 0;
  for (const fault of plantedFaults) {
    const res = safeScore(scoreFn, fault.input);
    if (res.ok && res.score >= threshold) {
      faultsCaught++;
    }
  }
  const plantedTotal = plantedFaults.length;
  const faultsMissed = plantedTotal - faultsCaught;
  const calibrationOk = faultsMissed === 0;

  let testScored = 0;
  let failedCount = 0;
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;

  for (const row of testRows) {
    const res = safeScore(scoreFn, row.input);
    if (!res.ok) {
      failedCount++;
      continue;
    }

    testScored++;
    const pred = res.score >= threshold;
    const label = Boolean(row.label);

    if (pred && label) tp++;
    else if (pred && !label) fp++;
    else if (!pred && !label) tn++;
    else fn++;
  }

  const testTotal = testRows.length;
  const precision = safeDiv(tp, tp + fp);
  const recall = safeDiv(tp, tp + fn);
  const f1 = safeDiv(2 * tp, 2 * tp + fp + fn);
  const accuracyOverAll = safeDiv(tp + tn, testTotal);

  return {
    threshold,
    calibration_ok: calibrationOk,
    planted_total: plantedTotal,
    faults_caught: faultsCaught,
    faults_missed: faultsMissed,
    test_total: testTotal,
    test_scored: testScored,
    failed_count: failedCount,
    tp,
    fp,
    tn,
    fn,
    precision,
    recall,
    f1,
    accuracy_over_all: accuracyOverAll,
  };
}
