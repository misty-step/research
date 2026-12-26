function safeScore(scoreFn, input) {
  try {
    const score = scoreFn(input)
    if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 1) {
      return null
    }
    return score
  } catch {
    return null
  }
}

function safeDiv(numerator, denominator) {
  return denominator === 0 ? 0 : numerator / denominator
}

function computeConfusion(rows, threshold) {
  let tp = 0
  let fp = 0
  let tn = 0
  let fn = 0
  for (const r of rows) {
    if (r.score === null) continue
    const pred = r.score >= threshold
    const label = Boolean(r.label)
    if (pred && label) tp += 1
    else if (pred && !label) fp += 1
    else if (!pred && !label) tn += 1
    else fn += 1
  }
  return { tp, fp, tn, fn }
}

function computeF1(tp, fp, fn) {
  return safeDiv(2 * tp, 2 * tp + fp + fn)
}

export function evaluateClassifier({ dataset = [], scoreFn, plantedFaults = [] }) {
  if (!Array.isArray(dataset)) {
    throw new TypeError('dataset must be an array')
  }
  if (typeof scoreFn !== 'function') {
    throw new TypeError('scoreFn must be a function')
  }
  if (!Array.isArray(plantedFaults)) {
    throw new TypeError('plantedFaults must be an array')
  }

  const valRows = []
  const trainRows = []
  const testRows = []

  for (const row of dataset) {
    const scored = {
      id: row.id,
      split: row.split,
      label: Boolean(row.label),
      score: safeScore(scoreFn, row.input),
    }
    if (row.split === 'val') {
      valRows.push(scored)
    } else if (row.split === 'train') {
      trainRows.push(scored)
    } else if (row.split === 'test') {
      testRows.push(scored)
    }
  }

  const tuningRows = valRows.length > 0 ? valRows : trainRows
  let threshold = 0.5
  let bestF1 = -1

  if (tuningRows.length > 0) {
    for (let step = 1; step <= 9; step += 1) {
      const candidate = step / 10
      const { tp, fp, fn } = computeConfusion(tuningRows, candidate)
      const f1 = computeF1(tp, fp, fn)
      if (f1 > bestF1) {
        bestF1 = f1
        threshold = candidate
      }
    }
  }

  let faultsCaught = 0
  let faultsMissed = 0
  for (const fault of plantedFaults) {
    const score = safeScore(scoreFn, fault.input)
    if (score !== null && score >= threshold) {
      faultsCaught += 1
    } else {
      faultsMissed += 1
    }
  }

  const testTotal = testRows.length
  let testScored = 0
  for (const r of testRows) {
    if (r.score !== null) testScored += 1
  }
  const failedCount = testTotal - testScored

  const { tp, fp, tn, fn } = computeConfusion(testRows, threshold)
  const precision = safeDiv(tp, tp + fp)
  const recall = safeDiv(tp, tp + fn)
  const f1 = computeF1(tp, fp, fn)
  const accuracyOverAll = safeDiv(tp + tn, testTotal)

  return {
    threshold,
    calibration_ok: faultsMissed === 0,
    planted_total: plantedFaults.length,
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
  }
}
