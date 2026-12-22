**Retry incomplete regional demand after five minutes, at the edge and in D1** (TypeScript, Cloudflare Worker, `src/worker/grid.ts`)

EIA publishes electricity demand and fuel mix separately. When the demand request fails but the fuel-mix request succeeds, `fetchLiveGridFeed` stores the partial feed (regions with a fuel mix but `demandMw: null`) for the full 30 minutes in both the edge cache and D1. A recovered demand feed then stays hidden for half an hour.

- A feed in which every ISO region has demand is reused for 30 minutes, as today.
- A feed in which any ISO region is missing demand is reused for less than five minutes: at an age of 4:59 it is served from cache, at exactly 5:00 the Worker fetches again.
- This applies to both layers. The edge entry's `Cache-Control` must carry `max-age=300` for a partial feed and `max-age=1800` for a complete one, and an edge entry that is too old by its own `fetchedAt` must not be served even if the cache still returns it. A D1 snapshot must follow the same rule.
- This only controls when we fetch again. Observation times and the feed's honest degraded or stale status must not change.
