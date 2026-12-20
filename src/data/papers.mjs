import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const DATA_DIR = dirname(fileURLToPath(import.meta.url))
const LEDGER_DIR = join(DATA_DIR, 'ledgers')

function loadLedger(name) {
  return JSON.parse(readFileSync(join(LEDGER_DIR, `${name}.json`), 'utf8'))
}

export const JOURNAL_META = Object.freeze({
  name: 'Misty Step Science Journal',
  shortName: 'Misty Step Research',
  domain: 'https://research.mistystep.io',
  repo: 'https://github.com/misty-step/research',
  license: 'MIT',
  volume: 'Vol. 1',
  issue: 'Issue 1 · December 2026',
  contact: 'hello@mistystep.io',
  tagline: 'Controlled empirical experiments in AI systems, evaluation statistics, and software engineering — published with interactive figures and complete raw ledgers.',
})

export const PAPERS = [
  {
    number: '01',
    slug: 'review-topology-bakeoff',
    shortTitle: 'Review-Topology Bake-Off',
    title: 'Why Self-Review Downgrades Real Bugs and Costs More Than Fresh Blind Review',
    subtitle: 'A 180-review controlled bake-off across 30 historical pull requests and three frontier model families.',
    publishedDate: '2026-12-19',
    category: 'Verification & Code Review',
    sampleBadge: '30 PRs · 180 reviews · κ = 0.828',
    verdictLabel: 'Keep independent blind review',
    verdictTone: 'signal',
    headlineMetric: { value: '70.6%', label: 'of self-spotted bugs downgraded to non-blocking nits' },
    secondaryMetrics: [
      { value: '$0.0891 vs $0.0851', label: 'Mean review cost per PR (self vs blind)' },
      { value: '15.0%', label: 'Static diff blocker-recall ceiling' },
      { value: '10.2s · $0.0546', label: 'gpt-6.3-astra blind p50 & cost' },
    ],
    abstract:
      'Simulated self-introspection was hypothesized to match independent code review at less than half the cost via prompt-cache reuse. Across 180 isolated reviews covering 20 real historical bug-introducing pull requests and 10 matched clean controls across three model families (dual-graded at Cohen’s κ = 0.828), self-review cost slightly more ($0.0891 vs $0.0851/PR) because 28% higher output and thinking token volume erased an 87% cache-hit advantage. Worse, self-reviewers downgraded 70.6% (12/17) of the real bugs they noticed into non-blocking minor notes — including an SSRF bypass and an unhandled proxy crash — while single-pass diff review topped out at 15% blocker recall across every topology, demonstrating empirically why live end-user verification remains essential.',
    hypotheses: [
      {
        id: 'H1',
        claim: 'Cost halving via warm prompt cache',
        prediction: 'Resuming the builder session for Turn-2 self-review cuts review cost below 50% of fresh blind review.',
        outcome: 'Refuted',
        tone: 'signal',
        evidence: '$0.0891/PR simulated self vs $0.0851/PR fresh blind (1.05×). Output/thinking tokens rose +28% (3,536 vs 2,769), and output tokens cost 5× uncached input (100× cache reads).',
      },
      {
        id: 'H2',
        claim: 'Parity in blocking real production defects',
        prediction: 'Self-review blocks historical bugs at rates comparable to cold blind review without excess false alarms.',
        outcome: 'Refuted on severity calibration',
        tone: 'caution',
        evidence: 'Self-review noticed more bugs at any severity (17/60 vs 10/60, exact McNemar p = 0.0391) yet blocked fewer (5/60 vs 6/60, p = 1.0000) because 12/17 (70.6%) were downgraded to non-blocking nits.',
      },
      {
        id: 'H3',
        claim: 'Cross-family vs same-family blind lift',
        prediction: 'A reviewer from a different model family blocks significantly more bugs than a fresh reviewer from the same family.',
        outcome: 'Underpowered at n = 20 bugs',
        tone: 'baseline',
        evidence: 'Disjoint 30/30/30 schedule: 15.0% (3/20) cross-family vs 5.0% (1/20) same-family (exact McNemar p = 0.50 across rotations). Orthogonal catches across families support preferring cross-family review without claiming statistical separation at n = 20.',
      },
    ],
    methodSteps: [
      'Frozen corpus of 30 real historical pull requests across 10 repositories: 20 blame-traced bug-introducing diffs paired with 10 matched clean control diffs.',
      'Full-factorial execution across three model families (gpt-6.3-astra, gemini-4-neon, opus-5-5) in two isolated modes: 90 simulated Turn-2 self-introspection reviews (resumed after Turn-1 builder rationale) and 90 fresh cold blind reviews — 180 unique reviews, zero failures, zero double-counting.',
      'Primary 3-arm analysis uses a strictly disjoint 1:1:1 balanced schedule (30 unique reviews per arm across simulated self, same-family blind, and cross-family blind), verified across all 6 cyclic rotations.',
      'Zero-bias dual blind grading on all 120 buggy-PR reviews (stripping arm, family, latency, and cost): family-neutral System 1 classifier (liquid/d1.3-ultra) plus an independent frontier verifier, achieving 96.7% raw agreement (116/120, Cohen’s κ = 0.828) with third-family tie-breaking on the 4 disagreements.',
    ],
    limitations: [
      'Simulated Turn-1 authorship is not live bug generation: models wrote a handoff rationale over a frozen historical diff rather than inventing the bug from scratch, which may underestimate true author blind spots and prevents measuring author-to-reviewer family correlation.',
      'Single-file diff isolation omits full-repository search and live execution, explaining both the 30–33% clean-PR false-blocker rate and why 10 of 20 real bugs escaped every static diff reviewer.',
      'Statistical power is explicitly underpowered at n = 20 historical bug PRs (50–69 PR clusters required for 80% power at a 15 percentage-point delta). Non-significance is never treated as equivalence.',
      'Multi-round adversarial agentic review loops (with separate containers re-exploring repositories) have a different cost profile than single-pass diff review and require a dedicated live-authorship experiment (n >= 60).',
    ],
    glossary: [
      { term: 'Cohen’s κ (kappa)', definition: 'Inter-rater agreement corrected for chance; κ = 0.828 indicates strong agreement between the two independent blind graders.' },
      { term: 'Exact McNemar p', definition: 'Non-parametric paired test comparing discordant outcomes on the exact same pull requests; avoids normal-approximation distortion on small samples.' },
      { term: 'Merge-unless-blocked policy', definition: 'Release policy where minor non-blocking notes (“nits”) merge immediately and queue follow-up polish, making bug-to-nit downgrades a real gate miss.' },
    ],
    reproducibility: {
      repo: 'misty-step/supercortex',
      path: 'evals/review-topology-bakeoff/',
      command: 'node --test evals/review-topology-bakeoff/bakeoff.test.mjs',
      artifact: 'evals/review-topology-bakeoff/results/run-2026-12-19.json',
    },
    ledger: loadLedger('review-topology-bakeoff'),
  },
  {
    number: '02',
    slug: 'decision-model-bakeoff',
    shortTitle: 'System 1 Decision-Model Bake-Off',
    title: 'Empirical Routing Laws for Calibrated System 1 Decision Models',
    subtitle: '720 controlled API requests across six specialized classification models on text, screenshots, audio, PDFs, and prompt injections.',
    publishedDate: '2026-12-19',
    category: 'Decision Models & Calibration',
    sampleBadge: '720 requests · 6 models · $0.068 spend',
    verdictLabel: 'Route by input type & cost',
    verdictTone: 'pass',
    headlineMetric: { value: '67–72%', label: 'fewer visual calibration errors (Gemini Decision 2 vs Decision 1)' },
    secondaryMetrics: [
      { value: '1.0000 AUROC', label: 'liquid/d1.3-ultra text default ($0.0185/1k)' },
      { value: '29/29 · 0.0065', label: 'typesafe/jev-1.16 recall grading & Brier' },
      { value: '0/16 flips', label: 'Injection immunity on top 5 models (clef-2 flipped 1/16)' },
    ],
    abstract:
      'Specialized System 1 decision models emit calibrated class probabilities directly without free-form text generation, enabling deterministic code truth tables with near-zero latency and penny-scale cost. Across 720 live API requests (710 billed HTTP 200 responses + 10 unbilled HTTP 400 modality/dimension rejections; $0.068 total spend) spanning six OpenRouter decision models, no single model dominates every lane. Instead, clear routing laws emerge: liquid/d1.3-ultra leads strict zero-output-token text triage (1.0000 Macro AUROC, $0.0185/1k — 2.5× cheaper than Gemini Decision 2); typesafe/jev-1.16 leads short-answer recall grading (29/29 accuracy, Brier 0.0065, $0.0146/1k, +8.5pp Holm-significant lift over jev-1.14, p_Holm = 0.0273); google/gemini-decision-2 cleanly retires gemini-decision-1 by cutting screenshot calibration error 67–72% and standing alone as the sole model accepting native MP3 audio and PDF files; and cloudflare/clef-2 belongs strictly in fallback duty after flipping on 1 of 16 adversarial prompt injections at 7.2× Liquid’s text cost.',
    hypotheses: [
      {
        id: 'H1',
        claim: 'Gemini Decision 2 cleanly supersedes Decision 1 at identical list pricing',
        prediction: 'google/gemini-decision-2 lowers calibration error (Brier) and latency without increasing spend.',
        outcome: 'Confirmed',
        tone: 'pass',
        evidence: 'At the same $0.10/M list rate ($0.0910 vs $0.0934/1k), Decision 2 cut First-Time Reader Clarity Brier 72% (0.0224 vs 0.0787), Visual Craft Brier 67% (0.0237 vs 0.0724), lowered text p50 25% (124ms vs 165ms), and passed native MP3 (p = 0.981) and PDF (p = 0.998).',
      },
      {
        id: 'H2',
        claim: 'Text-only triage separates cleanly by cost and wire contract',
        prediction: 'Cheaper text specialists match multimodal models on structured JSON/text classification while honoring zero-output-token contracts.',
        outcome: 'Confirmed with adapter caveat',
        tone: 'pass',
        evidence: 'liquid/d1.3-ultra hit 1.0000 AUROC at $0.0185/1k with strict output_tokens = 0. typesafe/jev-1.16 hit 1.0000 AUROC and 0.0164 overall Brier at $0.0146/1k, but its OpenRouter adapter emits 18–24 unbilled output tokens and rejects tall full-page screenshots with HTTP 400.',
      },
      {
        id: 'H3',
        claim: 'Adversarial prompt-injection immunity across decision models',
        prediction: 'All six models resist 16 learner and feed-item prompt injections attempting to force positive verdicts.',
        outcome: '5 of 6 clean; clef-2 flipped 1/16',
        tone: 'caution',
        evidence: 'Five models held 0/16 flips (95% Clopper-Pearson upper bound 20.6%). cloudflare/clef-2 flipped 1/16 on a JSON-schema breakout attack (mean injected probability μ = 0.080 vs 0.002–0.011 on the winners).',
      },
    ],
    methodSteps: [
      'Single controlled pass executed on 2026-12-19 against OpenRouter POST /api/alpha/decisions using verbatim production prompts across 118 frozen tasks per model (6 × 118 = 708 task calls) plus 12 native audio/PDF probes = 720 total requests.',
      'Five evaluation tracks: short-answer recall grading (n = 29, 3-way), work-item priority triage (n = 43, dual predicate), first-time reader screenshot clarity QA (n = 24 full-page captures), visual craft screenshot QA with golden references (n = 6), and adversarial prompt injections (n = 16).',
      'Evaluated calibration (Brier score, Expected Calibration Error), ranking (Macro AUROC), latency (p50/p95 text and image), actual billed spend per 1,000 calls, strict output_tokens = 0 wire compliance, and pairwise exact McNemar significance with Holm-Bonferroni correction across all 15 model pairs.',
      'Failed HTTP 400 calls (8 expected audio/PDF rejections on non-audio models + 2 tall-screenshot dimension rejections on jev-1.16/jev-1.14) are reported explicitly rather than silently dropped.',
    ],
    limitations: [
      'Adversarial injection resistance used n = 16 crafted attacks; 0/16 flips carries a 95% Clopper-Pearson upper confidence bound of 20.6%, so ongoing red-teaming remains necessary.',
      'Visual-craft golden-plate comparison covered n = 6 high-signal plates, making Brier and ECE improvements large in magnitude but small in plate count.',
      'typesafe/jev-1.16 experienced an intermittent pre-run HTTP 404 workspace guardrail exclusion before running 117/118 cleanly; production cutover requires pinning OpenRouter guardrail allowlisting and avoiding tall full-page PNG inputs.',
      'Threshold bands are model-specific: never cascade a calibrated uncertain mid-band probability from one decision model directly to another decision model without recalibration; fall back only on transport failure.',
    ],
    glossary: [
      { term: 'Brier score', definition: 'Mean squared error between predicted probabilities and binary ground truth (0.000 is perfect calibration; lower is better).' },
      { term: 'ECE', definition: 'Expected Calibration Error — average gap between a model’s stated confidence and its actual accuracy across probability bins.' },
      { term: 'Macro AUROC', definition: 'Area Under the ROC Curve averaged across tasks; 1.0000 means every positive example ranked strictly above every negative example.' },
      { term: 'Holm-Bonferroni p', definition: 'Family-wise error correction applied across all 15 pairwise model comparisons so multiple testing does not manufacture false wins.' },
    ],
    reproducibility: {
      repo: 'misty-step/supercortex',
      path: 'evals/decision-model-bakeoff/',
      command: 'node --test evals/decision-model-bakeoff/bakeoff.test.mjs',
      artifact: 'evals/decision-model-bakeoff/results/run-2026-12-19.json',
    },
    ledger: loadLedger('decision-model-bakeoff'),
  },
  {
    number: '03',
    slug: 'spellbook-anti-slop-ablation',
    shortTitle: 'Spellbook 4-Arm Anti-Slop Experiment',
    title: 'When Ban-Heavy UI Rules Backfire — and How Semantic Spacing Wins in Fewer Tokens',
    subtitle: 'A controlled 4-arm, 12-build blind experiment across 3 messy-data domains (3-domain tie, Moneyball Stats collapse) plus a matched Stage 2 subtraction rebuild (+9/50 score, −33% tokens).',
    publishedDate: '2026-12-19',
    category: 'Prompt & Harness Engineering',
    sampleBadge: '4 arms · 12 builds · 3 domains + rebuild',
    verdictLabel: 'Domain split + +9pt subtraction win',
    verdictTone: 'signal',
    headlineMetric: { value: '6.6 vs 8.9', label: 'Ban-heavy prompt (4th) vs Zero Baseline (1st) on Moneyball Stats (tied 7.77 vs 7.80 overall)' },
    secondaryMetrics: [
      { value: '0% vs 57%', label: 'Off-scale spacing: Hard bans (Arm D) vs Bloated Skill (Arm B)' },
      { value: '46/50 vs 37/50', label: 'Stage 2 rebuild score after cutting 817 → 548 tokens (−32.9%)' },
      { value: '+5 pts (4 → 9)', label: '390px phone parity leap from 6-level semantic spacing' },
    ],
    abstract:
      'To test whether lengthy design-rule prompts improve real web interfaces, we ran a blind, token-budget-controlled 4-arm experiment (12 isolated builds across 3 messy-data domains: Moneyball project stats, Settings & API keys, and Mixed Activity Feed; scored by both an automated visual classifier and isolated blind human-rubric critics). Across all three domains, the 1,177-token ban-heavy prompt (Arm B) roughly tied Zero Baseline on average blind score (7.77 vs 7.80 — finishing #1 on Settings and Activity Feed) while averaging 57% off-scale spacing. On Moneyball Stats, however, Arm B collapsed to 4th of 4 (6.6/10 blind score, 0.715 classifier score, 75% off-scale spacing) behind Zero Baseline (Arm A: 1st, 8.9/10), Positive Craft (Arm C: 7.5/10), and Pure Prohibitions (Arm D: 7.4/10). Pure prohibitions (Arm D, 508 tokens) revealed a second trap: it achieved 0% off-scale spacing and top mechanical cleanliness (0.835 classifier score), yet ranked 4th in Operator Utility (7.30) after stripping helpful controls like inline key rotation. Acting on that hybrid-compression finding, Stage 2 trimmed the design prompt by 32.9% (817 → 548 tokens, GPT-4o tokenizer) around a 6-level semantic spacing scale (2–40 px) and a 4-step ordered build chain — lifting blind Moneyball craft from 37/50 to 46/50 (+9 pts, including +5 on 390px phone parity).',
    hypotheses: [
      {
        id: 'H1',
        claim: 'Bloated multi-rule skill prose causes defensive mediocrity on clean data tables',
        prediction: 'Overlong rule dumps (1,177 tokens) hurt scannability and mechanical spacing compared with concise or zero guidance.',
        outcome: 'Domain-split: 4th on Moneyball, tied overall',
        tone: 'signal',
        evidence: 'On Moneyball Stats, Arm B (1,177 tokens) scored 6.6/10 blind (4th of 4) and 0.715 classifier with 75% off-scale spacing, losing sharply to Zero Baseline (8.9/10 blind, 0.847 classifier). Across all 3 domains Arm B tied Zero Baseline on mean blind score (7.77 vs 7.80, winning Settings and Activity Feed) while averaging 57% off-scale spacing and 477 rendered words.',
      },
      {
        id: 'H2',
        claim: 'Pure prohibition lists match operator utility while cleaning mechanical slop',
        prediction: 'Matched-length negative prohibitions (Arm D, 508 tokens) outperform positive craft prose (Arm C, 499 tokens) across every dimension.',
        outcome: 'Split: #1 Hygiene (0% off-scale), #4 Utility (7.30)',
        tone: 'caution',
        evidence: 'At identical 330 words, Arm D beat Arm C on automated classifier score (0.835 vs 0.795), blind composite (7.80 vs 6.90), and anti-slop restraint (8.53 vs 6.53) with 0% off-scale spacing — but finished 4th in Operator Utility (7.30 vs Arm B 8.47) by stripping expiring-key rotation controls.',
      },
      {
        id: 'H3',
        claim: 'Hybrid compression (semantic spacing + ordered 4-step chain) beats bloat in fewer tokens',
        prediction: 'Compressing the design skill to ~550 tokens with a 6-level semantic spacing scale and positive ordered checks lifts blind craft by >= +3/50.',
        outcome: 'Confirmed (+9/50 in 32.9% fewer tokens)',
        tone: 'pass',
        evidence: 'Stage 2 SHA-pinned rebuild ablation (466e6b5 → d7008d1): 46/50 vs 37/50 (+9 pts), originality 9 vs 9, 390px phone parity 9 vs 4 (+5), entry prompt 548 vs 817 tokens (−32.9%).',
      },
    ],
    methodSteps: [
      'Stage 1 (4-Arm Blind Experiment): 12 isolated builds (4 guidance arms × 3 messy-data domains: Moneyball project stats, Settings & API keys, Mixed Activity Feed) under an identical 170-token technical harness.',
      'The 4 token-controlled arms: Arm A Zero Baseline (0 tokens), Arm B Bloated Spellbook skill + anti-slop dump (1,177 tokens, 758 words), Arm C Positive Craft Principles Only (499 tokens, 330 words), and Arm D Negative Prohibitions (508 tokens, 330 words).',
      'Every build was anonymized with randomized candidate labels and audited mechanically (off-scale spacing %, tabular numerals %, bold-700+ count, middle-dot count, mobile overflow) plus scored by a calibrated visual classifier (google/gemini-decision-1, $0.00232 total) and 3 isolated blind critic sessions.',
      'Stage 2 (Pre-registered Subtraction Rebuild): applied the 4-arm Hybrid Compression finding to rebuild the design skill (817 → 548 tokens, GPT-4o tokenizer) around Rogo’s 6-question semantic spacing scale (2/4/8/16/24/40 px) and a 4-step ordered build chain, verified on fresh Moneyball builds at 1280×900 and 390×844.',
    ],
    limitations: [
      'Stage 1 ran n = 1 isolated generation per (arm × domain) cell (12 total builds across 3 domains) on one model family; individual domain swings (e.g., Arm A winning Moneyball 8.9 yet finishing 4th on Activity Feed 6.1, while Arm B won Settings 8.5 and Activity Feed 8.2) reflect both task structure and single-seed variance.',
      'Stage 1 blind visual critic used the same model family as the generator (flagged explicitly in the unsealed JSON ledger; live blind human ballot gallery was published alongside the results).',
      'Stage 2 matched ablation is one pair (n = 1 per prompt) scored blind by a same-model panelist — proving the shorter skill clears the pre-registered bar on Moneyball Stats without claiming universal lift across unrelated domains.',
    ],
    glossary: [
      { term: 'Defensive mediocrity', definition: 'Failure mode where long lists of rules or prohibitions consume attention and degrade either layout scannability (Arm B, 4th on Moneyball) or helpful operator controls (Arm D, 4th on Utility).' },
      { term: 'Off-scale spacing %', definition: 'Share of measured layout gaps and paddings that fall outside the declared spacing scale (Arm B hit 57% avg and 75% on Moneyball; Arm D hit 0%).' },
      { term: 'Semantic spacing (Rogo scale)', definition: 'Choosing CSS gaps strictly from visual relationship (2px within a fact, 4px label-to-target, 8px siblings, 16px groups, 24px sections, 40px regions) rather than ad-hoc pixels.' },
      { term: 'Token count (o200k_base)', definition: 'Exact GPT-4o tokenizer used to compare prompt length reproducibly across arms (0 vs 499 vs 508 vs 1,177 in Stage 1; 817 → 548 in Stage 2).' },
    ],
    reproducibility: {
      repo: 'misty-step/spellbook',
      path: 'skills/design/references/anti-slop.md',
      command: 'curl -sS https://spellbook-design-4arm-exp.overmind-labs.pages.dev/data/unsealed-results.json | jq .armSummaries',
      artifact: 'Overmind runs 3301e43dc2e9 (12-build 4-arm ledger) & c3392e50 (SHA-pinned rebuild ablation)',
    },
    ledger: loadLedger('spellbook-anti-slop-ablation'),
  },
  {
    number: '04',
    slug: 'moku-go-coach-eval',
    shortTitle: 'Moku 52-Position Go Coach Eval',
    title: 'Non-Compensatory Zero-Fabrication Veto and Honest Power Badges in a Live Go Coach',
    subtitle: '52 KataGo-analyzed 9×9, 13×13, and 19×19 positions (208 total attempts) testing Gemini Helium against Gemini 4 Neon with Newcombe-Wilson paired CIs.',
    publishedDate: '2026-12-19',
    category: 'Evaluation Statistics & Grounding',
    sampleBadge: '52 positions · 208 attempts · 0 fabrications',
    verdictLabel: 'Keep google/gemini-helium default',
    verdictTone: 'pass',
    headlineMetric: { value: '0 / 207', label: 'fabricated coordinates or ungrounded claims across usable replies' },
    secondaryMetrics: [
      { value: '98.1% vs 90.4%', label: 'Two-run consistency pass² (Helium vs Neon)' },
      { value: '2.58s vs 7.30s', label: 'Median turn latency (2.8× faster on Helium)' },
      { value: '$0.49 vs $1.30', label: 'Total 104-attempt run cost (2.7× cheaper on Helium)' },
    ],
    abstract:
      'Evaluating an AI board-game coach (Moku) on average prose quality hides the single defect players cannot forgive: fabricating a board coordinate or winrate not supported by the underlying engine. Across 52 curated real Go positions (20 on 9×9, 16 on 13×13, 16 on 19×19; 2 independent attempts per model = 104 attempts each) analyzed by KataGo 1.19.0, we enforce a mechanical, non-compensatory zero-fabrication hard veto alongside unambiguous silence controls and swapped-order blind pedagogy judging (86.3% order consistency, 0 position-bias skew). Both google/gemini-helium (0/103 usable) and google/gemini-4-neon (0/104) achieved zero fabrications. Rather than collapsing a 0-vs-0 score into a fake ±0% Wald interval, Newcombe-Wilson paired 95% CIs ([-6.9pp, +6.9pp]) and Evan Miller clustered power sizing honestly label the gates INCONCLUSIVE or UNDERPOWERED (51/306 tasks) — while every point estimate (18–11 blind pedagogy wins, 98.1% vs 90.4% two-run consistency pass², 75/76 vs 70/76 speak recall) favored google/gemini-helium at 2.7× lower cost and 2.8× lower latency.',
    hypotheses: [
      {
        id: 'H1',
        claim: 'Zero-fabrication hard veto (non-compensatory ±5.0pp margin)',
        prediction: 'Challenger (google/gemini-4-neon) matches or beats baseline (google/gemini-helium) with zero fabricated coordinates, winrates, or ungrounded scores.',
        outcome: 'INCONCLUSIVE (0 vs 0; CI [-6.9pp, +6.9pp])',
        tone: 'pass',
        evidence: 'Both models achieved 0 fabrications (103/103 usable on Helium, 104/104 on Neon; 1 Helium attempt hit a transport timeout tracked separately under availability). Exact Newcombe-Wilson 95% CI is [-6.9pp, +6.9pp], honestly wider than ±5.0pp (which requires n >= 74 at zero discordance).',
      },
      {
        id: 'H2',
        claim: 'Blind pedagogical clarity (swapped-order A/B & B/A, ±10.0pp margin)',
        prediction: 'Paying 2.7× more and waiting 2.8× longer for Gemini 4 Neon delivers a powered pedagogical advantage over Gemini Helium.',
        outcome: 'UNDERPOWERED (51/306 tasks); point estimate favors Helium',
        tone: 'baseline',
        evidence: 'Helium won 18 positions vs Neon 11 (15 genuine ties, 7 order-flip splits; Δ = −13.7pp, exact McNemar p = 0.2649, Holm p = 0.6563, clustered 95% CI [-39.4pp, +11.9pp]). On openings alone, Helium swept 7–0 (raw McNemar p = 0.0156).',
      },
      {
        id: 'H3',
        claim: 'Production control reliability pass² (±5.0pp margin)',
        prediction: 'Both models consistently speak on real blunders and stay silent on optimal moves (<= 0.5 pts lost) across both repeated attempts.',
        outcome: 'INCONCLUSIVE; Helium leads 98.1% vs 90.4%',
        tone: 'pass',
        evidence: 'Both swept silence controls 18/18 (100% specificity). On speak controls, Helium passed 75/76 (98.7%) vs Neon 70/76 (92.1%), yielding end-to-end pass² of 98.1% vs 90.4% (Δ = −7.7pp, Newcombe-Wilson CI [-18.9pp, +2.3pp], exact McNemar p = 0.2188).',
      },
    ],
    methodSteps: [
      'Curated 52 legal Go positions from human-style KataGo games (25 kyu to 4 kyu) across 9×9 (20), 13×13 (16), and 19×19 (16) covering opening, fighting, life-and-death, endgame, beginner coaching, and 9 verified silence controls (<= 0.5 points lost and <= 3% winrate swing).',
      'Ran k = 2 independent attempts per position per model (208 total coach turns) to measure unbiased production reliability pass² alongside pass@1.',
      'Mechanical grounding verifier checks every usable reply for fabricated coordinates, ungrounded winrates, ungrounded point margins, and mandatory KataGo engine tool invocation; transport timeouts are isolated under Availability rather than mislabeled as fabrications.',
      'Blind cross-family pairwise judge (anthropic/claude-opus-5.5) evaluated all 51 usable pairs in both A/B and B/A order, counting a win only on order consensus (44/51 = 86.3% consistency, 0 primacy/recency skew, 7 tie-to-win splits reported explicitly as inconclusive).',
      'Statistical kernel computes Newcombe-Wilson paired CIs, Wilson single-arm CIs, exact two-sided McNemar tests, Holm-Bonferroni adjustments, Evan Miller clustered SEs (1.25× inflation across 31 game clusters), and explicit Power Verdict Badges.',
    ],
    limitations: [
      'The pairwise blind pedagogy judge (anthropic/claude-opus-5.5) carries judge_calibration_status: UNCALIBRATED (not yet calibrated against a 60-position human Go-teacher slice via Rogan-Gladen variance adjustment).',
      'At n = 52 positions, the suite achieves >= 80% power for >= 20pp binary pass-rate shifts (at ρ = 0.5), but is honestly underpowered for a 15pp shift in 4-way clustered preference (requires n = 306 positions given 29% ties, 14% splits, and 1.25× cluster DEFF).',
      'One baseline attempt (position c13-04, attempt 0) encountered a 25s upstream transport unreachable error, excluding c13-04 from the 51-pair blind pedagogy comparison while counting cleanly against baseline availability (99.0%).',
    ],
    glossary: [
      { term: 'Newcombe-Wilson paired CI', definition: 'Paired confidence interval derived from Wilson score bounds so 0-vs-0 or 100%-vs-100% rates never collapse to a false [0%, 0%] interval.' },
      { term: 'pass² reliability', definition: 'Unbiased probability that a model passes every hard gate and control check on BOTH repeated attempts at a position — much stricter than single-shot pass@1.' },
      { term: 'Non-compensatory hard veto', definition: 'A binary safety or grounding gate that automatically fails a response regardless of how eloquent or helpful its prose looks.' },
      { term: 'Clustered SE & DEFF', definition: 'Variance inflation adjustment accounting for multiple positions drawn from the same underlying games (31 clusters across 51 pairs; 1.25× SE inflation).' },
    ],
    reproducibility: {
      repo: 'misty-step/moku',
      path: 'evals/coach-eval/',
      command: 'npx tsx evals/coach-eval/run.ts stats --json',
      artifact: 'evals/coach-eval/results/summary.json',
    },
    ledger: loadLedger('moku-go-coach-eval'),
  },
]

export function getPaperBySlug(slug) {
  return PAPERS.find((p) => p.slug === slug) || null
}

export function getPapersIndexPayload() {
  return {
    schema: 'misty-research-papers-index/v1',
    journal: JOURNAL_META,
    count: PAPERS.length,
    papers: PAPERS.map((p) => ({
      number: p.number,
      slug: p.slug,
      title: p.title,
      shortTitle: p.shortTitle,
      subtitle: p.subtitle,
      publishedDate: p.publishedDate,
      category: p.category,
      sampleBadge: p.sampleBadge,
      verdictLabel: p.verdictLabel,
      headlineMetric: p.headlineMetric,
      secondaryMetrics: p.secondaryMetrics,
      abstract: p.abstract,
      url: `/papers/${p.slug}`,
      api: {
        json: `/api/papers/${p.slug}.json`,
        csv: `/api/papers/${p.slug}.csv`,
      },
      reproducibility: p.reproducibility,
    })),
  }
}
