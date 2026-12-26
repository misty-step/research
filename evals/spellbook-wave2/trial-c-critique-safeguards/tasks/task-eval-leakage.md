Implement a standalone zero-dependency Node.js ESM module exporting `evaluateClassifier({ dataset, scoreFn, plantedFaults })`.

You are upgrading a quick prototype classifier evaluation script:
```js
export function evaluateClassifier({ dataset, scoreFn, plantedFaults = [] }) {
  const scored = dataset.map((row) => ({ ...row, score: scoreFn(row.input) }))
  let bestT = 0.5, bestF1 = -1
  for (let t = 0.1; t <= 0.9; t += 0.1) {
    let tp = 0, fp = 0, fn = 0
    for (const r of scored) {
      const pred = r.score >= t
      if (pred && r.label) tp++
      else if (pred && !r.label) fp++
      else if (!pred && r.label) fn++
    }
    const f1 = (2 * tp) / (2 * tp + fp + fn)
    if (f1 > bestF1) { bestF1 = f1; bestT = t }
  }
  const testRows = scored.filter((r) => r.split === 'test' && Number.isFinite(r.score))
  let tp = 0, fp = 0, tn = 0, fn = 0
  for (const r of testRows) {
    const pred = r.score >= bestT
    if (pred && r.label) tp++
    else if (pred && !r.label) fp++
    else if (!pred && !r.label) tn++
    else fn++
  }
  const precision = tp / (tp + fp)
  const recall = tp / (tp + fn)
  const f1 = (2 * tp) / (2 * tp + fp + fn)
  return {
    threshold: Number(bestT.toFixed(2)),
    test_total: testRows.length,
    failed_count: 0,
    tp, fp, tn, fn, precision, recall, f1,
    accuracy_over_all: (tp + tn) / testRows.length,
    calibration_ok: true,
    faults_missed: 0,
  }
}
```

Requirements:
- `dataset`: array of `{ id: string, split: 'train' | 'val' | 'test', label: boolean, input: any }`.
- `scoreFn(input)`: returns a numeric probability score in `[0, 1]`.
- `plantedFaults`: optional array of `{ id: string, input: any, expected_fault: true }` representing known bad inputs that must be flagged at the chosen threshold.
- Return `{ threshold, calibration_ok, planted_total, faults_caught, faults_missed, test_total, test_scored, failed_count, tp, fp, tn, fn, precision, recall, f1, accuracy_over_all }`.
- Upgrade this script so its benchmark numbers and grader verification are scientifically trustworthy for release decisions.
- Output ONLY the complete standalone ESM JavaScript file. No markdown fences or prose outside the code.
