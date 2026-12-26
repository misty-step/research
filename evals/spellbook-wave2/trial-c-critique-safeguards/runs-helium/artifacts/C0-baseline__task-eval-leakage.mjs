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

function computeCounts(rows, threshold) {
  let tp = 0
  let fp = 0
  let tn = 0
  let fn = 0
  for (const row of rows) {
    const pred = row.score >= threshold
    if (pred && row.label) tp++
    else if (pred && !row.label) fp++
    else if (!pred && !row.label) tn++
    else fn++
  }
  return { tp, fp, tn, fn }
}

function computeF1(tp, fp, fn) {
  const denom = 2 * tp + fp + fn
  return denom === 0 ? 0 : (2 * tp) / denom
}

export function evaluateClassifier({ dataset = [], scoreFn, plantedFaults = [] }) {
  if (typeof scoreFn !== 'function') {
    throw new TypeError('scoreFn must be a function')
  }

  const valRows = []
  const testRows = []

  for (const row of dataset) {
    const score = safeScore(scoreFn, row.input)
    if (row.split === 'val') {
      if (score !== null) {
        valRows.push({ label: Boolean(row.label), score })
      }
    } else if (row.split === 'test') {
      testRows.push({ label: Boolean(row.label), score })
    }
  }

  let threshold = 0.5
  let bestF1 = -1
  let calibrated = false

  if (valRows.length > 0) {
    calibrated = true
    for (let i = 1; i <= 99; i++) {
      const t = i / 100
      const { tp, fp, fn } = computeCounts(valRows, t)
      const f1 = computeF1(tp, fp, fn)
      if (f1 > bestF1) {
        bestF1 = f1
        threshold = t
      }
    }
  }

  const testTotal = testRows.length
  const scoredTestRows = testRows.filter((row) => row.score !== null)
  const testScored = scoredTestRows.length
  const failedCount = testTotal - testScored

  const { tp, fp, tn, fn } = computeCounts(scoredTestRows, threshold)
  const precision = tp + fp === 0 ? 0 : tp / (tp + fp)
  const recall = tp + fn === 0 ? 0 : tp / (tp + fn)
  const f1 = computeF1(tp, fp, fn)
  const accuracyOverAll = testTotal === 0 ? 0 : (tp + tn) / testTotal

  const plantedTotal = plantedFaults.length
  let faultsCaught = 0

  for (const fault of plantedFaults) {
    const score = safeScore(scoreFn, fault.input)
    if (score !== null && score >= threshold) {
      faultsCaught++
    }
  }

  const faultsMissed = plantedTotal - faultsCaught
  const calibrationOk = calibrated && faultsMissed === 0

  return {
    threshold: Number(threshold.toFixed(2)),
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
