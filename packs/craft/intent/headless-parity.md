# Whatever a person can do, an agent or API can do first

## Promises

1. **Headless before pixels.** Every user action, query, and state change works through a typed HTTP API or CLI with the same permissions and guarantees before a web or native UI wraps it — except approvals that belong solely to a human.
2. **One source of truth, zero UI-only business logic.** Validation, pricing, scoring, permissions, and state transitions live in shared backend or domain code, never duplicated inside browser components or DOM handlers.
3. **Machine-discoverable by default.** Every shipped web product exposes a live OpenAPI 3.1 contract (or typed JSON schema) and `/llms.txt` generated from the real endpoints, plus `/api/health` reporting the running release revision.
4. **Clean substrate for native clients.** Keep APIs stateless, cursor-paginated, idempotent on retries, and free of HTML-scraping dependencies so native iOS clients, CLIs, and autonomous agents consume the exact same surface as the browser.
5. **Parity is proven, not claimed.** Every new capability ships with a headless round-trip check exercising the real endpoint or command alongside its visual check.
