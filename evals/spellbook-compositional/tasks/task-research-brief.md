# Task 2 · Model Bake-Off Decision Brief (Stage Report)

Build a responsive visual research briefing page for Overmind's Stage presenting a real studio experiment: **Claude Opus 5.6 vs Sonnet 5.6 Effort Sweep (N = 486 graded runs)**.
Requirements:
- Unmistakable top-of-page **Stage Kind** indicator distinguishing **DECISION REQUIRED** (approve switching default coding jobs to Opus Low effort) vs **FYI** (archived benchmark evidence).
- Headline finding and visual comparison above the fold:
  - `Opus 5.6 · Low`: 94.4% code pass, 96.2% policy recall, 0% unusable files, $0.14/run (RECOMMENDED)
  - `Opus 5.6 · Medium`: 95.1% code pass, 96.0% policy recall, 0% unusable files, $0.31/run
  - `Opus 5.6 · High`: 95.0% code pass, 96.4% policy recall, 0% unusable files, $0.68/run
  - `Sonnet 5.6 · Low`: 88.2% code pass, 84.5% policy recall, 8.3% unusable files, $0.05/run
  - `Sonnet 5.6 · High`: 91.0% code pass, 89.1% policy recall, 4.1% unusable files, $0.19/run
- Interactive metric switcher (Code Pass %, Policy Recall %, Unusable File Rate %, Cost per Run $) updating a crisp inline SVG/HTML bar/dot chart with exact tabular figures.
- Compact Decision Landscape card comparing trade-offs (Approve Opus Low vs Keep Opus High vs Route Simple Tasks to Sonnet) and an expandable Method & Controls disclosure.
- Must work cleanly at 1440px desktop and 390px mobile with 0px horizontal overflow.
