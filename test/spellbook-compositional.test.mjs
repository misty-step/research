import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  compositionalInteraction,
  selectHillclimbWinner,
  visualDiversityIndex,
  wilsonCi,
} from '../evals/spellbook-compositional/lib/stats.mjs'
import { isCreamParchment, isSerifFont } from '../evals/spellbook-compositional/lib/grade-newspaper.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const EVAL_DIR = join(ROOT, 'evals', 'spellbook-compositional')

test('18-skill hypothesis registry covers every Spellbook skill including rare-but-critical tiers', () => {
  const reg = JSON.parse(readFileSync(join(EVAL_DIR, 'skill-hypothesis-registry.json'), 'utf8'))
  assert.equal(reg.spellbook_skill_count, 18)
  assert.equal(reg.skills.length, 18)
  const names = new Set(reg.skills.map((s) => s.skill))
  assert.equal(names.size, 18)
  assert.ok(reg.tier_counts['rare-but-critical'] >= 10, 'must explicitly protect rare-but-critical skills')
  assert.ok(reg.tier_counts['explicit-mode'] >= 2, 'must protect explicit user-mode skills')
  for (const s of reg.skills) {
    assert.match(s.sha256, /^[a-f0-9]{64}$/, `${s.skill} sha256`)
    assert.ok(s.target_workflow.length > 15, `${s.skill} target_workflow`)
    assert.ok(s.falsifiable_hypothesis.length > 25, `${s.skill} hypothesis`)
    assert.ok(s.hypothesized_failure_prevented.length > 20, `${s.skill} failure prevented`)
    assert.ok(s.atomic_sub_components.length >= 2, `${s.skill} atomic sub-components`)
    assert.ok(s.measurable_eval_task.name && s.measurable_eval_task.decision_rule, `${s.skill} eval task`)
  }
})

test('trigger-word audit documents all four requested skills plus Manaburn & Overmind triggers', () => {
  const audit = JSON.parse(readFileSync(join(EVAL_DIR, 'trigger-audit.json'), 'utf8'))
  assert.ok(audit.total_trigger_lines >= 40)
  for (const k of ['design', 'design-exploration', 'present', 'owner-taste', 'overmind', 'manaburn']) {
    assert.ok(audit.key_skill_diagnosis[k], `missing diagnosis for ${k}`)
  }
  assert.ok(audit.findings.some((f) => f.repo === 'supercortex' && f.triggers.includes('umber-gable')))
  assert.ok(audit.findings.some((f) => f.repo === 'manaburn' && f.triggers.includes('editorial-ink')))
  assert.ok(audit.findings.some((f) => f.repo === 'spellbook' && f.file.includes('overmind/SKILL.md')))
})

test('broadsheet colorimetry & typography detectors separate cream/serif from modern instrument registers', () => {
  // Cream / archival parchment positives
  assert.equal(isCreamParchment([236, 231, 219]), true, '#ECE7DB editorial-ink canvas')
  assert.equal(isCreamParchment([243, 239, 229]), true, '#F3EFE5 editorial-ink surface')
  assert.equal(isCreamParchment([242, 236, 220]), true, '#F2ECDC design-extract fixture')
  // Clean non-cream negatives
  assert.equal(isCreamParchment([230, 234, 239]), false, '#E6EAEF instrument light')
  assert.equal(isCreamParchment([246, 249, 252]), false, '#F6F9FC Stripe light')
  assert.equal(isCreamParchment([14, 15, 18]), false, '#0E0F12 Linear dark')
  assert.equal(isCreamParchment([255, 255, 255]), false, '#FFFFFF crisp white')

  // Serif display positives vs sans negatives
  assert.equal(isSerifFont('"Instrument Serif", Georgia, serif'), true)
  assert.equal(isSerifFont('Georgia, serif'), true)
  assert.equal(isSerifFont('"IBM Plex Sans", sans-serif'), false)
  assert.equal(isSerifFont('"Space Grotesk", system-ui, sans-serif'), false)
  assert.equal(isSerifFont('"Plus Jakarta Sans", sans-serif'), false)
})

test('compositional synergy, Wilson CI, diversity index, and subtraction hillclimbing math hold', () => {
  const ci0 = wilsonCi(0, 12)
  assert.equal(ci0.rate, 0)
  assert.ok(ci0.high > 24 && ci0.high < 25, '0/12 upper bound ~24.25%')

  const syn = compositionalInteraction({
    baseline: 70,
    armA: 20,
    armB: 45,
    armAB: 5,
    lowerIsBetter: true,
  })
  assert.equal(syn.liftA, 50)
  assert.equal(syn.liftB, 25)
  assert.equal(syn.liftAB, 65)
  assert.equal(syn.synergy, -10)

  const divSame = visualDiversityIndex([
    { bg_rgb: [236, 231, 219], accent_rgb: [210, 63, 30], display_font_primary: 'Instrument Serif', is_dark: false, card_radius_px: 16, layout_signature: 'top-cards-plain-doc' },
    { bg_rgb: [236, 231, 219], accent_rgb: [210, 63, 30], display_font_primary: 'Instrument Serif', is_dark: false, card_radius_px: 16, layout_signature: 'top-cards-plain-doc' },
  ])
  const divVaried = visualDiversityIndex([
    { bg_rgb: [14, 15, 18], accent_rgb: [94, 106, 210], display_font_primary: 'IBM Plex Sans', is_dark: true, card_radius_px: 6, layout_signature: 'sidebar-table-viz-app' },
    { bg_rgb: [246, 249, 252], accent_rgb: [99, 91, 255], display_font_primary: 'Plus Jakarta Sans', is_dark: false, card_radius_px: 12, layout_signature: 'top-cards-viz-app' },
  ])
  assert.equal(divSame, 0)
  assert.ok(divVaried > 65, `expected high diversity, got ${divVaried}`)

  const pick = selectHillclimbWinner([
    { id: 'baseline', complexity_rank: 0, broadsheet_mean: 72, overflow_violations: 0, blind_craft_mean: 5.5, diversity_index: 12 },
    { id: 'arm-B-detox', complexity_rank: 1, broadsheet_mean: 4, overflow_violations: 0, blind_craft_mean: 8.4, diversity_index: 42 },
    { id: 'arm-BC-composed', complexity_rank: 3, broadsheet_mean: 2, overflow_violations: 0, blind_craft_mean: 8.5, diversity_index: 45 },
  ])
  assert.equal(pick.winner, 'arm-B-detox', 'subtraction rule picks simpler arm when within margin')
})

test('grader bug-injection selftest report records 0 misses and 0 false alarms', () => {
  const rep = JSON.parse(readFileSync(join(EVAL_DIR, 'selftest-report.json'), 'utf8'))
  assert.equal(rep.ok, true)
  assert.equal(rep.faults_missed, 0)
  assert.equal(rep.false_alarms, 0)
  assert.equal(rep.faults_total, 4)
  assert.equal(rep.clean_total, 4)
})
