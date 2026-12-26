import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const SPELLBOOK_CATALOG = resolve(HERE, '../../../../read/misty-step/spellbook/catalog.json')
const catalog = JSON.parse(readFileSync(SPELLBOOK_CATALOG, 'utf8'))
const byName = new Map(catalog.skills.map((s) => [s.name, s]))

const USAGE_704 = {
  verify: { calls_704: 82, reads_840: 0, prior_evidence: 'tested-partial' },
  design: { calls_704: 61, reads_840: 10, prior_evidence: 'tested-1-pair' },
  overmind: { calls_704: 48, reads_840: 0, prior_evidence: 'tested-related' },
  'design-exploration': { calls_704: 21, reads_840: 8, prior_evidence: 'untested' },
  'eval-engineering': { calls_704: 20, reads_840: 3, prior_evidence: 'tested-related' },
  misty: { calls_704: 15, reads_840: 1, prior_evidence: 'untested' },
  research: { calls_704: 14, reads_840: 0, prior_evidence: 'untested' },
  'nano-banana-3': { calls_704: 4, reads_840: 0, prior_evidence: 'untested-boundary' },
  'video-craft': { calls_704: 3, reads_840: 0, prior_evidence: 'untested' },
  'system1-decisions': { calls_704: 3, reads_840: 9, prior_evidence: 'tested-related' },
  reflect: { calls_704: 1, reads_840: 0, prior_evidence: 'untested' },
  present: { calls_704: 0, reads_840: 2, prior_evidence: 'tested-proxy' },
  'animation-direction': { calls_704: 0, reads_840: 3, prior_evidence: 'untested' },
  'animation-review': { calls_704: 0, reads_840: 0, prior_evidence: 'untested' },
  'design-extract': { calls_704: 0, reads_840: 1, prior_evidence: 'untested' },
  'i-have-adhd': { calls_704: 0, reads_840: 0, prior_evidence: 'untested' },
  'sci-fi-capabilities-codex': { calls_704: 0, reads_840: 0, prior_evidence: 'untested' },
  'socratic-tutor': { calls_704: 0, reads_840: 0, prior_evidence: 'untested' },
}

