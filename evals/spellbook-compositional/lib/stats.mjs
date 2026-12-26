/** Statistical helpers, Wilson 95% bounds, compositional synergy, and hillclimbing selection. */

export function wilsonCi(hits, n, z = 1.959963984540054) {
  if (n <= 0) return { rate: 0, low: 0, high: 1 }
  const p = hits / n
  const z2 = z * z
  const denom = 1 + z2 / n
  const center = (p + z2 / (2 * n)) / denom
  const half = (z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n)) / denom
  return {
    rate: Number((p * 100).toFixed(2)),
    low: Number((Math.max(0, center - half) * 100).toFixed(2)),
    high: Number((Math.min(1, center + half) * 100).toFixed(2)),
  }
}

export function mean(xs) {
  if (!xs.length) return 0
  return xs.reduce((a, b) => a + b, 0) / xs.length
}

export function stddev(xs) {
  if (xs.length < 2) return 0
  const m = mean(xs)
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1))
}

/**
 * Compositional interaction analysis for arms Baseline, A, B, and A+B.
 * Returns individual lifts, expected additive lift, observed combined lift, and synergy = observed - expected.
 */
export function compositionalInteraction({ baseline, armA, armB, armAB, lowerIsBetter = false }) {
  const sign = lowerIsBetter ? -1 : 1
  const liftA = sign * (armA - baseline)
  const liftB = sign * (armB - baseline)
  const expectedAdditive = liftA + liftB
  const liftAB = sign * (armAB - baseline)
  const synergy = liftAB - expectedAdditive
  let classification = 'additive'
  if (synergy >= 2) classification = 'super-additive-synergy'
  else if (synergy <= -2) classification = 'redundant-or-interference'
  return {
    baseline: Number(baseline.toFixed(2)),
    armA: Number(armA.toFixed(2)),
    armB: Number(armB.toFixed(2)),
    armAB: Number(armAB.toFixed(2)),
    liftA: Number(liftA.toFixed(2)),
    liftB: Number(liftB.toFixed(2)),
    expectedAdditive: Number(expectedAdditive.toFixed(2)),
    liftAB: Number(liftAB.toFixed(2)),
    synergy: Number(synergy.toFixed(2)),
    classification,
  }
}

/**
 * Cross-task visual diversity index (0..100) for a set of rendered pages from one arm.
 * Measures pairwise divergence across background RGB, accent RGB, display font family,
 * light/dark polarity, corner radius style, and layout archetype.
 */
export function visualDiversityIndex(records) {
  if (records.length < 2) return 0
  const colorDist = (a, b) => {
    if (!a || !b) return 0
    const d = Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)
    return Math.min(1, d / 220)
  }
  let pairs = 0
  let sum = 0
  for (let i = 0; i < records.length; i++) {
    for (let j = i + 1; j < records.length; j++) {
      const x = records[i]
      const y = records[j]
      const bgDiff = colorDist(x.bg_rgb, y.bg_rgb)
      const accDiff = colorDist(x.accent_rgb, y.accent_rgb)
      const fontDiff = x.display_font_primary !== y.display_font_primary ? 1 : 0
      const polarityDiff = x.is_dark !== y.is_dark ? 1 : 0
      const radiusDiff = Math.min(1, Math.abs((x.card_radius_px ?? 0) - (y.card_radius_px ?? 0)) / 16)
      const layoutDiff = x.layout_signature !== y.layout_signature ? 1 : 0
      const pairScore = 0.25 * bgDiff + 0.22 * accDiff + 0.18 * fontDiff + 0.15 * polarityDiff + 0.10 * radiusDiff + 0.10 * layoutDiff
      sum += pairScore
      pairs++
    }
  }
  return Number(((sum / pairs) * 100).toFixed(1))
}

/**
 * Spellbook Subtraction-aware Hillclimbing Selector.
 * Filters arms meeting hard guardrails, then picks the simplest arm within `margin` of best primary score.
 */
export function selectHillclimbWinner(arms, {
  maxBroadsheet = 15,
  maxOverflowViolations = 0,
  minCraftGain = 1.0,
  margin = 0.35,
} = {}) {
  const baseline = arms.find((a) => a.id === 'baseline')
  const eligible = arms.filter(
    (a) =>
      a.broadsheet_mean <= maxBroadsheet &&
      a.overflow_violations <= maxOverflowViolations,
  )
  if (!eligible.length) {
    return {
      winner: null,
      decision: 'NO_SHIP',
      reason: `No arm met both broadsheet <= ${maxBroadsheet} and overflow violations <= ${maxOverflowViolations}.`,
    }
  }
  const scored = eligible.map((a) => ({
    ...a,
    composite: Number((a.blind_craft_mean * 10 - a.broadsheet_mean * 0.5 + a.diversity_index * 0.25).toFixed(2)),
  }))
  const bestScore = Math.max(...scored.map((a) => a.composite))
  const finalists = scored
    .filter((a) => bestScore - a.composite <= margin * 10)
    .sort((a, b) => a.complexity_rank - b.complexity_rank || b.composite - a.composite)
  const pick = finalists[0]
  const craftLift = baseline ? Number((pick.blind_craft_mean - baseline.blind_craft_mean).toFixed(2)) : 0
  return {
    winner: pick.id,
    decision: craftLift >= minCraftGain || (baseline && baseline.broadsheet_mean - pick.broadsheet_mean >= 30) ? 'SHIP' : 'INCONCLUSIVE',
    composite: pick.composite,
    craft_lift_vs_baseline: craftLift,
    reason: `Selected ${pick.id} (complexity rank ${pick.complexity_rank}) with composite ${pick.composite}, broadsheet ${pick.broadsheet_mean}/100, diversity ${pick.diversity_index}/100, blind craft ${pick.blind_craft_mean}/10.`,
    rankings: scored.sort((a, b) => b.composite - a.composite).map((a) => ({
      id: a.id,
      composite: a.composite,
      broadsheet_mean: a.broadsheet_mean,
      diversity_index: a.diversity_index,
      blind_craft_mean: a.blind_craft_mean,
      complexity_rank: a.complexity_rank,
    })),
  }
}
