# Misty Step Science Journal (`research.mistystep.io`)

1. A reader or agent can inspect the methods, limitations, data and interactive comparisons behind Misty Step’s published experiments.

Build and deploy a publication-grade scientific journal and research portal for Misty Step's controlled AI, software-factory, and product experiments — designed to make legacy academic journals look like amateur hour, while being effortlessly queryable by both humans and AI agents.

## Outcomes
1. **Distill.pub / Tufte / Manaburn Visual Craft:**
   - Warm editorial aesthetic adhering to Manaburn design laws (OS Light/Dark `prefers-color-scheme`, halftone/stipple subtlety, crisp typography, tabular numerals, optical alignment, reserved quiet zones, zero clutter, 390px mobile perfection).
   - Interactive data visualizations (confidence-interval forest plots, paired McNemar matrices, Pareto cost-vs-latency-vs-Brier scatter plots, arm comparison toggles) that are genuinely fun, insightful, and clear on first glance without assuming insider jargon.
2. **First 4 Published Empirical Papers (Real Data, Exact Scientific Method, Raw Ledgers):**
   - **Paper 01 — Review-Topology Bake-Off (`30 PRs · 180 Reviews · κ = 0.828`):** Why simulated self-review did not halve costs (`$0.0891` vs `$0.0851`), why self-review downgraded `70.6%` of spotted real bugs to non-blocking nits, why `gpt-6.3-astra` led diff review (`10.2s`, `$0.0546/PR`), and why static diff review capped at `15%` blocker recall proving live blind verification ("Done means seen") is essential.
   - **Paper 02 — System 1 Decision-Model Bake-Off (`720 Requests · 6 Models · $0.068`):** Exact empirical routing law across `liquid/d1.3-ultra` (Overmind text default, AUROC `1.0000`, `2.5x` cheaper), `typesafe/jev-1.16` (Scry text recall winner, `29/29`, Brier `0.0065`, `$0.0146/1k`), `google/gemini-decision-2` (multimodal winner cutting visual Brier `67–72%`, sole MP3/PDF passer, retiring `gemini-decision-1`), and `cloudflare/clef-2` (fallback only, `1/16` injection flip).
   - **Paper 03 — Spellbook 4-Arm Blind Anti-Slop Experiment:** Why ban-heavy rule dumps induced defensive mediocrity (finishing 4th behind Zero Baseline on Moneyball Stats) and how Rogo semantic spacing + ordered UI chains beat bloat in a shorter prompt.
   - **Paper 04 — Moku 52-Position Powered Go Coach Eval:** Exact McNemar, Wilson, and Newcombe-Wilson CIs with a non-compensatory zero-fabrication veto confirming `google/gemini-helium` achieved `0` fabrications across 52 real 9x9/13x13/19x19 positions.
3. **Human + Agent First-Class Queryability & Live Deployment:**
   - Every paper exposes its exact scientific method, hypotheses, limitations, statistical tables, and downloadable JSON/CSV raw data.
   - Route-generated `/llms.txt`, `/api/papers.json`, `/api/health` (with version), plain-English `/privacy` & `/terms`, and live deployment to Cloudflare Workers/Pages (`research.mistystep.io`, or verify custom domain routing on `mistystep.io` zone).
