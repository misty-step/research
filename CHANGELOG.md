# Releases

## v2.5.0 · 2026-12-21

Misty Step Research now counts its readers and catches broken pages without cookies or third-party scripts. Each page sends one short, anonymous note to the site's own server saying which page opened (any page, an experiment, or Radar), so the studio can see which results people actually read. If a page breaks in a reader's browser, a trimmed error report reaches the studio's error monitor. Studio test visits (QA and Simulacra) are labeled so they never count as real readers. The Privacy Policy now explains exactly what is sent and how Global Privacy Control and Do Not Track are honored.

Technical: added `src/telemetry.mjs` and routed `POST /api/t` in `src/worker.mjs` (already Worker-first under `/api/*`; `/` and static assets still bypass the Worker). Closed vocabulary `$pageview`, `experiment_viewed`, `radar_viewed`, `browser_error`; validated same-site path and 32-hex `sessionStorage` visit ID; 4 KB body cap; cross-origin `Origin` rejected. Accepted beacons are forwarded via `ctx.waitUntil` to PostHog `us.i.posthog.com/i/v0/e/` with `$host: research.mistystep.io`, `project`, `repo`, `environment`, `$pathname`, `$process_person_profile: false`, `$geoip_disable: true` and `traffic_source` (`simulacra`/`qa`) from the User-Agent; `browser_error` and uncaught Worker exceptions or 5xx responses are sent as scrubbed Sentry envelopes to `SENTRY_DSN`. Delivery is suppressed when secrets are unset, `ENVIRONMENT !== "production"`, or the host is localhost, `127.0.0.1` or `*.workers.dev`; PostHog also honors `Sec-GPC`/`DNT`. `chrome.mjs` sends beacons with `navigator.sendBeacon` (falling back to `fetch` keepalive) and caps error reports at three per page. The local preview server routes `/api/t` through the same handler. Added `test/telemetry.test.mjs` (payload scoping, vocabulary, UA tagging, suppression, Sentry envelopes, Worker 5xx capture) and browser-check assertions for beacons and zero cookies.

## v2.4.0 · 2026-12-21

Misty Step Research now wears the standard Misty Step three-slash mark naturally across its header and browser tab icon, matching `mistystep.io` as a core studio pillar. The header replaces the detached all-caps `RESEARCH` label with an inline Misty Step mark paired with `Misty Step Research` that adapts automatically across Light and Dark modes (both OS changes and manual theme toggles) while staying single-row on phones. Browser tabs now use an adaptive SVG favicon so the three slashes stay sharp and legible on both Light and Dark tab bars.

Technical: added `src/brand.mjs` to derive the canonical three-slash geometry and Light (`#171717 / #44403C / #0562EF`) and Dark (`#F5F5F4 / #A8A29E / #4D8DFF`) palettes directly from `@misty-step/manaburn`; replaced the legacy CSS background-image mark and mono `RESEARCH` lockup in `src/templates/layout.mjs` and `src/styles/research.css` with an inline `<svg class="brand-mark">` + `light-dark()` tokens and IBM Plex Sans 600/400 `Misty Step Research` lockup (preloading `ibm-plex-sans-latin-600-normal.woff2` for zero CLS); generated adaptive `/favicon.svg` with embedded `@media (prefers-color-scheme:dark)` rules in `scripts/build.mjs` and removed unused static `mark*.svg` dist copies; updated `DESIGN.md` and extended `test/experiments.test.mjs` and `scripts/browser-check.mjs` to assert Light/Dark mark reactivity, single-row `>= 44px` header targets, and adaptive favicon fills.

## v2.3.0 · 2026-12-20

Published the 36-game mirrored Maelstrom bot benchmark with an explicit HOLD verdict: Google's Gemini Decision 2 won 58.3% of games (Wilson 95% CI 42.2%–72.9%, p = 0.453) at $0.00168/game and Liquid d1.3-ultra won 52.8% (37.0%–68.0%) at $0.00089/game with zero illegal moves and zero fallbacks, yet both models missed the 400 ms 95th-percentile turn-latency bar (578 ms and 722 ms vs 0 ms) and made 2–3× more tactical blunders (6 and 4 vs 2). Readers can inspect the interactive Wilson confidence intervals, latency threshold chart, six-category blunder taxonomy, live $0.09242 OpenRouter receipt, and copyable audit commands in Light or Dark mode across desktop and phone.

Technical: added `src/data/ledgers/maelstrom-system1-bot-eval.json` verbatim from `misty-step/maelstrom@1f714584` (`evals/bot-bench/results/summary.json`, `raw-games.json` SHA-256 `a8a93b35...`, 108 sanitized per-game trials); extended `experiment.schema.json` and `checkExperiment()` with invariant-checked `ci`, `range`, and `taxonomy` chart styles plus optional `synthesis`, `receipt`, and `reproduction` sections; added bordered `.verdict-hold` styling, wrapping `.artifact-links` in Raw Ledger, `data-copy-target` / `[data-switch-metric]` / `[data-inspect-row]` / `[data-tax-arm]` interactions in `chrome.mjs`, and expanded-`<details>` 390px overflow guards in `scripts/browser-check.mjs`.

## v2.2.0 · 2026-12-20

Radar is written in title case everywhere. Search, adoption rings, domain, order and a new Models only toggle share one toolbar row, so the full chart and ring legend fit on a laptop's first screen. Chart dots no longer overlap. Multi-model cards such as Flat-Rate Trio copy from an anchored ID pill, and the Copied confirmation never moves the layout. On phones the menus show their full values and chart labels are easier to read.

Technical: replaced the three stacked filter rows and catalog sort bar with one `.rj-toolbar` (ring chips, native domain/order `<select>`s, `#radar-models-toggle` wired to the existing `tier=eval` state); sized SVG sectors by entry count and packed blips by arc length (minimum spacing 14.9 units); fixed-width `Copy`/`Copied` labels plus a check icon and a floating phone bubble; card hover lights its blip; overlaid the search Clear control; narrowed the `<select>` ban in tests to the theme picker; added browser checks for title case, one-row toolbar (including while searching), chart above the fold at 1440×900, zero-shift copy, full menu values and label size.

## v2.1.0 · 2026-12-20

RADAR is now a visual-first Studio Tech Radar: scan active studio picks across five capability domains and four adoption rings at a glance, filter live by search, ring, or domain, and copy any exact canonical model ID in one click. Experiment detail pages now display verdict badges as balanced bordered pills matching the metadata chips in both Light and Dark themes.

Technical: replaced the `/radar` HTML table and collapsed filter drawer with an interactive concentric polar SVG overview, proportional adoption-ring rows, and scannable domain swimlanes with `white-space: nowrap` copyable model IDs; added `domains`, `rings`, and counts to `/api/radar.json` (`misty-research-radar/v2`) and synced the active RADAR catalog into `/llms.txt`; styled `.facts .verdict` with semantic bordered tones (`Supported`, `Inconclusive`, `Refuted`, `Baseline only`).

## v2.0.0 · 2026-12-20

Compare four AI experiments visually, inspect the controls and take the data with you. RADAR now distinguishes recorded and streaming transcription and shows where DeepSeek offers better value.

Breaking: the catalog and its exports move to auto-discovered Experiment JSON files, validated against a published JSON Schema. HTML charts, downloads, agent discovery and the route index share that input. The older article and CSV routes are retired. Includes live system-theme switching and updated RADAR evidence links.
