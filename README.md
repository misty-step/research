# Misty Step Science Journal (`research.mistystep.io`)

Publication-grade interactive scientific journal and live technology RADAR for Misty Step’s controlled AI, evaluation statistics, and software-factory experiments — built on `@misty-step/manaburn` with zero external font or chart-library dependencies, MIT open data, and first-class human + autonomous-agent queryability.

## Live Surfaces & Endpoints

- `/` — Journal front page with all 4 published empirical papers, miniature real-data spark proofs, Two-Tier RADAR preview, and open-data links
- `/papers/review-topology-bakeoff` — **Paper 01:** 30-PR, 180-review topology bake-off (`κ = 0.828`) with interactive CI forest plots, downgrade split, cost/token anatomy, and 180-review outcome ledger
- `/papers/decision-model-bakeoff` — **Paper 02:** 720-request, 6-model System 1 decision-model bake-off (`$0.068` spend) with interactive Pareto frontier scatter and Holm-corrected 6×6 McNemar matrix
- `/papers/spellbook-anti-slop-ablation` — **Paper 03:** Spellbook anti-slop experiment & SHA-pinned Moneyball Stats ablation (`37/50 → 46/50`, `817 → 548` tokens) with live Rogo semantic spacing explorer
- `/papers/moku-go-coach-eval` — **Paper 04:** Moku 52-position Go coach eval (`0` fabrications across 207 usable turns) with Newcombe-Wilson & clustered CI plots, slice explorer, and power sizing curves
- `/radar` — Live Two-Tier RADAR separating **Tier 1 · House & Ergonomic Defaults** from **Tier 2 · Experimental & Eval-Backed Picks** with sortable cost, latency, and accuracy tables linked to papers
- `/privacy` & `/terms` — Standalone HTTP 200 plain-English Privacy Policy and Terms of Service
- `/llms.txt`, `/openapi.json`, `/api/papers.json`, `/api/radar.json`, `/api/papers/<slug>.{json,csv}`, `/api/health` — Route-generated agent discovery, raw ledgers, and release health

## Development

```sh
npm install
npm run build
npm test
npm run preview
npm run check:browser
npm run deploy
```

## License

MIT — see [LICENSE](LICENSE).
