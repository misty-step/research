---
name: "Misty Step Research"
design_system: "@misty-step/manaburn"
register: "research-instrument"
arms: 1
theme:
  default: "system"
  supports: ["system", "light", "dark"]
  liveSystemUpdates: true
  fouc: false
---

# Design — Misty Step Research (`research.mistystep.io`)

## Target audience & decision

Founders and engineers compare outcomes before deciding whether to adopt a model or change review practice. On desktop they scan experiments side by side in a two-column visual grid. On phones they need one complete result before scrolling. They may not know studio names, statistical shorthand, or whether the sample counts tasks, calls, games or reviews. Show the unit, decisive comparison and limits. Agents use /llms.txt and the same JSON as the charts.

One direction: visual index and evidence workbench. Wear the canonical Misty Step three-slash mark from `@misty-step/manaburn` inline in the header beside `Misty Step Research` in IBM Plex Sans (matching `mistystep.io`, switching naturally between Light `#171717 / #44403C / #0562EF` and Dark `#F5F5F4 / #A8A29E / #4D8DFF` via `light-dark()`, with a compact stacked lockup on phones so the single-row header keeps `0px` overflow at `390px`), and serve the same three-slash geometry at `/favicon.svg` with embedded `@media (prefers-color-scheme: dark)` adaptation. Zero standalone Research emblem or bare all-caps `RESEARCH` header framing. The chart, not an illustration, identifies each result (bar, dot matrix, unit grid, trial strip, Wilson confidence-interval forest plot, p50/p95 threshold range plot, and deterministic blunder taxonomy matrix). Warm vermilion locates the focal group (not necessarily a winner), blue is comparison ink, hatching marks failed tasks. Use count labels as well as color. Keep the question, verdict and evidence together; disclose synthesis, audit receipts, controls and raw data below. Experiment verdict badges (`Supported`, `Inconclusive`, `Refuted`, `Baseline only`, `HOLD`) sit as crisp bordered pills matching the metadata chips in both themes. Radar is written in title case (never all caps). One toolbar row holds search, ring chips, domain and order menus and a Models only toggle so the circular chart and ring legend sit fully above the fold at 1440x900; chart sectors are sized by entry count so blips never collide, and on phones the chart runs edge to edge with labels of at least 9.5px. Every card copies from one anchored ID pill whose Copy/Copied label keeps a fixed width.

## Manaburn Inheritance & Product Register

Built directly on `@misty-step/manaburn` (`research-instrument` software-instrument register, zero newspaper broadsheet cream or serif mastheads):
- **Surfaces:** Crisp neutral alabaster and optical white (`#F6F7F9` canvas / `#FFFFFF` surface, `#11161D` ink, `#525C6A` muted) in Light mode; deep observatory slate (`#0E1115` canvas / `#13171C` surface, `#EFF2F6` ink, `#9AA2AB` muted) in Dark mode.
- **Typography:** Self-hosted `IBM Plex Sans` (weight `600` tight-tracked display headlines and `400/500` body prose/controls, measure `68ch`) paired with `IBM Plex Mono` (`tabular-nums` for every figure, CI interval, p-value, price, latency, and table column). Zero external font requests and zero serif broadsheet mastheads.
- **Scientific Chart Ink Scale (WCAG AA on alabaster & slate):**
  - `--mb-accent` (`#D23F1E` light / `#E85B3A` dark, `#B83214` small-text accent): primary signal, focal group, active selection.
  - `--blue` (`#255799` light / `#96BAFF` dark): comparison baseline, secondary series, non-inferiority bands.
- **Card Row Alignment:** Two-column Radar cards inside `.rj-swimlane-grid` use CSS Subgrid (`grid-template-rows: subgrid; grid-row: span 5`) on desktop so sibling cards share exact top-bar, heading, primary copy-CTA, signal-divider, and guidance-disclosure baselines (`0px` drift).

## Semantic Spacing & Craft Laws

Following Rogo semantic spacing and Manaburn tokens:
- `2px` (`--mb-gap-fact`): parts of one fact (number + unit, value + CI)
- `4px` (`--mb-gap-label`): label and target
- `8px` (`--mb-gap-siblings`): siblings in a group (segmented pills, legend keys)
- `16px` (`--mb-gap-groups`): groups in a section; default card padding (`16px`), nested radii (`outer − inset`, floored at `2px`)
- `24px` (`--mb-gap-sections`): sections in a region
- `40px` (`--mb-gap-regions`): distinct page regions
- **Controls & Parity:** 44px minimum tap targets, 0px horizontal overflow at `390px`, single drawn SVG theme button cycling `System / Light / Dark` (no `<select>`, no emoji/glyph theme switcher), zero uppercase eyebrow pills above headlines, zero left-stripe cards, zero decorative arrows (`→`, `↗`) on buttons/links, footer anchored strictly below `100dvh` via `.mb-page` / `.mb-page-main`, `prefers-reduced-motion` honored cleanly.

## Audio transcription report

Text is the last resort: headline numbers, chart, name matrix and bars come first; the complete record stays on the page in folds, and `/full` opens them all. Blue is Scribe and vermilion is Helium; solid marks had the word list, hollow ones did not. Chart labels are HTML so they stay 11px or larger on phones. Scatter points are numbered and keyed to a list because four of five setups sit close together.

## Effort sweep report

Reuses the audio report's parts. Vermilion is Opus and blue is Sonnet; L, M and H mark the effort. Policy runs are drawn one mark per run so a rare bad file is never averaged away. Picks come before charts because readers arrive to choose a setting.

## Proposals and agent trials

The council page leads with an agreement table: a filled dot means the proposal says it, a dashed ring means it does not. Differences sit side by side, one question at a time. Full texts read at 68 characters, and wide code and tables scroll inside themselves. Agent trials show one dot per session, so six attempts read as six marks; hollow vermilion rings are the misses.

## Design critic and Go puzzles

The two critic benchmarks never share a chart or a table, because their test sets differ. Each has its own switch. The round-by-round table shows pairs won and lost, so an average cannot hide that a lead rests on two pairs. The Go report draws one real position before any statistics; the wooden board keeps its colour in both themes, and blue marks the answer while vermilion marks the traps.

The second critic report leads with the larger benchmark because it holds the headline, and says straight after that 12 of its pairs are ties. Results known to be wrong are struck through in a warning box, never in a ranked table. The second Go report splits every count into old and new puzzles.

## Marmalade reference

Open [Cloudflare](https://www.cloudflare.com/) with `overmind look ref-cloudflare`.
The original pairs a restrained navigation row with one strong color field.
Use that hierarchy at chart scale here. Keep the header quiet so the reader
can spot the focal series before reading its label. Keep controls and numbers
in Plex and reserve the strong accent for meaningful differences in the data.
Compare the existing Radar at `overmind look thing-06hb12qoejpkdveu`.
A new visual direction can replace this contract independently of the promises,
public ledgers, routes and visitor goals.
