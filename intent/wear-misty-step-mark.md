# Wear the Standard Misty Step Mark on Misty Step Research

1. Readers recognize the same Misty Step mark in the header and browser tab across devices and themes.

## Why
Misty Step Research (`research.mistystep.io`) is a core pillar of Misty Step alongside Studio, Work with us, and Arcade — not a separate product with its own standalone emblem. It should wear the standard Misty Step three-slash mark naturally and unmistakably across its Light and Dark header lockup and browser favicon, matching `https://mistystep.io` cleanly.

## Requirements
- **Standard Misty Step mark everywhere (zero standalone Research emblem):** Use the canonical Misty Step three-slash mark from `@misty-step/manaburn` / `mistystep.io` cleanly across header and favicon — remove any standalone emblem or mismatched mark framing anywhere in the app or docs.
- **Natural header lockup in Light and Dark:** Render the canonical inline SVG Misty Step mark (switching naturally between Light `#171717 / #44403C / #0562EF` and Dark `#F5F5F4 / #A8A29E / #4D8DFF` with live OS `prefers-color-scheme` and manual theme switches) paired harmoniously with `Misty Step Research` (or crisp `Misty Step` + restrained `Research` subtitle/pill matching editorial Umber Gable / Manaburn craft — no bare all-caps `RESEARCH` detached from Misty Step). Keep compact spacing so the header stays single-row with `0px` horizontal overflow at `390px` mobile and `>= 44px` tap targets.
- **Adaptive Light & Dark browser favicon:** Serve a crisp SVG favicon using the exact same Misty Step three-slash geometry with embedded `@media (prefers-color-scheme: dark)` color adaptation so the mark stays sharply legible on both Light and Dark browser tabs (never dark-only slashes disappearing into a dark tab bar).
- **Preserve everything working:** Keep `Experiments` and `Radar` navigation, single drawn-SVG theme toggle (`System / Light / Dark`), title-case `Radar`, `/llms.txt`, `/api/radar.json`, and `/api/health` intact with zero CLS or layout regressions.

## Verification
- Unit/build tests confirm the header renders the canonical Misty Step mark inline with Light/Dark theme reactivity and the served SVG favicon adapts to both Light and Dark color schemes.
- Independent blind review inspects `/` and `/radar` on desktop (`1280px`) and phone (`390px`) in Light and Dark modes (plus explicit favicon check in light & dark frames), confirming crisp brand alignment with `https://mistystep.io`, zero horizontal overflow, and `>= 44px` tap targets.
- Release live to `https://research.mistystep.io` with bumped semver tag and verified `/api/health`.
