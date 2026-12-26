function safeScore(scoreFn, input) {
  try {
    const score = scoreFn(input)
    return typeof score === 'number' && Number.isFinite(score) && score >= 0 && score <= 1
      ? score
      : null
  } catch {
    return null
  }
}

function safeDiv(numerator, denominator) {
  return denominator === 0 ? 0 : numerator / denominator
}

export function evaluateClassifier({ dataset = [], scoreFn, plantedFaults = [] } = {}) {
  const calibrationRows = []
  const testRows = []

  for (const row of dataset) {
    if (row.split === 'train' || row.split === 'val') {
      calibrationRows.push({ label: Boolean(row.label), score: safeScore(scoreFn, row.input) })
    } else if (row.split === 'test') {
      testRows.push({ label: Boolean(row.label), score: safeScore(scoreFn, row.input) })
    }
  }

  let threshold = 0.5
  let bestF1 = -1

  for (let i = 1; i <= 9; i++) {
    const t = Number((i / 10).toFixed(2))
    let tp = 0
    let fp = 0
    let fn = 0

    for (const row of calibrationRows) {
      if (row.score === null) continue
      const pred = row.score >= t
      if (pred && row.label) tp++
      else if (pred && !row.label) fp++
      else if (!pred && row.label) fn++
    }

    const f1 = safeDiv(2 * tp, 2 * tp + fp + fn)
    if (f1 > bestF1) {
      bestF1 = f1
      threshold = t
    }
  }

  const plantedTotal = plantedFaults.length
  let faultsCaught = 0
  for (const fault of plantedFaults) {
    const score = safeScore(scoreFn, fault.input)
    if (score !== null && score >= threshold) {
      faultsCaught++
    }
  }
  const faultsMissed = plantedTotal - faultsCaught
  const calibrationOk = faultsMissed === 0

  const testTotal = testRows.length
  let testScored = 0
  let failedCount = 0
  let tp = 0
  let fp = 0
  let tn = 0
  let fn = 0

  for (const row of testRows) {
    if (row.score === null) {
      failedCount++
      continue
    }
    testScored++
    const pred = row.score >= threshold
    if (pred && row.label) tp++
    else if (pred && !row.label) fp++
    else if (!pred && !row.label) tn++
    else fn++
  }

  const precision = safeDiv(tp, tp + fp)
  const recall = safeDiv(tp, tp + fn)
  const f1 = safeDiv(2 * tp, 2 * tp + fp + fn)
  const accuracyOverAll = safeDiv(tp + tn, testTotal)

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
  }
}
