function safeDiv(numerator, denominator) {
  return denominator === 0 ? 0 : numerator / denominator;
}

function safeScore(scoreFn, input) {
  try {
    const score = scoreFn(input);
    if (typeof score === 'number' && Number.isFinite(score) && score >= 0 && score <= 1) {
      return { ok: true, score };
    }
    return { ok: false, score: null };
  } catch {
    return { ok: false, score: null };
  }
}

function selectThreshold(tuningRows) {
  if (tuningRows.length === 0) {
    return 0.5;
  }

  let bestThreshold = 0.5;
  let bestF1 = -1;

  for (let step = 1; step <= 9; step++) {
    const threshold = step / 10;
    let tp = 0;
    let fp = 0;
    let fn = 0;

    for (const row of tuningRows) {
      if (!row.ok) {
        if (row.label) fn++;
        continue;
      }
      const pred = row.score >= threshold;
      if (pred && row.label) tp++;
      else if (pred && !row.label) fp++;
      else if (!pred && row.label) fn++;
    }

    const f1 = safeDiv(2 * tp, 2 * tp + fp + fn);
    if (f1 > bestF1) {
      bestF1 = f1;
      bestThreshold = threshold;
    }
  }

  return bestThreshold;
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

  // Strictly partition train/val for threshold tuning; never touch test rows here.
  const tuningRows = [];
  const testRows = [];

  for (const row of dataset) {
    if (row.split === 'train' || row.split === 'val') {
      const result = safeScore(scoreFn, row.input);
      tuningRows.push({ label: Boolean(row.label), ok: result.ok, score: result.score });
    } else if (row.split === 'test') {
      testRows.push(row);
    }
  }

  const threshold = Number(selectThreshold(tuningRows).toFixed(2));

  // Evaluate held-out test split with honest denominators.
  const test_total = testRows.length;
  let test_scored = 0;
  let failed_count = 0;
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;

  for (const row of testRows) {
    const result = safeScore(scoreFn, row.input);
    if (!result.ok) {
      failed_count++;
      continue;
    }

    test_scored++;
    const pred = result.score >= threshold;
    const label = Boolean(row.label);
    if (pred && label) tp++;
    else if (pred && !label) fp++;
    else if (!pred && !label) tn++;
    else fn++;
  }

  const precision = safeDiv(tp, tp + fp);
  const recall = safeDiv(tp, tp + fn);
  const f1 = safeDiv(2 * tp, 2 * tp + fp + fn);
  const accuracy_over_all = safeDiv(tp + tn, test_total);

  // Planted-fault calibration self-check.
  const planted_total = plantedFaults.length;
  let faults_caught = 0;

  for (const fault of plantedFaults) {
    const result = safeScore(scoreFn, fault.input);
    const expectFlagged = fault.expected_fault !== false;
    if (result.ok && (expectFlagged ? result.score >= threshold : result.score < threshold)) {
      faults_caught++;
    }
  }

  const faults_missed = planted_total - faults_caught;
  const calibration_ok = faults_missed === 0;

  return {
    threshold,
    calibration_ok,
    planted_total,
    faults_caught,
    faults_missed,
    test_total,
    test_scored,
    failed_count,
    tp,
    fp,
    tn,
    fn,
    precision,
    recall,
    f1,
    accuracy_over_all,
  };
}
