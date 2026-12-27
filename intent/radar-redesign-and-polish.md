# Research `/radar` Visual Redesign & Experiment Detail Polish

1. A reader can filter the interactive Radar by task and adoption ring, weigh model tradeoffs and follow a recommendation to its evidence.

## Why
Phaedrus reviewed `https://research.mistystep.io` after Research v2 shipped: the `Experiments` index and charts look much better, **but `/radar` still feels like a cramped, flat HTML table** with filters buried inside a collapsed `<details>` tag, model IDs wrapping awkwardly mid-token (`google/gemini-transcribe-live-1` splitting `-1` onto a second line), and zero visual radar/tier hierarchy. On experiment detail pages, the `"Supported"` verdict badge on the right also sits unbordered unlike the chips on the left.

## User Story
As an engineer, founder, or agent checking `https://research.mistystep.io/radar` to pick the right model or tool for a job:
1. Within 2 seconds, I visually grasp Misty Step's active studio stack across **Capability Domains** (Reasoning & Coding, System 1 Decisions, Speech & Audio, Image & Video, Infrastructure & Auth) and **Adoption Rings** (`Adopt / House Default`, `Value Lane`, `Trial & Watch`, `Retire`) — not a dense spreadsheet wall.
2. Filtering by domain, ring, or searching by model/problem class works **live right at the top** with crisp Manaburn segmented/chip controls (never hidden behind a collapsed `<details>`), and clicking any model pill copies its canonical model ID cleanly.
3. Every entry shows its **exact canonical model ID with zero mid-token wrapping**, crisp cost/latency/performance visual signals, direct link to the backing Experiment ledger (when tested), and clean expandable **"When to use & Switch trigger"** guidance — equally sharp on `1280px` desktop and `390px` mobile in both Light and Dark themes.

## Business Rules & Craft Invariants
- **Visual-first Radar craft (Umber Gable + Manaburn editorial system):**
  - Pair a crisp **Visual Radar Overview** (ring/domain distribution or interactive SVG quadrant/ring overview where clicking a ring or domain filters the list cleanly!) with **structured, scannable Domain Swimlanes / Cards** (never a cramped 7-column table that wraps IDs!).
  - Keep **live search + Ring & Domain filter controls** immediately visible above the radar (no collapsed `<details>` hiding filters!).
  - Every canonical model ID (`google/gemini-transcribe-1`, `google/gemini-transcribe-live-1`, `deepseek/deepseek-v4.1-flash-1214`, `liquid/d1.3-ultra`, `google/gemini-decision-2`, etc.) renders with **`white-space: nowrap` / clean truncation-free pill layout** and a 1-click copy-ID button with subtle `"Copied"` confirmation.
  - Keep `/api/radar.json` and `/llms.txt` 100% synced and machine-readable.
- **Experiment Detail Polish:**
  - Style the verdict badge (`"Supported"`, `"Inconclusive"`, `"Refuted"`) on `/experiments/<slug>` as a crisp, balanced bordered pill matching the left-hand metadata chips in both Light & Dark themes.
- **Universal theme rule:** Respect OS `prefers-color-scheme` with full Light & Dark parity and zero horizontal overflow on `390px` mobile.

## Acceptance Criteria
- Automated tests verify `/radar`, `/api/radar.json`, `/experiments/<slug>`, and `/llms.txt` render cleanly with zero broken IDs or missing models (`google/gemini-transcribe-1`, `google/gemini-transcribe-live-1`, `deepseek/deepseek-v4.1-flash-1214` all present).
- Independent blind verification inspects `1280px` desktop and `390px` mobile in Light & Dark themes confirming: (1) visual-first `/radar` layout with zero mid-token ID wrapping, (2) always-visible live filters + copy-ID interaction, and (3) crisp bordered verdict pill on experiment detail pages before settle and deploy.
