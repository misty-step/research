# Releases

## v2.2.0 · 2026-12-20

Radar is written in title case everywhere. Search, adoption rings, domain, order and a new Models only toggle share one toolbar row, so the full chart and ring legend fit on a laptop's first screen. Chart dots no longer overlap. Multi-model cards such as Flat-Rate Trio copy from an anchored ID pill, and the Copied confirmation never moves the layout. On phones the menus show their full values and chart labels are easier to read.

Technical: replaced the three stacked filter rows and catalog sort bar with one `.rj-toolbar` (ring chips, native domain/order `<select>`s, `#radar-models-toggle` wired to the existing `tier=eval` state); sized SVG sectors by entry count and packed blips by arc length (minimum spacing 14.9 units); fixed-width `Copy`/`Copied` labels plus a check icon and a floating phone bubble; card hover lights its blip; overlaid the search Clear control; narrowed the `<select>` ban in tests to the theme picker; added browser checks for title case, one-row toolbar (including while searching), chart above the fold at 1440×900, zero-shift copy, full menu values and label size.

## v2.1.0 · 2026-12-20

RADAR is now a visual-first Studio Tech Radar: scan active studio picks across five capability domains and four adoption rings at a glance, filter live by search, ring, or domain, and copy any exact canonical model ID in one click. Experiment detail pages now display verdict badges as balanced bordered pills matching the metadata chips in both Light and Dark themes.

Technical: replaced the `/radar` HTML table and collapsed filter drawer with an interactive concentric polar SVG overview, proportional adoption-ring rows, and scannable domain swimlanes with `white-space: nowrap` copyable model IDs; added `domains`, `rings`, and counts to `/api/radar.json` (`misty-research-radar/v2`) and synced the active RADAR catalog into `/llms.txt`; styled `.facts .verdict` with semantic bordered tones (`Supported`, `Inconclusive`, `Refuted`, `Baseline only`).

## v2.0.0 · 2026-12-20

Compare four AI experiments visually, inspect the controls and take the data with you. RADAR now distinguishes recorded and streaming transcription and shows where DeepSeek offers better value.

Breaking: the catalog and its exports move to auto-discovered Experiment JSON files, validated against a published JSON Schema. HTML charts, downloads, agent discovery and the route index share that input. The older article and CSV routes are retired. Includes live system-theme switching and updated RADAR evidence links.