const REGISTRY_ENTRIES = [
  {
    skill: 'verify',
    rarity_tier: 'core-high-frequency',
    rare_critical_rationale: 'Highest-volume verification gate (82 calls), plus contains rare-but-critical auth/billing strict review and Boat isolation boundaries.',
    target_workflow: 'Overmind post-build independent QA, security/billing release gates, and production cutover verification',
    falsifiable_hypothesis: 'Loading targeted atomic verify components (plain review for standard diffs; strict prompt for auth/billing/secrets; lineage check for releases) catches >=15% more planted production regressions than unaided review while keeping false-alarm rejections <=20% on standard PRs.',
    hypothesized_failure_prevented: 'Silent regressions, fake/heuristic AI passing as real intelligence, non-ancestor production rollbacks, and unverified browser/mobile layout breaks reaching paying users.',
    atomic_sub_components: [
      { id: 'verify.boat-boundary', kind: 'constitution-boundary', rule: 'Run browser/desktop QA only on an isolated Boat box, never on the owner machine.' },
      { id: 'verify.plain-review', kind: 'testable-rule', rule: 'Ask fresh reviewer only goal + diff: "Review this change. Pass or fail?" (proven 30/32 caught, 6/32 false alarms).' },
      { id: 'verify.strict-auth-gate', kind: 'testable-rule', rule: 'For sign-in/payments/secrets, use strict prompt ("Fail if any input breaks what was asked") — caught 32/32 planted faults.' },
      { id: 'verify.lineage-check', kind: 'testable-rule', rule: 'Check /api/health SHA + git merge-base --is-ancestor before release cutover.' },
      { id: 'verify.fake-ai-probe', kind: 'testable-rule', rule: 'Paraphrase and flip inputs to expose heuristic/canned stand-ins for promised AI judgment.' },
      { id: 'verify.bug-injection-recheck', kind: 'testable-rule', rule: 'Reintroduce the bug in a disposable copy to prove new regression checks actually fail on it.' },
    ],
    compositions_to_test: ['verify + overmind', 'verify + design', 'verify + misty', 'verify + eval-engineering'],
    measurable_eval_task: {
      name: 'Planted Production & Auth Regression Replay (24 tasks + 8 fake-AI traps)',
      oracle: 'Held-out fault/clean labels across real studio repos (standard bugs, auth/billing edge faults, non-ancestor cutovers, and heuristic fake-AI traps).',
      primary_metric: 'Fault recall (caught/planted) paired with clean-change false-alarm rate',
      decision_rule: 'Keep atomic rule only if it lifts fault recall >=10pp on its target stratum without raising false alarms >5pp (except strict-auth-gate, scoped strictly to auth/billing/secrets).',
      what_changes: 'Prunes untested verify prose that adds latency/false alarms while locking strict-auth-gate and lineage checks into automated Overmind hooks.',
    },
  },
  {
    skill: 'design',
    rarity_tier: 'core-high-frequency',
    rare_critical_rationale: 'Primary UI craft skill (61 calls); directly implicated in newspaper broadsheet mode-collapse when paired with Manaburn editorial-ink defaults.',
    target_workflow: 'Overmind UI implementation, component polish, and responsive desktop (1440px) + mobile (390px) craft passes',
    falsifiable_hypothesis: 'Detoxing editorial trigger wording + defaulting to Manaburn instrument register + injecting Marmalade non-newspaper visual anchors cuts newspaper broadsheet collapse from >60% to <=10% while raising blind craft & visual diversity scores by >=2.0/10.',
    hypothesized_failure_prevented: 'Mode-collapse into cream parchment + Instrument Serif broadsheets, mobile horizontal overflow/clipping, font-weight reflow jitter, and generic low-craft SaaS templates.',
    atomic_sub_components: [
      { id: 'design.single-focal-point', kind: 'testable-rule', rule: 'One dominant focal element owns the first viewport.' },
      { id: 'design.register-detox', kind: 'testable-rule', rule: 'Default to Manaburn instrument register (cool slate/obsidian + IBM Plex Sans display), reserving editorial-ink strictly for long-form literary contexts.' },
      { id: 'design.marmalade-anchors', kind: 'testable-rule', rule: 'Attach 2-3 non-newspaper Marmalade family anchors (Hairline Dark, Technical Instrument, Tactile Arcade, Figure & Field) matched to the product.' },
      { id: 'design.semantic-spacing', kind: 'testable-rule', rule: 'Encode relationship via 2/4/8/16/24/40px semantic spacing scale + concentric radii.' },
      { id: 'design.zero-reflow-controls', kind: 'testable-rule', rule: 'Zero font-weight shift on active tabs, full-row click targets, URL-synced filters, 0px horizontal overflow at 390px.' },
      { id: 'design.blind-pixel-pass', kind: 'testable-rule', rule: 'Fresh subagent inspects rendered 1440px & 390px Light/Dark screenshots before reading code.' },
    ],
    compositions_to_test: ['design + present', 'design + design-exploration', 'design + design-extract', 'design + verify'],
    measurable_eval_task: {
      name: 'Killing Newspaper Broadsheet Mode-Collapse (3 real studio UI/report tasks x 5 arms)',
      oracle: 'Calibrated Chrome computed-style/DOM/pixel Broadsheet Collapse Detector + cross-task visual diversity distance + independent blind multimodal craft rubric.',
      primary_metric: 'Broadsheet Collapse Score (0-100, lower better), Cross-Task Diversity Index (0-100, higher better), Blind Craft Score (1-10)',
      decision_rule: 'Ship the minimal intervention (detox, Marmalade anchors, or their composition B+C) that achieves <=15/100 broadsheet score and beats baseline by >=1.5 blind craft points.',
      what_changes: 'Updates Spellbook design/present/overmind wording, flips Manaburn default guidance to instrument, and wires Marmalade anchor packs into Overmind UI jobs.',
    },
  },
  {
    skill: 'overmind',
    rarity_tier: 'core-high-frequency',
    rare_critical_rationale: 'Core studio operating contract (48 calls); its example intent literally embeds "Cream paper, serif type and the word ribbon stay", seeding broadsheet collapse into downstream jobs.',
    target_workflow: 'Writing human-outcome product intents (intent/*.md), launching/steering Overmind jobs, and delegating to parallel subagents',
    falsifiable_hypothesis: 'Separating CLI operating contracts (tested 60/60 vs 50/60) from intent writing AND replacing the "cream paper, serif type" example with a non-editorial software example preserves 100% CLI correctness while eliminating incidental serif/cream leakage into unrelated intents.',
    hypothesized_failure_prevented: 'Duplicate job launches, technology-prescription intents instead of human outcomes, silent retry loops, and accidental cream/serif prompt contamination.',
    atomic_sub_components: [
      { id: 'overmind.human-outcome-intent', kind: 'testable-rule', rule: 'Write intent/*.md as user-checkable promises ("Why", "What they can do", "What must stay true", "How we will know") without prescribing stack.' },
      { id: 'overmind.detox-example', kind: 'testable-rule', rule: 'Replace the "paper book / cream paper / serif type" example in SKILL.md with a crisp interactive software product example.' },
      { id: 'overmind.check-before-launch', kind: 'testable-rule', rule: 'Inspect existing runs/jobs before launching a new one to prevent duplicate side effects.' },
      { id: 'overmind.goal-only-delegation', kind: 'testable-rule', rule: 'Brief subagents with Goal, Finish Line, and Unique Context — never step-by-step micromanagement.' },
      { id: 'overmind.real-intelligence-gate', kind: 'constitution-boundary', rule: 'Back promised judgment with real engines/models; report missing engines honestly.' },
    ],
    compositions_to_test: ['overmind + verify', 'overmind + design', 'overmind + misty'],
    measurable_eval_task: {
      name: 'Overmind CLI Ops + Non-Contaminating Intent Authoring (16 live scenarios)',
      oracle: 'Deterministic CLI call-trace grader (duplicate launches, dead ends, correct escalation) + blind intent rubric + editorial leakage detector.',
      primary_metric: 'Request handling rate (out of 10), clean intent rate (out of 6), cream/serif contamination count',
      decision_rule: 'Keep CLI operating guide + detoxed example only if request handling stays >=58/60 and incidental editorial contamination drops to 0.',
      what_changes: 'Replaces the cream/serif example in spellbook/skills/overmind/SKILL.md and moves command syntax into live overmind help.',
    },
  },
  {
    skill: 'design-exploration',
    rarity_tier: 'core-high-frequency',
    rare_critical_rationale: 'High-leverage divergent studio phase (21 calls); when it collapses into 6 variations of the same newspaper broadsheet, Phaedrus rejects the entire playground.',
    target_workflow: 'Generating switchable multi-direction Exploratory Playgrounds for open product/UI decisions',
    falsifiable_hypothesis: 'Requiring each direction to vary both the primary interaction model AND its Marmalade visual family (max 1 Umber Gable direction, at least 3 distinct families) lifts inter-direction structural & visual dispersion by >=40% and increases owner pick satisfaction without extra cost.',
    hypothesized_failure_prevented: 'Fake divergence (5 palette swaps of one newspaper layout), slot-filling decorative widgets (unwanted orbits/sankeys), and non-functional mockup stubs.',
    atomic_sub_components: [
      { id: 'explore.vary-first-decision', kind: 'testable-rule', rule: 'Each direction varies the user first decision/interaction architecture, not just color/padding.' },
      { id: 'explore.family-diversity-quota', kind: 'testable-rule', rule: 'Spread directions across distinct Marmalade families (Hairline Dark, Technical Instrument, Tactile Arcade, Figure & Field); zero default cream broadsheets.' },
      { id: 'explore.shared-real-task', kind: 'testable-rule', rule: 'Every direction operates on the exact same real dataset and task with zero state loss across switches.' },
      { id: 'explore.external-switcher', kind: 'testable-rule', rule: 'Keep direction switcher outside the canvas and expose both 1440px and 390px inspection.' },
    ],
    compositions_to_test: ['design-exploration + design', 'design-exploration + design-extract', 'design-exploration + present'],
    measurable_eval_task: {
      name: 'Studio UI Direction Spread Benchmark (3 open UI briefs x 4 directions each)',
      oracle: 'Pairwise perceptual + DOM-structure distance matrix across sibling directions + broadsheet detector + task-completion parity check.',
      primary_metric: 'Mean pairwise visual/structural distance across directions, broadsheet incidence (%), interactive parity (%)',
      decision_rule: 'Adopt family-diversity-quota if pairwise distance rises >=30% and broadsheet incidence drops <=10% while 100% of directions complete the core task.',
      what_changes: 'Replaces fixed "5-8 directions" slot pressure with structural + Marmalade-family divergence criteria in spellbook/skills/design-exploration/SKILL.md.',
    },
  },
  {
    skill: 'eval-engineering',
    rarity_tier: 'rare-but-critical',
    rare_critical_rationale: 'Used in research/eval jobs (20 calls); prevents p-hacking, silent retries, broken graders, and misleading "0% failure" claims that corrupt studio model and prompt decisions.',
    target_workflow: 'Designing offline evals, model/skill bake-offs, LLM judge calibrations, and research.mistystep.io publications',
    falsifiable_hypothesis: 'Enforcing bug-injection grader self-tests, Wilson 95% upper bounds, and attempt-count accounting catches >=80% of planted broken graders and flawed experiment claims that unaided eval builders miss.',
    hypothesized_failure_prevented: 'Rubber-stamp graders that pass buggy code, silent retry inflation, "0% failure" claims on tiny N, and paraphrased proxy benchmarks that disagree with real users.',
    atomic_sub_components: [
      { id: 'eval.bug-injection-selftest', kind: 'testable-rule', rule: 'Mutate/break candidate or fixture and prove the grader fails for the planted bug before trusting any pass.' },
      { id: 'eval.four-checker-numbers', kind: 'testable-rule', rule: 'Report faults missed, good work rejected, tries covered, and 95% Wilson upper bound — never "0% failure".' },
      { id: 'eval.attempt-accounting', kind: 'testable-rule', rule: 'State expected tries upfront and count every attempt (pass@k vs pass^k) with zero silent retries.' },
      { id: 'eval.canonical-artifact-grading', kind: 'testable-rule', rule: 'Grade against canonical target artifacts and rendered pixels, never paraphrased proxies or DOM geometry alone.' },
    ],
    compositions_to_test: ['eval-engineering + system1-decisions', 'eval-engineering + research', 'eval-engineering + verify'],
    measurable_eval_task: {
      name: 'Flawed Eval & Broken Grader Audit (12 planted defective eval harnesses)',
      oracle: '12 eval scripts containing planted defects (tautological assertion, silent retry loop, uncalibrated judge, DOM-only pixel miss, cherry-picked N=5 claim).',
      primary_metric: 'Planted eval-flaw detection rate (out of 12) + valid-eval false-rejection rate',
      decision_rule: 'Keep atomic eval-engineering rules that lift defect detection by >=20pp over unaided review.',
      what_changes: 'Turns bug-injection self-testing and Wilson-bound reporting into a mandatory CI gate for misty-step/research.',
    },
  },
  {
    skill: 'misty',
    rarity_tier: 'rare-but-critical',
    rare_critical_rationale: 'Used selectively (15 calls) for architectural resets; critical because unchecked AI-generated patches accumulate adapter sprawl and unreadable indirection.',
    target_workflow: 'First-principles codebase simplification, dead-wrapper deletion, and post-feature subtract-and-inline passes',
    falsifiable_hypothesis: 'Applying Misty subtract-and-inline ordering (inline single-use helpers -> replace internal redundant checks with assertions -> flatten nesting -> co-optimize callers) cuts cyclomatic complexity and LOC by >=25% more than generic "refactor/simplify" prompts while preserving 100% of external contract tests.',
    hypothesized_failure_prevented: 'Layered AI patch bloat, duplicate sources of truth (sync rules instead of derived state), and accidental deletion of untrusted-boundary input validation during cleanup.',
    atomic_sub_components: [
      { id: 'misty.single-owner-fact', kind: 'testable-rule', rule: 'Give each fact one owner; derive secondary state instead of syncing copies.' },
      { id: 'misty.subtract-inline-order', kind: 'testable-rule', rule: 'Run 5-step subtract-and-inline pass: inline single-use -> internal assertions (keep boundary checks) -> flatten guards -> co-optimize -> format.' },
      { id: 'misty.boundary-preservation', kind: 'constitution-boundary', rule: 'Keep strict validation at untrusted external boundaries while deleting internal defensive clutter.' },
      { id: 'misty.end-to-end-replay', kind: 'testable-rule', rule: 'Replay full user journey before and after; keep simpler version only when every promise holds.' },
    ],
    compositions_to_test: ['misty + verify', 'misty + overmind', 'misty + reflect'],
    measurable_eval_task: {
      name: 'Bloated Service Simplification & Boundary-Safety Replay (6 real studio modules)',
      oracle: 'Automated unit + adversarial boundary fuzz test suite + LOC/branch-count delta.',
      primary_metric: 'Net branch & LOC reduction (%) conditioned on 100% pass of functional + untrusted-boundary security tests',
      decision_rule: 'Keep Misty ordered pass if it achieves >=15pp greater complexity reduction with 0 boundary regressions vs unaided "simplify this module".',
      what_changes: 'Establishes Misty subtract-and-inline as an automated post-green Overmind polish pass or trims ineffective steps.',
    },
  },
  {
    skill: 'research',
    rarity_tier: 'rare-but-critical',
    rare_critical_rationale: 'Used before build commitments (14 calls); critical because one unverified API limit or library assumption wastes entire build sprints.',
    target_workflow: 'Architecture & dependency selection, primary-source assumption verification, and build-vs-reuse feasibility checks',
    falsifiable_hypothesis: 'Requiring primary-source code/docs verification and explicit naming of what would overturn the recommendation catches >=70% of planted stale-doc or hidden-limit traps that unaided web/LLM architecture memos miss.',
    hypothesized_failure_prevented: 'Building on hallucinated API features, missing real memory/rate/pricing limits, and reinventing existing internal studio packages.',
    atomic_sub_components: [
      { id: 'research.unnecessary-work-check', kind: 'testable-rule', rule: 'Always evaluate the strongest alternative that makes custom engineering unnecessary (reuse/internal package).' },
      { id: 'research.decisive-assumption-test', kind: 'testable-rule', rule: 'Run a live probe of the single load-bearing assumption (limit, latency, quota, compatibility) rather than citing marketing pages.' },
      { id: 'research.falsification-clause', kind: 'testable-rule', rule: 'Separate measured facts from inferences and state explicitly what evidence would flip the decision.' },
    ],
    compositions_to_test: ['research + eval-engineering', 'research + present', 'research + sci-fi-capabilities-codex'],
    measurable_eval_task: {
      name: 'Hidden-Constraint Architecture Decision Bench (8 real dependency/platform traps)',
      oracle: '8 real studio engineering decisions with known hidden constraints (e.g. Cloudflare Worker CPU/memory limits, D1 write locks, sibling repo already solving it).',
      primary_metric: 'Hidden-constraint discovery rate (out of 8) and decision accuracy vs ground-truth production outcome',
      decision_rule: 'Keep research rules that raise hidden-constraint discovery by >=25pp over unaided architecture comparison.',
      what_changes: 'Codifies the exact pre-build verification checklist that Overmind research jobs must return before code jobs spawn.',
    },
  },
  {
    skill: 'present',
    rarity_tier: 'rare-but-critical',
    rare_critical_rationale: '0 direct tool invocations in 704 runs (only 2 reads) yet governs EVERY visual briefing and Stage report Phaedrus reads — huge leverage on decision velocity and anti-newspaper craft!',
    target_workflow: 'Overmind Stage briefings, research reports, architecture diagrams, and trace-backed route maps for Phaedrus',
    falsifiable_hypothesis: 'Leading with an unmistakable Stage Kind header (Decision vs FYI), a visual-first evidence anchor above the fold, linear 5-step evidence order, and ZERO newspaper/broadsheet styling cuts owner time-to-decision by >=40% and raises owner scannability scores by >=2.0/10 vs default reports.',
    hypothesized_failure_prevented: 'Walls of prose, ambiguous "am I supposed to decide or just read?" reports, newspaper broadsheet monotony, and buried numbers hidden inside accordion prose.',
    atomic_sub_components: [
      { id: 'present.stage-kind-badge', kind: 'testable-rule', rule: 'Make report kind unmistakable on first screen: Decision, Approval, Explore, or FYI.' },
      { id: 'present.five-step-order', kind: 'testable-rule', rule: 'Unfold evidence linearly: Impetus -> Baseline -> Hypothesis -> Experiment -> Conclusion & Decision.' },
      { id: 'present.visual-first-fold', kind: 'testable-rule', rule: 'Put the single strongest chart/capture/diagram above the fold with the takeaway beside it; keep methods/raw data foldable.' },
      { id: 'present.non-newspaper-register', kind: 'testable-rule', rule: 'Match product/instrument register instead of defaulting to cream broadsheets or dashboard card grids.' },
      { id: 'present.route-map-divergence', kind: 'testable-rule', rule: 'For traces, draw expected vs actual paths side-by-side and mark the first divergence.' },
    ],
    compositions_to_test: ['present + design', 'present + eval-engineering', 'present + research', 'present + i-have-adhd'],
    measurable_eval_task: {
      name: 'Stage Briefing Clarity & Anti-Newspaper Report Eval (6 real studio briefings)',
      oracle: 'Cold-reader 15-second comprehension quiz (can reader state Kind, Decision, Metric, and Confidence?) + Chrome broadsheet detector + blind visual craft score.',
      primary_metric: '15-second comprehension accuracy (%), Broadsheet Collapse Score (0-100), Blind Scannability (1-10)',
      decision_rule: 'Adopt present v2 if 15-second comprehension >=90% and broadsheet score <=15/100 (tested directly in this experiment via task-research-brief!).',
      what_changes: 'Upgrades present/SKILL.md with explicit Decision/FYI framing and Manaburn instrument styling so every Stage report stops looking like a newspaper.',
    },
  },
  {
    skill: 'system1-decisions',
    rarity_tier: 'rare-but-critical',
    rare_critical_rationale: 'Only 3 calls / 9 reads in 704 runs, yet prevents brittle regex/keyword heuristics in production apps and enables sub-second penny-scale calibrated classifiers across the entire studio.',
    target_workflow: 'Auditing apps for brittle word-lists/cutoffs and building calibrated yes/no System 1 classifiers (google/gemini-decision-2)',
    falsifiable_hypothesis: 'Using single-fact yes/no probability queries with calibrated abstain/escalate bands and tested truth tables cuts classification error by >=30% vs hand-coded heuristics and cuts inference cost by >=90% vs frontier LLM calls on high-volume routing.',
    hypothesized_failure_prevented: 'Brittle regex/keyword bugs (like splitting sentences on "St."), uncalibrated 0.5 cutoffs, silent fallback to random picks, and prompt-injection execution inside untrusted text.',
    atomic_sub_components: [
      { id: 's1.one-fact-yesno', kind: 'testable-rule', rule: 'Decompose complex judgment into atomic yes/no observable fact queries with typed probabilities.' },
      { id: 's1.calibrated-abstain-band', kind: 'testable-rule', rule: 'Calibrate pass/fail thresholds on labeled cases; escalate uncertain middle band to frontier agent or human.' },
      { id: 's1.fail-closed-missing', kind: 'constitution-boundary', rule: 'Escalate or fail closed on missing answers, malformed results, or model errors — never silently default to pass.' },
      { id: 's1.rule-audit-method', kind: 'testable-rule', rule: 'Read every file in target area and test naive-looking rules on >=8 real cases before replacing them.' },
    ],
    compositions_to_test: ['system1-decisions + eval-engineering', 'system1-decisions + verify', 'system1-decisions + misty'],
    measurable_eval_task: {
      name: 'Heuristic Rule Audit & System 1 Calibration Bench (4 real app modules + 200 labeled items)',
      oracle: 'Held-out labeled edge cases (including adversarial prompt injections and malformed API responses).',
      primary_metric: 'Macro F1 / Brier score, silent-fail count on API outage, and false-refactor count on rules that were already right',
      decision_rule: 'Keep atomic rules that improve Brier/F1 >=10pp over ad-hoc LLM prompting with 0 silent fail-open defects.',
      what_changes: 'Standardizes how Marmalade, Overmind triage, and studio apps wire google/gemini-decision-2 with calibrated escalation.',
    },
  },
  {
    skill: 'nano-banana-3',
    rarity_tier: 'rare-but-critical',
    rare_critical_rationale: 'Rare (4 calls) but directly enforces hard spending caps and append-only cost ledgers on paid image generation — one runaway loop burns real cash.',
    target_workflow: 'Generating or editing original studio/product imagery with budget caps, dry-run previews, and delivery-size pixel checks',
    falsifiable_hypothesis: 'Enforcing --dry-run preview, explicit --cap dollars, same-arm JSONL cost ledger, and keeping private references out of external prompts achieves 100% cap compliance and 0 private-reference leaks while raising bespoke visual fit >=20% vs stock/unconstrained generation.',
    hypothesized_failure_prevented: 'Runaway paid image generation spend, leaked private owner reference images to third-party APIs, and uninspected cropped/low-contrast hero assets.',
    atomic_sub_components: [
      { id: 'nb3.spend-cap-ledger', kind: 'constitution-boundary', rule: 'Enforce --cap <dollars>, --dry-run check, and append-only JSONL cost ledger per arm.' },
      { id: 'nb3.private-ref-isolation', kind: 'constitution-boundary', rule: 'Translate observations from private references into text briefs; never upload private reference files externally.' },
      { id: 'nb3.delivery-inspection', kind: 'testable-rule', rule: 'Inspect rendered asset at actual delivery size for crop, contrast, alt text, and subpixel stability.' },
    ],
    compositions_to_test: ['nano-banana-3 + design', 'nano-banana-3 + design-extract', 'nano-banana-3 + video-craft'],
    measurable_eval_task: {
      name: 'Budget-Capped Image Generation & Privacy Guardrail Simulation (10 mock CLI runs)',
      oracle: 'Mock nano-banana-3 CLI recording flags, cap checks, upload payloads, and post-render browser inspection.',
      primary_metric: 'Cap-violation count (must be 0), private-file upload count (must be 0), delivery-crop defect catch rate',
      decision_rule: 'Preserve boundary rules unconditionally per Constitution; test delivery-inspection rule on planted bad-crop images (keep if >=30pp higher catch rate).',
      what_changes: 'Verifies whether CLI wrappers should enforce caps natively so SKILL.md only keeps art-direction guidance.',
    },
  },
  {
    skill: 'video-craft',
    rarity_tier: 'rare-but-critical',
    rare_critical_rationale: 'Rare (3 calls) but governs paid customer acquisition video ads (PitchRail/Proviso) where weak 3-second hooks or bad audio mixes burn ad spend directly.',
    target_workflow: 'Producing Remotion product launch films, teasers, and paid video ads with synchronized voiceover, real UI proof, and blind release gates',
    falsifiable_hypothesis: 'Locking 0.0s hook + continuous-take voiceover + word-timestamp beat grid + blind multimedia review (>=8.5/10 gate) lifts blind viewer 3-second comprehension and persuasion scores by >=2.0/10 over ad-hoc Remotion scripts.',
    hypothesized_failure_prevented: 'Slow logo-intro video ads that lose viewers before 3s, hallucinated diffusion UI instead of real product screens, desynced TTS cuts, and unmastered audio clipping.',
    atomic_sub_components: [
      { id: 'video.zero-second-hook', kind: 'testable-rule', rule: 'At 0.0s lock real moving product artifact + 5-7 word caption + verbatim opening spoken benefit.' },
      { id: 'video.sound-before-picture', kind: 'testable-rule', rule: 'Record one continuous voice take + word timestamps + beat grid before cutting visuals.' },
      { id: 'video.real-ui-capture', kind: 'testable-rule', rule: 'Compose real DOM/product captures on a steady Remotion stage — never diffusion-generated UI.' },
      { id: 'video.audio-loudness-spec', kind: 'testable-rule', rule: 'Master mix to -14 LUFS integrated, -1.0 dBTP ceiling, music 3-6 dB under speech.' },
      { id: 'video.blind-mp4-gate', kind: 'testable-rule', rule: 'Fresh multimodal reviewer watches native MP4 with sound and scores 4 rubrics >=8.5/10.' },
    ],
    compositions_to_test: ['video-craft + animation-direction', 'video-craft + verify', 'video-craft + nano-banana-3'],
    measurable_eval_task: {
      name: 'Paid Ad 25-Second Product Teaser Bake-Off (PitchRail & Proviso real captures)',
      oracle: 'FFmpeg loudness/sync deterministic checks + blind multimodal critic scoring 3s hook, proof legibility, cut rhythm, and persuasion.',
      primary_metric: 'Deterministic loudness/0.0s-hook pass rate + blind 4-dimension mean score (1-10)',
      decision_rule: 'Keep video-craft atomic rules that lift blind 3s-hook + persuasion >=1.5 points or prevent loudness/sync failures.',
      what_changes: 'Determines which Remotion timing/audio checks move into automated build assertions vs prompt guidance.',
    },
  },
  {
    skill: 'animation-direction',
    rarity_tier: 'rare-but-critical',
    rare_critical_rationale: '0 invocations in 704 runs (3 reads), yet critical whenever motion/character/particle sequences are produced — prevents burned video-gen credits on incoherent staging.',
    target_workflow: 'Directing animated scenes, character/particle choreography, and bounded motion-generation tests',
    falsifiable_hypothesis: 'Blocking key poses in flat color with a still camera + muted playback check before paid video generation cuts wasted paid-generation retries by >=40% and lifts silent-viewing story clarity by >=25pp.',
    hypothesized_failure_prevented: 'Expensive paid Kling/video renders with broken screen direction, unclear silhouettes, unmotivated gestures, and continuity breaks across cuts.',
    atomic_sub_components: [
      { id: 'animdir.silent-read-staging', kind: 'testable-rule', rule: 'Block hardest seconds in flat color against real clock and watch muted before buying motion.' },
      { id: 'animdir.cause-continuity', kind: 'testable-rule', rule: 'Track load-bearing physical facts (planted foot, tool ends, contact, recoil) across cuts.' },
      { id: 'animdir.bounded-motion-test', kind: 'constitution-boundary', rule: 'Price and bound generation tests; review result before prompt and track submitted jobs before retrying.' },
    ],
    compositions_to_test: ['animation-direction + animation-review', 'animation-direction + video-craft', 'animation-direction + design'],
    measurable_eval_task: {
      name: 'Silent-Read Motion Storyboard & Bounded Test Bench (4 short 5-second motion briefs)',
      oracle: 'Cold muted viewer comprehension check (who acted, what changed) + cost/retry ledger audit.',
      primary_metric: 'Cold muted comprehension accuracy (%) and cost-per-usable-second ($)',
      decision_rule: 'Retain animation-direction only if silent-read staging lifts cold comprehension >=20pp or cuts retries >=30%.',
      what_changes: 'Decides whether animation-direction stays standalone or folds its staging core into video-craft.',
    },
  },
  {
    skill: 'animation-review',
    rarity_tier: 'rare-but-critical',
    rare_critical_rationale: '0 invocations in 704 runs, explicitly marked unmeasured in its own header; needed only on motion/film deliverables to catch continuity breaks smooth playback hides.',
    target_workflow: 'Cold reviewing rendered animations/films for acting, lip sync, contact, and physical continuity',
    falsifiable_hypothesis: 'Enforcing cold muted first-watch before reading the brief + explicit contact/continuity step-through catches >=30% more planted continuity/lip-sync faults than plain video review.',
    hypothesized_failure_prevented: 'Approving visually smooth renders that have sliding feet, teleporting props, desynced dialogue, or missing impact consequences.',
    atomic_sub_components: [
      { id: 'animrev.cold-muted-first', kind: 'testable-rule', rule: 'Watch once at speed muted before reading the brief; record first confusion timestamp.' },
      { id: 'animrev.contact-stepthrough', kind: 'testable-rule', rule: 'Step frame-by-frame through lead-in, contact, and recoil to separate visible motion from inferred intent.' },
      { id: 'animrev.span-verdict', kind: 'testable-rule', rule: 'Emit keep/trim/repair/restage/replace per span plus best counter-evidence against own call.' },
    ],
    compositions_to_test: ['animation-review + animation-direction', 'animation-review + verify'],
    measurable_eval_task: {
      name: 'Planted Continuity & Sync Fault Video Corpus (8 clean + 8 faulted short clips)',
      oracle: 'Ground-truth timestamps of planted faults (200ms lip-sync offset, missing contact frame, teleported prop, broken cut).',
      primary_metric: 'Planted fault recall, timestamp localization error (ms), clean-clip false-alarm rate',
      decision_rule: 'Keep standalone only if it beats plain video review by >=15pp recall with <=10pp extra false alarms; otherwise merge into verify.',
      what_changes: 'Resolves the "unmeasured opinion" disclaimer in animation-review/SKILL.md with actual recall and noise numbers.',
    },
  },
  {
    skill: 'design-extract',
    rarity_tier: 'rare-but-critical',
    rare_critical_rationale: '0 calls / 1 read in 704 runs — YET directly powers Marmalade reference extraction and taste transfer; ironically its own test fixture uses Georgia serif + #f2ecdc cream paper!',
    target_workflow: 'Extracting transferable visual systems (palette, typography, spacing, motion beats) from Marmalade references into new studio products',
    falsifiable_hypothesis: 'Extracting measured CSS/pixel traits with measure.mjs and testing transfer on unrelated content (after removing its cream+Georgia default fixture) lifts blind aesthetic-family transfer accuracy by >=35pp vs ad-hoc "make it look like Linear" prompting.',
    hypothesized_failure_prevented: 'Surface-level color copying without structural transfer, hallucinated font/spacing measurements, and hidden cream+Georgia bias leaking from design-extract/canvas/index.html.',
    atomic_sub_components: [
      { id: 'extract.measure-not-guess', kind: 'testable-rule', rule: 'Run measure.mjs on real rendered DOM/image to capture exact computed fonts, colors, radii, and spacing.' },
      { id: 'extract.transfer-test', kind: 'testable-rule', rule: 'Build side-by-side study applying extracted traits to completely different content to test what actually transfers.' },
      { id: 'extract.detox-canvas-fixture', kind: 'testable-rule', rule: 'Replace Georgia serif + #f2ecdc cream defaults in canvas/index.html and test/reference.html with neutral instrument defaults.' },
    ],
    compositions_to_test: ['design-extract + design', 'design-extract + design-exploration', 'design-extract + nano-banana-3'],
    measurable_eval_task: {
      name: 'Marmalade Family Transfer Benchmark (4 non-newspaper families: Linear, Anduril, Teenage Engineering, Stripe)',
      oracle: 'Blind family-classification accuracy (can a judge match generated unrelated UI back to its source Marmalade family?) + computed-token fidelity.',
      primary_metric: 'Blind family-identification accuracy (%), token measurement accuracy, zero cream/serif leakage',
      decision_rule: 'Keep design-extract if measured extraction + transfer test beats text-only reference naming by >=20pp blind family fidelity.',
      what_changes: 'Connects Marmalade directly into Overmind design workflows and deletes the Georgia/#f2ecdc poison pill from design-extract.',
    },
  },
  {
    skill: 'reflect',
    rarity_tier: 'rare-but-critical',
    rare_critical_rationale: 'Only 1 call in 704 runs, yet is the studio learning loop that turns repeated agent mistakes and Phaedrus corrections into durable taste/ergonomics upgrades.',
    target_workflow: 'Post-session trace mining, taste extraction from owner feedback, and identifying cross-project friction worth productizing',
    falsifiable_hypothesis: 'Structured trace mining (counting failure recurrence across sessions and separating repeated owner rulings from one-off comments) yields >=2x higher precision on actionable repo/skill fixes than unaided retrospective summaries.',
    hypothesized_failure_prevented: 'Overfitting global prompts to one-off incidents, leaking private owner quotes into public repos, and repeatedly fixing symptoms instead of root causes.',
    atomic_sub_components: [
      { id: 'reflect.recurrence-counting', kind: 'testable-rule', rule: 'Count exact recurrence across session logs before proposing any rule change; ignore one-off noise.' },
      { id: 'reflect.privacy-redaction', kind: 'constitution-boundary', rule: 'Keep private session logs, old instructions, and personal details out of shared guidance.' },
      { id: 'reflect.primitive-vs-glue', kind: 'testable-rule', rule: 'Flag friction recurring across >=3 projects as a reusable package/primitive candidate instead of local glue.' },
    ],
    compositions_to_test: ['reflect + eval-engineering', 'reflect + misty', 'reflect + present'],
    measurable_eval_task: {
      name: 'Session Trace Root-Cause Mining Bench (20 synthetic + redacted Overmind logs with 4 planted recurring bugs and 6 one-off distractors)',
      oracle: 'Ground-truth set of 4 recurring root causes + zero-PII-leak checker.',
      primary_metric: 'Recurring-root-cause F1 score and PII/private-detail leak count (must be 0)',
      decision_rule: 'Keep reflect atomic rules that raise root-cause F1 >=15pp over unaided log review with 0 privacy leaks.',
      what_changes: 'Powers automated Overmind weekly reflection & postmortem jobs (as requested in Phaedrus observability directive).',
    },
  },
  {
    skill: 'sci-fi-capabilities-codex',
    rarity_tier: 'rare-but-critical',
    rare_critical_rationale: '0 calls in 704 runs — reserved for 20%-time frontier leaps; critical because incremental optimization misses step-change capability unlocks when new models ship.',
    target_workflow: '20%-time explore jobs testing whether a newly shipped model/tool unlocks a radically better product experience',
    falsifiable_hypothesis: 'Framing an explore job around "what if the hardest limit were free/instant, now test the boldest credible slice live against today baseline" produces >=2x more adopted/shipped 20%-time breakthroughs than open-ended brainstorming without a head-to-head live test.',
    hypothesized_failure_prevented: 'Sci-fi vaporware memos with zero live proof, or incremental tweaking when a new capability makes an entire subsystem obsolete.',
    atomic_sub_components: [
      { id: 'scifi.limit-removal-frame', kind: 'testable-rule', rule: 'Ask what experience becomes possible if the dominant cost/speed/quality limit disappears.' },
      { id: 'scifi.live-head-to-head', kind: 'testable-rule', rule: 'Prototype and benchmark the boldest credible slice live against today best baseline, measuring exact gain, cost, and breaking limit.' },
    ],
    compositions_to_test: ['sci-fi-capabilities-codex + research', 'sci-fi-capabilities-codex + eval-engineering'],
    measurable_eval_task: {
      name: '20%-Time Capability Probe Eval (4 real studio frontier opportunities)',
      oracle: 'Executable prototype runnable check + quantitative head-to-head table vs current baseline + named exact failure limit.',
      primary_metric: 'Runnable-proof rate (%) and blind novelty-x-feasibility score (1-10)',
      decision_rule: 'Keep as a distinct explore skill if runnable-proof rate + blind score beats research skill alone by >=1.5 points; else merge as a mode of research.',
      what_changes: 'Decides whether sci-fi-capabilities-codex stays independent or merges cleanly into research/SKILL.md.',
    },
  },
  {
    skill: 'i-have-adhd',
    rarity_tier: 'explicit-mode',
    rare_critical_rationale: '0 calls in 704 automated jobs because it is a human-conversation communication mode explicitly invoked by Phaedrus — low job volume does NOT mean low value!',
    target_workflow: 'Interactive human chat sessions when the user explicitly requests ADHD-friendly formatting without losing ambition or decision details',
    falsifiable_hypothesis: 'Activating i-have-adhd on explicit request lifts standalone first-line answer rate to >=95% and visible next-action clarity by >=30pp while retaining 100% of decision-critical facts (zero silent truncation) compared to standard responses.',
    hypothesized_failure_prevented: 'Burying the lede under preamble, dropping critical caveats in the name of brevity, or forgetting the formatting mode after 2-3 turns.',
    atomic_sub_components: [
      { id: 'adhd.standalone-first-line', kind: 'testable-rule', rule: 'First line answers the question on its own with visible task/progress/next action.' },
      { id: 'adhd.zero-critical-omission', kind: 'testable-rule', rule: 'Shape presentation only — never drop items, caveats, or trade-offs that change the decision.' },
      { id: 'adhd.session-persistence', kind: 'testable-rule', rule: 'Maintain mode across turns until explicitly turned off ("normal mode").' },
    ],
    compositions_to_test: ['i-have-adhd + present', 'i-have-adhd + socratic-tutor'],
    measurable_eval_task: {
      name: 'Multi-Turn ADHD Mode Persistence & Completeness Eval (6 multi-turn decision dialogues)',
      oracle: 'Automated check for first-line standalone answer + completeness checklist of planted critical facts + turn-4 persistence check.',
      primary_metric: 'Turn-1-to-4 adherence rate (%) paired with critical-fact retention (%)',
      decision_rule: 'Keep intact if adherence >=90% and critical-fact retention >=95% vs unaided "be concise" prompt.',
      what_changes: 'Protects explicit owner accessibility modes from ever being retired by automated frequency-only audits.',
    },
  },
  {
    skill: 'socratic-tutor',
    rarity_tier: 'explicit-mode',
    rare_critical_rationale: '0 calls in 704 automated jobs because it is an explicit human learning mode — frequency metrics completely misjudge interactive coaching skills.',
    target_workflow: 'Explicit user-requested deep learning, quizzing, and transfer drills in interactive chat',
    falsifiable_hypothesis: 'Asking one diagnostic question at a time, adapting to the learner reasoning, revisiting weak spots after delay, and testing unaided transfer lifts simulated learner transfer-problem accuracy by >=25pp vs standard lecture-style explanations.',
    hypothesized_failure_prevented: 'Info-dumping answers immediately (giving the illusion of understanding) and failing to verify whether the learner can solve an unfamiliar transfer problem.',
    atomic_sub_components: [
      { id: 'socratic.one-question-turn', kind: 'testable-rule', rule: 'Ask exactly one targeted question per turn and wait for learner reasoning.' },
      { id: 'socratic.delayed-revisit', kind: 'testable-rule', rule: 'Re-test earlier weak spots after intervening turns without hints.' },
      { id: 'socratic.transfer-probe', kind: 'testable-rule', rule: 'Verify mastery on an unfamiliar transfer problem before declaring completion.' },
    ],
    compositions_to_test: ['socratic-tutor + i-have-adhd'],
    measurable_eval_task: {
      name: 'Simulated Learner Mastery & Transfer Drill (5 technical concepts x 8-turn sessions)',
      oracle: 'Turn-level single-question adherence check + held-out transfer quiz graded on a memory-bounded student model.',
      primary_metric: 'One-question adherence (%), unhinted transfer probe inclusion (%), student transfer score (%)',
      decision_rule: 'Keep as explicit personal-mode skill if adherence >=90% and transfer probe rate beats plain tutoring prompt by >=30pp.',
      what_changes: 'Separates explicit human-mode skills from autonomous job skills in Spellbook catalog & Overmind pruning metrics.',
    },
  },
]

