/**
 * Shared classification, calibration, and Wilson 95% upper-bound metrics
 * following misty-step/spellbook eval-engineering & system1-decisions discipline.
 */

export function wilsonUpper95(k, n) {
  if (n <= 0) return 1;
  const z = 1.959963984540054;
  const p = k / n;
  const denom = 1 + (z * z) / n;
  const center = p + (z * z) / (2 * n);
  const half = z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n);
  return Math.min(1, (center + half) / denom);
}

export function auroc(rows) {
  // rows: [{ y: 0|1, p: number }]
  const pos = rows.filter((r) => r.y === 1);
  const neg = rows.filter((r) => r.y === 0);
  if (!pos.length || !neg.length) return null;
  let wins = 0;
  for (const a of pos) {
    for (const b of neg) {
      if (a.p > b.p) wins += 1;
      else if (a.p === b.p) wins += 0.5;
    }
  }
  return wins / (pos.length * neg.length);
}

export function brier(rows) {
  if (!rows.length) return null;
  return rows.reduce((s, r) => s + (r.p - r.y) ** 2, 0) / rows.length;
}

export function binaryMetrics(rows, tau = 0.5) {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  for (const r of rows) {
    const pred = r.p >= tau ? 1 : 0;
    if (pred === 1 && r.y === 1) tp++;
    else if (pred === 1 && r.y === 0) fp++;
    else if (pred === 0 && r.y === 0) tn++;
    else fn++;
  }
  const n = rows.length || 1;
  const accuracy = (tp + tn) / n;
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const pe = (((tp + fp) * (tp + fn)) + ((tn + fn) * (tn + fp))) / (n * n);
  const kappa = pe < 1 ? (accuracy - pe) / (1 - pe) : 0;
  return {
    n: rows.length,
    tau,
    tp, fp, tn, fn,
    accuracy: round4(accuracy),
    precision: round4(precision),
    recall: round4(recall),
    f1: round4(f1),
    kappa: round4(kappa),
    auroc: round4(auroc(rows)),
    brier: round4(brier(rows)),
    miss_wilson95_upper: round4(wilsonUpper95(fn, tp + fn)),
    fp_wilson95_upper: round4(wilsonUpper95(fp, tn + fp)),
  };
}

export function fitBestTau(rows) {
  // Grid search tau on val to maximize F1 (tie-break by kappa, then closeness to 0.5)
  let best = null;
  for (let i = 10; i <= 90; i += 2) {
    const tau = i / 100;
    const m = binaryMetrics(rows, tau);
    if (
      !best ||
      m.f1 > best.f1 + 1e-9 ||
      (Math.abs(m.f1 - best.f1) < 1e-9 && m.kappa > best.kappa + 1e-9) ||
      (Math.abs(m.f1 - best.f1) < 1e-9 && Math.abs(m.kappa - best.kappa) < 1e-9 && Math.abs(tau - 0.5) < Math.abs(best.tau - 0.5))
    ) {
      best = m;
    }
  }
  return best;
}

/**
 * Evaluate three-band decision system on p_good = probability that item is GOOD/CLEAN.
 * p_good >= passThreshold -> PASS
 * p_good <= failThreshold -> FAIL
 * otherwise -> ESCALATE
 * Here `good` is boolean (true = clean/pass, false = defect/fail).
 */
export function evaluateBands(rows, failThreshold, passThreshold) {
  // rows: [{ good: boolean, p_good: number }]
  let passGood = 0, passBad = 0, failGood = 0, failBad = 0, escGood = 0, escBad = 0;
  for (const r of rows) {
    if (r.p_good === null || !Number.isFinite(r.p_good)) {
      if (r.good) escGood++; else escBad++;
    } else if (r.p_good >= passThreshold) {
      if (r.good) passGood++; else passBad++;
    } else if (r.p_good <= failThreshold) {
      if (r.good) failGood++; else failBad++;
    } else {
      if (r.good) escGood++; else escBad++;
    }
  }
  const n = rows.length || 1;
  const totalBad = passBad + failBad + escBad;
  const totalGood = passGood + failGood + escGood;
  const decided = passGood + passBad + failGood + failBad;
  const escalated = escGood + escBad;
  const failTotal = failGood + failBad;
  const passTotal = passGood + passBad;
  return {
    fail_threshold: round4(failThreshold),
    pass_threshold: round4(passThreshold),
    n: rows.length,
    decided,
    escalated,
    coverage: round4(decided / n),
    escalation_rate: round4(escalated / n),
    auto_pass: { total: passTotal, true_good: passGood, missed_bad: passBad, miss_rate: round4(passTotal ? passBad / passTotal : 0), miss_wilson95: round4(wilsonUpper95(passBad, passTotal || 1)) },
    auto_fail: { total: failTotal, true_bad: failBad, false_fail_good: failGood, precision: round4(failTotal ? failBad / failTotal : 0), fp_rate_on_good: round4(totalGood ? failGood / totalGood : 0), fp_wilson95: round4(wilsonUpper95(failGood, totalGood || 1)) },
    caught_or_escalated_bad_rate: round4(totalBad ? (failBad + escBad) / totalBad : 1),
    false_bounce_good_rate: round4(totalGood ? failGood / totalGood : 0),
    counts: { passGood, passBad, failGood, failBad, escGood, escBad },
  };
}

/**
 * Fit {failThreshold, passThreshold} on validation set (in p_good space):
 * Maximize decisive coverage while keeping false-fail rate on good items <= maxFalseFail
 * and missed-bad rate on auto-pass <= maxMissRate.
 */
export function fitBands(valRows, { maxFalseFailRate = 0.15, maxAutoPassMissRate = 0.15 } = {}) {
  let best = null;
  const candidates = [];
  for (let f = 5; f <= 70; f += 5) {
    for (let p = Math.max(f + 10, 30); p <= 95; p += 5) {
      const failT = f / 100;
      const passT = p / 100;
      const ev = evaluateBands(valRows, failT, passT);
      const totalGood = ev.counts.passGood + ev.counts.failGood + ev.counts.escGood;
      const totalBad = ev.counts.passBad + ev.counts.failBad + ev.counts.escBad;
      const falseFailRate = totalGood ? ev.counts.failGood / totalGood : 0;
      const missRate = totalBad ? ev.counts.passBad / totalBad : 0;
      const decidedErrs = ev.counts.failGood + ev.counts.passBad;
      const feasible = falseFailRate <= maxFalseFailRate + 1e-9 && missRate <= maxAutoPassMissRate + 1e-9;
      candidates.push({ ev, feasible, decidedErrs, falseFailRate, missRate });
    }
  }
  const feasibleOnes = candidates.filter((c) => c.feasible && c.ev.decided >= Math.ceil(valRows.length * 0.4));
  const pool = feasibleOnes.length ? feasibleOnes : candidates.filter((c) => c.ev.decided >= Math.ceil(valRows.length * 0.4));
  pool.sort((a, b) => {
    if (a.decidedErrs !== b.decidedErrs) return a.decidedErrs - b.decidedErrs;
    if (b.ev.decided !== a.ev.decided) return b.ev.decided - a.ev.decided;
    return Math.abs((a.ev.fail_threshold + a.ev.pass_threshold) / 2 - 0.5) - Math.abs((b.ev.fail_threshold + b.ev.pass_threshold) / 2 - 0.5);
  });
  best = pool[0]?.ev || evaluateBands(valRows, 0.30, 0.70);
  return best;
}

export function round4(x) {
  return x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 10000) / 10000;
}
