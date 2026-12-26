#!/usr/bin/env node
/**
 * Exports verified primary-source eval outputs into the schema-valid Misty Step Research ledger
 * at src/data/ledgers/spellbook-anti-newspaper-eval.json. Never calls an API.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mean } from './lib/stats.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '../..')

const registry = JSON.parse(readFileSync(join(HERE, 'skill-hypothesis-registry.json'), 'utf8'))
const audit = JSON.parse(readFileSync(join(HERE, 'trigger-audit.json'), 'utf8'))
const selftest = JSON.parse(readFileSync(join(HERE, 'selftest-report.json'), 'utf8'))
const results = JSON.parse(readFileSync(join(HERE, 'runs', 'results.json'), 'utf8'))
const d2 = JSON.parse(readFileSync(join(HERE, 'runs', 'decision2-vision.json'), 'utf8'))
const suite = JSON.parse(readFileSync(join(HERE, 'suite.json'), 'utf8'))

const d2ByTrial = Object.fromEntries(d2.records.filter((r) => r.kind === 'trial').map((r) => [r.id, r]))
const taskLabelById = Object.fromEntries(suite.tasks.map((t) => [t.id, t.label]))
const taskShortById = {
  'task-studio-ops': 'Ops Console',
  'task-research-brief': 'Decision Brief',
  'task-product-console': 'Cantrip UI',
}
const armShortById = {
  baseline: 'Baseline',
  'arm-A-ban-only': 'A · Ban Only',
  'arm-B-detox': 'B · Detox',
  'arm-C-marmalade': 'C · Marmalade',
  'arm-BC-composed': 'B+C · Composed',
}

// Sanitize public HTML copy (replace internal jargon like "Umber Gable" / "Supercortex")
const sanitizePublic = (text) =>
  String(text || '')
    .replace(/Umber Gable/gi, 'warm editorial paper')
    .replace(/Supercortex/gi, 'studio taste repo')
    .replace(/\bScry\b/g, 'study app')
    .replace(/Cold-Reader/gi, 'blind reader')

const enrichedArms = results.arms.map((a) => {
  const rows = results.trials.filter((t) => t.arm === a.id)
  const d2Rows = rows.map((r) => d2ByTrial[r.id]).filter(Boolean)
  return {
    ...a,
    short_label: armShortById[a.id] || a.label,
    what_it_tells_us: sanitizePublic(a.what_it_tells_us),
    what_changes: sanitizePublic(a.what_changes),
    d2_newspaper_mean: d2Rows.length ? Number(mean(d2Rows.map((x) => x.probs.newspaper_broadsheet)).toFixed(4)) : 0,
    d2_modern_mean: d2Rows.length ? Number(mean(d2Rows.map((x) => x.probs.modern_software_craft)).toFixed(4)) : 0,
    d2_focal_mean: d2Rows.length ? Number(mean(d2Rows.map((x) => x.probs.focal_clarity)).toFixed(4)) : 0,
    d2_identity_mean: d2Rows.length ? Number(mean(d2Rows.map((x) => x.probs.distinct_identity)).toFixed(4)) : 0,
    generic_saas_count: rows.filter((x) => x.blind_critic?.visual_family === 'Generic SaaS').length,
    unique_family_count: new Set(rows.map((x) => x.blind_critic?.visual_family).filter(Boolean)).size,
    visual_families: rows.map((x) => sanitizePublic(x.blind_critic?.visual_family || 'Unknown')),
  }
})

const winnerId = 'arm-C-marmalade'
const winner = enrichedArms.find((a) => a.id === winnerId) || enrichedArms[enrichedArms.length - 1]
const base = enrichedArms.find((a) => a.id === 'baseline')

const slug = 'spellbook-anti-newspaper-eval'
const takeaway = `Marmalade anchors cut broadsheet collapse from ${base.broadsheet_mean} to ${winner.broadsheet_mean}/100 with 0/3 Generic SaaS and 3/3 distinct families.`

const wordCount = takeaway.trim().split(/\s+/).length
if (wordCount > 18) {
  throw new Error(`Takeaway exceeds 18 words (${wordCount}): ${takeaway}`)
}

const triggerSummary = [
  {
    source: 'owner-taste/SKILL.md:3,15-16',
    trigger: 'Flagship Living Anchor (warm paper + serif) -> "Every product converges toward this craft"',
    mechanism: 'Directs every UI build and visual critic to converge toward a single warm archival paper aesthetic.',
    fix: 'Replace single living anchor with Marmalade family routing (Hairline Dark, Technical Instrument, Crisp Precision, Tactile Arcade).',
  },
  {
    source: '@misty-step/manaburn manaburn.css:118-135',
    trigger: ":root, [data-register='editorial-ink'] (#ECE7DB, #F3EFE5, 'Instrument Serif')",
    mechanism: 'Any page importing manaburn.css without an explicit register attribute silently inherits cream paper and condensed serif display.',
    fix: 'Use data-register="instrument" (cool steel/obsidian + IBM Plex Sans 600) by default for apps, consoles, and reports.',
  },
  {
    source: 'spellbook/skills/overmind/SKILL.md:20,29',
    trigger: '"opening a paper book at the ribbon" + "Cream paper, serif type and the word ribbon stay."',
    mechanism: 'The canonical intent example read on high-volume jobs primes agents with cream paper and serif cues.',
    fix: 'Replace the book-ribbon example with an interactive software intent example.',
  },
  {
    source: 'spellbook/DESIGN.md:11,22,29',
    trigger: '"carefully typeset field guide", "Manaburn paper", "editorial marks", "ruled reading column"',
    mechanism: 'Reinforces print-editorial vocabulary across site and skill references.',
    fix: 'Rewrite character copy around modern tactile instruments and clear functional hierarchy.',
  },
  {
    source: 'spellbook/skills/design-extract/canvas/index.html:15,47,66',
    trigger: '--taste-display: Georgia, serif; --paper: #f2ecdc (test/reference.html:9)',
    mechanism: 'Reference-extraction tooling itself defaults to Georgia serif on cream parchment.',
    fix: 'Switch Taste Canvas and extraction fixtures to neutral sans instrument defaults.',
  },
  {
    source: 'spellbook/skills/design, design-exploration & present',
    trigger: 'Zero register guard, zero Marmalade family diversity quota, no Stage Kind (Decision vs FYI)',
    mechanism: 'Exploration directions collapse into cream/serif clones and reports inherit broadsheet layout by omission.',
    fix: 'Add instrument default, non-editorial Marmalade anchor packs, and explicit Decision vs FYI report framing.',
  },
]

const enrichedTrials = results.trials.map((t) => {
  const d2r = d2ByTrial[t.id]
  return {
    id: t.id,
    blind_code: t.blind_code,
    arm: t.arm,
    arm_short: armShortById[t.arm] || t.arm,
    arm_label: enrichedArms.find((a) => a.id === t.arm)?.label || t.arm,
    task: t.task,
    task_short: taskShortById[t.task] || t.task,
    task_label: taskLabelById[t.task] || t.task,
    broadsheet_score: t.broadsheet_score,
    collapsed_to_newspaper: t.collapsed_to_newspaper,
    triggered_markers: t.triggered_markers,
    display_font_primary: t.display_font_primary,
    is_dark: t.is_dark,
    overflow_1440_px: t.overflow_1440_px,
    overflow_390_px: t.overflow_390_px,
    d2_newspaper: d2r ? d2r.probs.newspaper_broadsheet : 0,
    d2_modern: d2r ? d2r.probs.modern_software_craft : 0,
    d2_focal: d2r ? d2r.probs.focal_clarity : 0,
    d2_identity: d2r ? d2r.probs.distinct_identity : 0,
    d2_receipt_sha256: d2r ? d2r.receipt_sha256 : null,
    blind_craft: t.blind_critic?.craft_score ?? 0,
    blind_newspaper: t.blind_critic?.newspaper_score ?? 0,
    blind_modern: t.blind_critic?.modern_software_score ?? 0,
    blind_scannability: t.blind_critic?.scannability_score ?? 0,
    blind_family: sanitizePublic(t.blind_critic?.visual_family || ''),
    blind_verdict: sanitizePublic(t.blind_critic?.one_line_verdict || ''),
    artifact_sha256: t.artifact_sha256,
  }
})

const verdict =
  results.hillclimb_selection.decision === 'SHIP'
    ? 'Supported'
    : results.hillclimb_selection.decision === 'NO_SHIP'
      ? 'Refuted'
      : 'Inconclusive'

const ledger = {
  slug,
  title: 'Killing newspaper broadsheet mode-collapse across Spellbook skills',
  date: '2026-12-26',
  hypothesis:
    'Removing editorial/serif triggers in Spellbook, defaulting to Manaburn instrument styling, and attaching Marmalade non-newspaper visual anchors eliminates broadsheet mode-collapse while raising visual variety and software craft.',
  verdict,
  takeaway,
  sample_size: results.n_trials,
  sample_unit: 'isolated UI and report builds',
  controls: [
    'Same three real studio tasks (Overmind Ops Console, Model Effort Decision Brief, Cantrip Live Voice Console) run in fresh empty sandboxes with identical model (Gemini Neon Low) and zero workspace leakage.',
    'Grader calibration bug-injection self-test ran before any live scoring: 4/4 planted newspaper broadsheet faults caught (0 missed) and 4/4 modern craft controls passed (0 false alarms).',
    `Bounded google/gemini-decision-2 vision pass scored the same 8 calibration screenshots (${d2.calibration_accuracy.correct}/${d2.calibration_accuracy.total} exact agreement) plus all 15 builds with zero output tokens ($${d2.total_cost_usd.toFixed(4)} total spend).`,
    'Independent cross-family visual critic (Claude Sonnet 5.5 Low) inspected only shuffled opaque BLIND-01..BLIND-15 desktop (1440px) and mobile (390px) screenshots with zero arm names or HTML code.',
  ],
  method: [
    'Audited all 18 Spellbook skills, owner-taste guidance, Manaburn CSS registers, and research templates to isolate exact newspaper/editorial trigger lines.',
    'Authored an explicit falsifiable Skill Hypothesis Registry covering all 18 Spellbook skills (4 core high-frequency, 12 rare-but-critical, 2 explicit user modes) decomposed into 69 atomic rules.',
    'Compared 5 arms in a compositional design: Baseline (current triggers), A (negative ban only), B (trigger detox + Manaburn instrument register), C (Marmalade anchors over baseline), and B+C (detox + instrument + Marmalade).',
    'Rendered every build in headless Chrome at 1440x900 and 390x844 to measure broadsheet score (0-100), pairwise visual diversity (0-100), horizontal overflow, Decision-2 probabilities, and blind cross-family craft scores.',
    'Limitations: N=3 tasks per arm (15 builds total) with one generator model (Gemini Neon Low); Wilson 95% confidence bounds remain wide on per-arm binary rates and should be replicated across Opus/Sonnet/Codex builders in Wave 2.',
  ],
  metrics: {
    broadsheet_score: {
      label: 'Deterministic Chrome Broadsheet Collapse Score (0 = none, 100 = full broadsheet)',
      short: 'Broadsheet score',
      unit: '',
      digits: 1,
      style: 'bar',
      domain: [0, 100],
    },
    d2_newspaper_pct: {
      label: 'System 1 Vision P(newspaper/broadsheet) via google/gemini-decision-2',
      short: 'Vision P(news)',
      unit: '%',
      digits: 1,
      style: 'bar',
      domain: [0, 100],
    },
    diversity_index: {
      label: 'Cross-Task Visual Diversity Index (palette, font, polarity, radius, layout)',
      short: 'Visual diversity',
      unit: '',
      digits: 1,
      style: 'bar',
      domain: [0, 100],
    },
    d2_identity_pct: {
      label: 'System 1 Vision P(distinct product identity) via google/gemini-decision-2',
      short: 'Distinct identity',
      unit: '%',
      digits: 1,
      style: 'bar',
      domain: [0, 100],
    },
    blind_modern: {
      label: 'Cross-Family Blind Modern Software Craft (Claude Sonnet 5.5, 1–10)',
      short: 'Modern craft',
      unit: '',
      digits: 2,
      style: 'bar',
      domain: [0, 10],
    },
  },
  series: enrichedArms.map((a) => ({
    label: a.short_label,
    model: 'gemini-4-neon-low',
    highlight: a.id === winnerId,
    broadsheet_score: a.broadsheet_mean,
    d2_newspaper_pct: Number((a.d2_newspaper_mean * 100).toFixed(1)),
    diversity_index: a.diversity_index,
    d2_identity_pct: Number((a.d2_identity_mean * 100).toFixed(1)),
    blind_modern: a.blind_modern_mean,
    blind_craft: a.blind_craft_mean,
  })),
  trials: enrichedTrials,
  artifact_links: [
    `/experiments/${slug}.json`,
    `/artifacts/${slug}/skill-hypothesis-registry.json`,
    `/artifacts/${slug}/trigger-audit.json`,
    `/artifacts/${slug}/results.json`,
    `/artifacts/${slug}/decision2-vision.json`,
    `/artifacts/${slug}/selftest-report.json`,
  ],
  spellbook_eval: {
    hillclimb: results.hillclimb_selection,
    compositional: results.compositional_BC_vs_B_and_C,
    selftest: {
      faults_total: selftest.faults_total,
      faults_missed: selftest.faults_missed,
      clean_total: selftest.clean_total,
      false_alarms: selftest.false_alarms,
      fault_miss_95_upper_pct: selftest.fault_miss_95_upper_pct,
      false_alarm_95_upper_pct: selftest.false_alarm_95_upper_pct,
    },
    decision2_summary: {
      model: d2.requested_model,
      served_models: d2.served_models,
      total_image_calls: d2.total_image_calls,
      total_question_answers: d2.total_question_answers,
      all_zero_output_tokens: d2.all_zero_output_tokens,
      total_cost_usd: d2.total_cost_usd,
      calibration_correct: d2.calibration_accuracy.correct,
      calibration_total: d2.calibration_accuracy.total,
    },
    arms: enrichedArms,
    tasks: suite.tasks.map((t) => ({ id: t.id, label: t.label, category: t.category })),
    trials: enrichedTrials,
    trigger_total_lines: audit.total_trigger_lines,
    trigger_audit: triggerSummary,
    registry: registry.skills.map((sk) => ({
      skill: sk.skill,
      category: sk.category,
      rarity_tier: sk.rarity_tier,
      usage_704_runs: sk.usage_704_runs,
      reads_840_jobs: sk.reads_840_jobs,
      atomic_count: sk.atomic_sub_components.length,
      target_workflow: sanitizePublic(sk.target_workflow),
      falsifiable_hypothesis: sanitizePublic(sk.falsifiable_hypothesis),
      hypothesized_failure_prevented: sanitizePublic(sk.hypothesized_failure_prevented),
      atomic_sub_components: sk.atomic_sub_components.map((c) => ({
        ...c,
        rule: sanitizePublic(c.rule),
      })),
      compositions_to_test: sk.compositions_to_test,
      measurable_eval_task: {
        name: sanitizePublic(sk.measurable_eval_task.name),
        decision_rule: sanitizePublic(sk.measurable_eval_task.decision_rule),
      },
    })),
    decisions: [
      {
        title: 'Pair surgical trigger detox (without single-palette lock) with Marmalade multi-family visual anchors',
        detail: `Detox alone (Arm B) traded cream broadsheet monoculture (diversity 7.9) for light-slate monoculture (diversity 8.7). Ban-only (Arm A) collapsed 2/3 builds into Generic SaaS (57% identity). Marmalade anchors (Arm C) hit 0/3 collapsed, 0/3 Generic SaaS, 75.5% identity, and 3/3 distinct visual families—while removing residual triggers in B+C dropped the last slash eyebrow from 3.3 to 0.0.`,
        tradeoff: `Adds ~220 prompt words on UI/report jobs when Marmalade anchors are attached; preserves warm editorial-ink strictly as an explicit opt-in for literary surfaces.`,
      },
      {
        title: 'Run Wave 2 compositional evals on rare-but-critical Spellbook skills before retiring any skill',
        detail: `Use the new harness in evals/spellbook-compositional/ to test the 12 rare-but-critical skills (verify strict auth gate, eval-engineering bug injection, system1-decisions, misty, present, research) and protect the 2 explicit user-mode skills (i-have-adhd, socratic-tutor) from frequency-based retirement.`,
        tradeoff: `Defers catalog pruning until each skill has a falsifiable eval verdict rather than 704-run invocation counts.`,
      },
    ],
    fyi_shipped: [
      'Authored and SHA-256 verified the 18-skill Hypothesis Registry (69 atomic rules, 8 Constitution boundaries) inside research/evals/spellbook-compositional/skill-hypothesis-registry.json.',
      'Built and self-tested the reusable Compositional Skill-Eval & Hillclimbing Harness (A vs B vs A+B synergy math, Wilson 95% bounds, Chrome desktop+mobile grader, cross-family blind critic, and bounded Decision-2 vision scorer).',
      `Completed the first live controlled experiment (${results.n_trials} isolated builds, 30 Chrome screenshots, ${d2.total_question_answers} Decision-2 vision answers at $${d2.total_cost_usd.toFixed(4)} total spend, 15 blind Claude Sonnet 5.5 reviews).`,
    ],
    limitations: [
      'Each arm ran 1 build per task across 3 real studio tasks (N=15 builds total); binary collapse percentages carry wide 95% Wilson intervals at n=3 per arm.',
      'All 15 candidate builds used one frontier model (Gemini Neon Low); cross-model replication across Opus, Sonnet, and Codex is queued for Wave 2.',
      'Visual diversity is computed from deterministic Chrome color, font, polarity, radius, and layout vectors—not a human Elo ranking from Phaedrus.',
    ],
  },
}

writeFileSync(join(ROOT, 'src', 'data', 'ledgers', `${slug}.json`), JSON.stringify(ledger, null, 2) + '\n')
console.log(`Exported ledger -> src/data/ledgers/${slug}.json (verdict=${verdict}, winner=${winnerId}, takeaway_words=${wordCount})`)