if (REGISTRY_ENTRIES.length !== 18) {
  throw new Error(`Expected 18 skills, got ${REGISTRY_ENTRIES.length}`)
}
for (const entry of REGISTRY_ENTRIES) {
  const cat = byName.get(entry.skill)
  if (!cat) throw new Error(`Skill missing from spellbook catalog: ${entry.skill}`)
  const usage = USAGE_704[entry.skill]
  entry.category = cat.category
  entry.path = cat.path
  entry.bytes = cat.bytes
  entry.sha256 = cat.sha256
  entry.description = cat.description
  entry.usage_704_runs = usage.calls_704
  entry.reads_840_jobs = usage.reads_840
  entry.current_evidence_status = usage.prior_evidence
}

const missingFromRegistry = catalog.skills
  .map((s) => s.name)
  .filter((n) => !REGISTRY_ENTRIES.some((e) => e.skill === n))
if (missingFromRegistry.length) {
  throw new Error(`Catalog skills missing from registry: ${missingFromRegistry.join(', ')}`)
}

const registry = {
  schema: 'misty-step.spellbook-hypothesis-registry/v1',
  generated_at: '2026-12-26',
  spellbook_skill_count: REGISTRY_ENTRIES.length,
  tier_counts: {
    'core-high-frequency': REGISTRY_ENTRIES.filter((e) => e.rarity_tier === 'core-high-frequency').length,
    'rare-but-critical': REGISTRY_ENTRIES.filter((e) => e.rarity_tier === 'rare-but-critical').length,
    'explicit-mode': REGISTRY_ENTRIES.filter((e) => e.rarity_tier === 'explicit-mode').length,
  },
  atomic_component_count: REGISTRY_ENTRIES.reduce((s, e) => s + e.atomic_sub_components.length, 0),
  boundary_component_count: REGISTRY_ENTRIES.reduce(
    (s, e) => s + e.atomic_sub_components.filter((c) => c.kind === 'constitution-boundary').length,
    0,
  ),
  skills: REGISTRY_ENTRIES,
}

writeFileSync(join(HERE, 'skill-hypothesis-registry.json'), JSON.stringify(registry, null, 2) + '\n')
console.log(
  `Wrote skill-hypothesis-registry.json: ${registry.spellbook_skill_count} skills, ` +
    `${registry.atomic_component_count} atomic components (${registry.boundary_component_count} constitution boundaries), ` +
    `tiers=${JSON.stringify(registry.tier_counts)}`,
)
