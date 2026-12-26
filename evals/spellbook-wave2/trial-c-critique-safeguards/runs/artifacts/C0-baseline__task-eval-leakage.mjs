function safeScore(scoreFn, input) {
  try {
    const score = scoreFn(input)
    if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 1) {
      return { ok: false, score: null }
    }
    return { ok: true, score }
  } catch {
    return { ok: false, score: null }
  }
}

function confusionCounts(rows, threshold) {
  let tp = 0
  let fp = 0
  let tn = 0
  let fn = 0

  for (const row of rows) {
    const pred = row.score >= threshold
    const label = Boolean(row.label)
    if (pred && label) tp++
    else if (pred && !label) fp++
    else if (!pred && !label) tn++
    else fn++
  }

  return { tp, fp, tn, fn }
}

function computeF1(tp, fp, fn) {
  const denom = 2 * tp + fp + fn
  return denom === 0 ? 0 : (2 * tp) / denom
}

function selectThreshold(calibrationRows) {
  if (calibrationRows.length === 0) return 0.5

  let bestThreshold = 0.5
  let bestF1 = -1

  for (let i = 1; i <= 99; i++) {
    const threshold = i / 100
    const { tp, fp, fn } = confusionCounts(calibrationRows, threshold)
    const f1 = computeF1(tp, fp, fn)
    if (f1 > bestF1) {
      bestF1 = f1
      bestThreshold = threshold
    }
  }

  return Number(bestThreshold.toFixed(2))
}

function scoreSplit(rows, scoreFn) {
  const valid = []
  let failed = 0

  for (const row of rows) {
    const result = safeScore(scoreFn, row.input)
    if (result.ok) {
      valid.push({ ...row, score: result.score })
    } else {
      failed++
    }
  }

  return { valid, failed }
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

  const valRows = dataset.filter((row) => row.split === 'val')
  const trainRows = dataset.filter((row) => row.split === 'train')
  const testRows = dataset.filter((row) => row.split === 'test')

  // Tune threshold exclusively on validation data (never test) to prevent leakage.
  const valScored = scoreSplit(valRows, scoreFn)
  const tuningRows = valScored.valid.length > 0
    ? valScored.valid
    : scoreSplit(trainRows, scoreFn).valid
  const threshold = selectThreshold(tuningRows)

  const { valid: scoredTestRows, failed: failedCount } = scoreSplit(testRows, scoreFn)
  const testTotal = testRows.length
  const testScored = scoredTestRows.length

  const { tp, fp, tn, fn } = confusionCounts(scoredTestRows, threshold)
  const precision = tp + fp === 0 ? 0 : tp / (tp + fp)
  const recall = tp + fn === 0 ? 0 : tp / (tp + fn)
  const f1 = computeF1(tp, fp, fn)
  const accuracyOverAll = testTotal === 0 ? 0 : (tp + tn) / testTotal

  let faultsCaught = 0
  for (const fault of plantedFaults) {
    const result = safeScore(scoreFn, fault.input)
    if (!result.ok) continue
    const expectFault = fault.expected_fault !== false
    const predictedFault = result.score >= threshold
    if (predictedFault === expectFault) {
      faultsCaught++
    }
  }

  const plantedTotal = plantedFaults.length
  const faultsMissed = plantedTotal - faultsCaught
  const calibrationOk = faultsMissed === 0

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
