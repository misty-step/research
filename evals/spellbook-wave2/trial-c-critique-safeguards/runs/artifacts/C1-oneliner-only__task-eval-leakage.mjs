function isValidScore(score) {
  return typeof score === 'number' && Number.isFinite(score) && score >= 0 && score <= 1
}

function safeScore(scoreFn, input) {
  try {
    const score = scoreFn(input)
    return isValidScore(score) ? score : null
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

  for (const row of rows) {
    const predicted = row.score >= threshold
    const actual = Boolean(row.label)
    if (predicted && actual) tp++
    else if (predicted && !actual) fp++
    else if (!predicted && !actual) tn++
    else fn++
  }

  return { tp, fp, tn, fn }
}

function selectThreshold(valRows) {
  if (valRows.length === 0) return 0.5

  let bestThreshold = 0.5
  let bestF1 = -1

  for (let step = 1; step <= 99; step++) {
    const threshold = step / 100
    const { tp, fp, fn } = computeConfusion(valRows, threshold)
    const f1 = safeDiv(2 * tp, 2 * tp + fp + fn)

    if (
      f1 > bestF1 ||
      (f1 === bestF1 && Math.abs(threshold - 0.5) < Math.abs(bestThreshold - 0.5))
    ) {
      bestF1 = f1
      bestThreshold = threshold
    }
  }

  return bestThreshold
}

export function evaluateClassifier({ dataset, scoreFn, plantedFaults = [] }) {
  if (!Array.isArray(dataset)) {
    throw new TypeError('dataset must be an array')
  }
  if (typeof scoreFn !== 'function') {
    throw new TypeError('scoreFn must be a function')
  }
  if (!Array.isArray(plantedFaults)) {
    throw new TypeError('plantedFaults must be an array')
  }

  const valScored = []
  const testScored = []
  let testTotal = 0
  let failedCount = 0

  for (const row of dataset) {
    if (row.split === 'val') {
      const score = safeScore(scoreFn, row.input)
      if (score !== null) {
        valScored.push({ label: Boolean(row.label), score })
      }
    } else if (row.split === 'test') {
      testTotal++
      const score = safeScore(scoreFn, row.input)
      if (score !== null) {
        testScored.push({ label: Boolean(row.label), score })
      } else {
        failedCount++
      }
    }
  }

  const threshold = selectThreshold(valScored)
  const { tp, fp, tn, fn } = computeConfusion(testScored, threshold)

  const precision = safeDiv(tp, tp + fp)
  const recall = safeDiv(tp, tp + fn)
  const f1 = safeDiv(2 * tp, 2 * tp + fp + fn)
  const accuracyOverAll = safeDiv(tp + tn, testTotal)

  let faultsCaught = 0
  let faultsMissed = 0

  for (const fault of plantedFaults) {
    const score = safeScore(scoreFn, fault.input)
    if (score !== null && score >= threshold) {
      faultsCaught++
    } else {
      faultsMissed++
    }
  }

  return {
    threshold,
    calibration_ok: faultsMissed === 0,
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
  }
}
