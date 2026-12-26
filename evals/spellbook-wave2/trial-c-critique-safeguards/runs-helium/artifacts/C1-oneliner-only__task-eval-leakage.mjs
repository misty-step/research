function safeDiv(numerator, denominator) {
  return denominator === 0 ? 0 : numerator / denominator;
}

function safeScore(scoreFn, input) {
  try {
    const score = scoreFn(input);
    if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 1) {
      return { ok: false, score: null };
    }
    return { ok: true, score };
  } catch {
    return { ok: false, score: null };
  }
}

function confusionMatrix(rows, threshold) {
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;

  for (const row of rows) {
    const pred = row.score >= threshold;
    if (pred && row.label) tp += 1;
    else if (pred && !row.label) fp += 1;
    else if (!pred && !row.label) tn += 1;
    else fn += 1;
  }

  return { tp, fp, tn, fn };
}

function selectThreshold(valScored) {
  if (valScored.length === 0) {
    return 0.5;
  }

  let bestThreshold = 0.5;
  let bestF1 = -1;

  for (let i = 1; i <= 99; i += 1) {
    const t = i / 100;
    const { tp, fp, fn } = confusionMatrix(valScored, t);
    const f1 = safeDiv(2 * tp, 2 * tp + fp + fn);

    if (
      f1 > bestF1 ||
      (f1 === bestF1 && Math.abs(t - 0.5) < Math.abs(bestThreshold - 0.5))
    ) {
      bestF1 = f1;
      bestThreshold = t;
    }
  }

  return Number(bestThreshold.toFixed(2));
}

export function evaluateClassifier({ dataset, scoreFn, plantedFaults = [] }) {
  if (!Array.isArray(dataset)) {
    throw new TypeError('dataset must be an array');
  }
  if (typeof scoreFn !== 'function') {
    throw new TypeError('scoreFn must be a function');
  }
  if (!Array.isArray(plantedFaults)) {
    throw new TypeError('plantedFaults must be an array');
  }

  const valScored = [];
  const testScored = [];
  let testTotal = 0;
  let failedCount = 0;

  for (const row of dataset) {
    if (row.split === 'val') {
      const result = safeScore(scoreFn, row.input);
      if (result.ok) {
        valScored.push({ label: Boolean(row.label), score: result.score });
      }
    } else if (row.split === 'test') {
      testTotal += 1;
      const result = safeScore(scoreFn, row.input);
      if (result.ok) {
        testScored.push({ label: Boolean(row.label), score: result.score });
      } else {
        failedCount += 1;
      }
    }
  }

  const threshold = selectThreshold(valScored);

  let faultsCaught = 0;
  let faultsMissed = 0;
  for (const fault of plantedFaults) {
    const result = safeScore(scoreFn, fault.input);
    if (result.ok && result.score >= threshold) {
      faultsCaught += 1;
    } else {
      faultsMissed += 1;
    }
  }

  const { tp, fp, tn, fn } = confusionMatrix(testScored, threshold);
  const precision = safeDiv(tp, tp + fp);
  const recall = safeDiv(tp, tp + fn);
  const f1 = safeDiv(2 * tp, 2 * tp + fp + fn);
  const accuracyOverAll = safeDiv(tp + tn, testTotal);
  const calibrationOk = valScored.length > 0 && faultsMissed === 0;

  return {
    threshold,
    calibration_ok: calibrationOk,
    planted_total: plantedFaults.length,
    faults_caught: faultsCaught,
    faults_missed: faultsMissed,
    test_total: testTotal,
    test_scored: testScored.length,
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
