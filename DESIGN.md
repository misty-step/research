---
name: "Misty Step Science Journal"
design_system: "@misty-step/manaburn"
register: "editorial-ink"
arms: 1
theme:
  default: "system"
  supports: ["system", "light", "dark"]
  liveSystemUpdates: true
  fouc: false
---

# Design — Misty Step Science Journal (`research.mistystep.io`)

## Target Audience & Persona

- **Audience:** AI engineers, technical founders, evaluation researchers, and autonomous AI agents deciding which models, review topologies, and prompt designs hold up under controlled measurement.
- **Mental Model:** A serene, authoritative scientific journal (Distill.pub + Tufte archival monograph) where every claim sits next to an interactive empirical figure, honest confidence intervals, power verdicts, and raw downloadable ledgers — paired with a live `/radar` workbench translating findings into production model choices.
- **Operational Context:** Desktop (`1280px+`) for inspecting forest plots, Pareto scatter charts, McNemar matrices, and side-by-side margin notes; phone (`390px`) for reading an article cleanly or checking a RADAR pick before wiring an API; autonomous agents querying `/llms.txt`, `/api/papers.json`, `/api/radar.json`, and `/api/papers/:slug.{json,csv}`.
- **First-Glance Goal & Knowledge Gaps:** Never assume readers know internal studio codenames or unglossed statistical shorthand. Define domain metrics (`Brier score`, `McNemar p`, `Newcombe-Wilson CI`, `pass^2`, `Cohen's κ`) plainly where they appear, and let the decisive empirical result own the top of every screen.

## Manaburn Inheritance & Product Register

Built directly on `@misty-step/manaburn` (`editorial-ink` register):
- **Surfaces:** Warm archival paper (`#ECE7DB` canvas / `#F3EFE5` surface, `#1B1A16` ink, `#5E5A4F` muted) in Light mode; deep observatory slate (`#0E1115` canvas / `#13171C` surface, `#ECE8DE` ink, `#9AA2AB` muted) in Dark mode.
- **Typography:** Self-hosted `Instrument Serif` (display headlines, at most one italic vermilion phrase per hero), `IBM Plex Sans` (body prose and controls, measure `68ch`), `IBM Plex Mono` (`tabular-nums` for every figure, CI interval, p-value, price, latency, and table column). Zero external font requests.
- **Scientific Chart Ink Scale (WCAG AA on paper & slate):**
  - `--rj-signal` (`#D23F1E` light / `#E85B3A` dark): primary signal, winners, significant lifts, active selection.
  - `--rj-baseline` (`#24518E` light / `#7EA2FF` dark): comparison baseline, secondary series, non-inferiority bands.
  - `--rj-pass` (`#1F6B4E` light / `#56C296` dark): passed hard gates, zero-fabrication confirmations, verified defaults.
  - `--rj-caution` (`#9A5B13` light / `#E2A84B` dark): underpowered, inconclusive, watch, or fallback caveats.
- **Living Halftone & Quiet Zone:** Subtle Manaburn dot screen reserved exclusively for outer margins, cover framing, and the below-the-fold studio footer. Reading columns, prose, figures, and tables sit on calm paper/slate surfaces with zero visual clutter behind text.

## Semantic Spacing & Craft Laws

Following Rogo semantic spacing and Manaburn tokens:
- `2px` (`--mb-gap-fact`): parts of one fact (number + unit, value + CI)
- `4px` (`--mb-gap-label`): label and target
- `8px` (`--mb-gap-siblings`): siblings in a group (segmented pills, legend keys)
- `16px` (`--mb-gap-groups`): groups in a section; default card padding (`16px`), nested radii (`outer − inset`, floored at `2px`)
- `24px` (`--mb-gap-sections`): sections in a region
- `40px` (`--mb-gap-regions`): distinct page regions
- **Controls & Parity:** 44px minimum tap targets, 0px horizontal overflow at `390px`, single drawn SVG theme button cycling `System / Light / Dark` (no `<select>`, no emoji/glyph theme switcher), zero uppercase eyebrow pills above headlines, zero left-stripe cards, zero decorative arrows (`→`, `↗`) on buttons/links, footer anchored strictly below `100dvh` via `.mb-page` / `.mb-page-main`, `prefers-reduced-motion` honored cleanly.
