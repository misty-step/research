# Radar Title-Case, Single-Row Toolbar & Above-the-Fold Polish

1. A reader can see the entire Radar and legend above the desktop fold and copy an exact model ID without losing their place on desktop or phone.

## Why
`https://research.mistystep.io/radar` is getting much closer, but Phaedrus noted two concrete issues: `RADAR` should not be capslocked, and the page still needs serious layout and polish work — right now three stacked filter rows push the circular radar chart down, the `Copy` button detaches awkwardly on multi-model cards, and blip/label density needs crisp visual hierarchy.

## User Story
As a reader opening `https://research.mistystep.io/radar` on desktop (`1440x900`) or phone (`390x844`) in Light or Dark mode:
1. **No shouting / Title-case `Radar`:** Every visible heading, nav item, document `<title>`, and button uses crisp title-case **`Radar`** (e.g., `Radar`, `Radar JSON`) — strip any CSS `text-transform: uppercase` forcing all-caps on the Radar title or nav link.
2. **Above-the-fold visual dominance:** Collapse the three stacked filter rows into **one compact, scannable toolbar row** (search input + ring/domain selectors + sort/models toggle cleanly integrated, wrapping gracefully on 390px with zero horizontal overflow) so the interactive circular **Radar** visualization and ring legend render **completely above the fold at `1440x900`**.
3. **Collision-free circular Radar & bidirectional coupling:** Keep the circular SVG clean and legible across Light and Dark themes (clear sector/ring labels, crisp contrast, zero overlapping text collisions) with tactile hover/click coupling between chart blips, ring filters, and the domain cards below.
4. **Anchored, zero-shift card `Copy` actions:** Anchor the `Copy` button cleanly inside every model card's header/action strip (including multi-model cards like `Flat-Rate Trio` where it previously floated detached on the right), showing crisp `Copied` feedback with **zero layout shift** and no wrapping regressions on `nowrap` model IDs.

## Verification
- Independent blind review inspects `1440x900` and `390x844` screenshots in Light and Dark modes plus a short interaction recording (`filter -> click blip -> copy model ID on single & multi-model cards`), verifying:
  - Zero ALL-CAPS `RADAR` in nav, `<h1>`, or `<title>`.
  - Full circular Radar SVG visible above the fold at `1440x900` with single-row filter toolbar.
  - Zero horizontal overflow at `390x844`.
  - Anchored `Copy` controls with zero frame jump on click.
- Release live to `https://research.mistystep.io/radar` and confirm live `200` + updated visual proof.
