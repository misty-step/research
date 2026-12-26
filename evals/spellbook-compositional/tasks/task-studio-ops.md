# Task 1 · Overmind Studio Projects Console

Build a responsive interactive web page for Phaedrus's one-person software studio (**Overmind Studio Overview**).
Requirements:
- Top bar showing studio health: **23 projects up**, **5 unchecked**, **668 unproven promises**, **22 open jobs**, **6 Sentry errors (24h)**, and **Paid Ads status** ($72.58 spent / $500 cap, 237 clicks, **0 checkouts** — flagged as active investigation).
- Clean, sortable, filterable **Projects Table** (filters: All, Paid Ads, Open Work, Errors; live text search) listing 8 real studio projects:
  1. `PitchRail` · Up `0.18.1` · 37 unproven · 4 Sentry errors · 12 PostHog visitors · $37.15 ad spend · 0 checkouts
  2. `Proviso` · Up `0.16.0` · 53 unproven · 1 Sentry error · 5 PostHog visitors · $35.43 ad spend · 0 checkouts
  3. `Overmind` · Up `dev.62607d` · 133 unproven · 0 errors · 10 open jobs
  4. `Manaburn` · Up `0.13.0` · 21 unproven · 0 errors · 2 open jobs
  5. `Moku` · Up `0.9.4` · 18 unproven · 0 errors · 1,044 Go puzzles verified
  6. `Cantrip` · Up `0.4.2` · 14 unproven · 1 error · Voice pipeline active
  7. `Marmalade` · Up `0.2.1` · 9 unproven · 0 errors · 79 taste refs
  8. `Research` · Up `0.13.0` · 6 unproven · 0 errors · 15 published evals
- Clicking any project row opens a clean inline/fullscreen Project Detail view showing its promises, live Sentry/PostHog vitals, and ad campaign diagnostics, with a Back button returning cleanly to the table.
- NO decorative orbits, NO sankeys, NO clutter. Must work cleanly at 1440px desktop and 390px mobile with 0px horizontal overflow.
