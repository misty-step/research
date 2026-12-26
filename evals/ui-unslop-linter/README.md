# UI Unslop & Modern Design Foundations (`evals/ui-unslop-linter`)

Zero-dependency headless-Chrome DOM/SVG/Surface/UX-Writing deterministic linter + Autonomous Taste Critic VLM rubric additions distilled verbatim from Phaedrus's Dec 23–25 design captures:

- **`@jaimintf`** (`captures/x/bookmarks/2026/12/2136486360114659450.md`) — 10 before/after UI math rules (extracted directly from all 10 video slides)
- **`@JTBeers` / `@gkurttech`** (`captures/x/bookmarks/2026/12/2136110923098083595.md` / `X:2136014514784989589`) — *How to unslop your UI, part 1* (all 10 rules extracted directly from the 63s walkthrough video)
- **Pablo / Serval** (`captures/readwise/2026/12/01majhdg94k2fd4gsfj7a3x8gd.md`) — *Design system foundations for the AI era* (OKLCH surface engine, contrast solver, double-edge `/become-designer` rule)
- **`@batukrskl`** (`captures/triage-ledger.md#X:2134670869678948489`, `itsbatu.com/skills/ux-writing`) — `/ux-writing` vague-copy, terminology-drift, and Sentence-case linter
- **Phaedrus standing rulings** (`ruling-06hb0e5a7tpqnsbg`, `ruling-06hb0e5agjv83059`) — zero newspaper broadsheet default, zero static icons inside particle animations, zero left-border accent stripes

## Pre-Run Tries & What Changed With Each Answer

1. **Try 1 · Bug-Injection & Golden Calibration (`node --test calibrate.test.mjs`)**
   - *Question:* Do all 18 deterministic live-DOM/SVG/Surface/Copy rules achieve 100% recall on planted real-DOM faults with 0% false positives on a clean Manaburn golden page across Light, Dark, and 390px mobile?
   - *Result:* **18/18 recall (`100%`)**, **0/54 golden false positives (`0.0%`)**, golden `CLS = 0.000`, golden `broadsheetScore = 0/100`. Caught and fixed an initial `sans-serif` substring bug in `isSerifH1` before auditing live sites.
2. **Try 2 · Pre-Registered Live Audit of 3 Shipped Misty Step Pages (`node audit-live.mjs`)**
   - *Question:* Which concrete, real UI geometry, CLS, anti-slop, and copy bugs currently exist on `research.mistystep.io/radar`, `spellbook.mistystep.io`, and `windingway.mistystep.io`, and which rules trigger false alarms in the wild?
   - *Result:* Caught **7 confirmed live bugs** (`50px` / `22px` / `7px` card-row CTA baseline drift + `65/100` Light broadsheet on Radar; measured `CLS = 0.0121` font-swap shift on `div.hero-copy` + active nav `font-weight` horizontal jitter on Spellbook; `65/100` Light broadsheet on Winding Way) AND caught + eliminated **2 live false alarms** (`div.directory` asymmetric sidebar+main column width and `[data-copy-id]` model-ID copy buttons).
3. **Try 3 · Zero-Newspaper Modern Manaburn Report Self-Lint (`node verify-report.mjs`)**
   - *Question:* Does `report/index.html` pass all 18 of our own deterministic checks at 1440px and 390px in Light & Dark with `0` errors, `0` warnings, `0.000` CLS, `0px` overflow, and `0/100` broadsheet score?
   - *Result:* Dogfooding immediately caught a real `CLS = 0.0360` web-font swap shift in our own report; adding `<link rel="preload">` + `font-display: block` for local self-hosted IBM Plex dropped CLS to **`0.0000`** with `0` errors, `0` warnings, `0px` overflow, and `0/100` broadsheet across all 4 states.

## Files

- `rules-catalog.json` — Complete 4-capture distillation (18 deterministic rules, 7 VLM rubric targets, 4 already-shipped primitives)
- `vlm-rubric-additions.json` — Drop-in JSON patch for `supercortex/scripts/taste-critic/rubric.json`
- `cdp-browser.mjs` — Zero-dependency Node 24 Chrome DevTools Protocol driver
- `dom-unslop-probe.mjs` — 18-rule live-DOM / SVG / Surface / UX-Writing rule engine
- `fixtures/{planted-bugs,clean-golden}.html` + `calibrate.test.mjs` — Bug-injection & golden calibration suite
- `audit-live.mjs` — Live 3-site Misty Step audit runner
- `build-report.mjs` + `verify-report.mjs` + `report/index.html` — Zero-newspaper Manaburn visual report + 4-state self-lint verifier
- `results/{calibration,live-audit,self-lint}.json` — Machine-readable evidence receipts

## Reproduce

```sh
node --test evals/ui-unslop-linter/calibrate.test.mjs
node evals/ui-unslop-linter/audit-live.mjs
node evals/ui-unslop-linter/build-report.mjs
node evals/ui-unslop-linter/verify-report.mjs
```
