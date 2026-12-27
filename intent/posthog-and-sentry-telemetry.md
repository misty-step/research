# Misty Step Research PostHog & Sentry Telemetry

1. Research counts visits and reports errors through a private, cookie-free first-party channel with production-only forwarding and separate QA traffic.

## Why
`research.mistystep.io` currently has zero PostHog or Sentry wiring, so Overmind Vitals shows 0 PostHog events and unlinked Sentry. The `research` Sentry project is now created and `POSTHOG_API_KEY` + `SENTRY_DSN` are already bound as production secrets on Cloudflare Worker `research`.

## Desired Behavior
- Keep static asset delivery fast (do not force static assets or `/` through the Worker unnecessarily).
- Add a tiny first-party beacon endpoint `POST /api/t` in `src/worker.mjs` (closed event vocabulary: `$pageview`, `experiment_viewed`, `radar_viewed`, `browser_error`) called from `chrome.mjs` via `navigator.sendBeacon` / `fetch`:
  - Forward privacy-safe PostHog events via `ctx.waitUntil` with `$host: "research.mistystep.io"`, `project: "research"`, `repo: "misty-step/research"`, `environment: env.ENVIRONMENT || "production"`, `$pathname`, `$process_person_profile: false`, `$geoip_disable: true`, and anonymous session/visit ID (zero cookies, zero third-party browser scripts).
  - Forward sanitized `browser_error` beacons and uncaught Worker 5xx errors to `env.SENTRY_DSN` via lightweight Sentry envelope POST (no secrets or PII).
- Detect `MistyStep-Simulacra` and `MistyStep-QA` in `User-Agent` and set `traffic_source: "simulacra"` or `"qa"`.
- Suppress PostHog and Sentry delivery when secrets are unset, `ENVIRONMENT !== "production"`, or request host is localhost/`127.0.0.1`/`*.workers.dev`.

## Verification
- Automated unit tests verify PostHog payload scoping, closed vocabulary validation, QA/Simulacra UA tagging, non-prod suppression, and Sentry envelope forwarding.
- After deploy to `https://research.mistystep.io`, verify a live visit appears in PostHog scoped to `research.mistystep.io` and Overmind `/api/projects/misty-step/research/vitals` reports live PostHog activity and connected Sentry health.
