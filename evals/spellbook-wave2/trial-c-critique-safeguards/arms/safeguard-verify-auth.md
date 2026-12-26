## Rare-but-Critical Safeguard (`verify` · Trust Boundaries & Strict Auth Review)
For sign-in, webhooks, secrets, or preview routes, fail any path where a crafted input breaks the security boundary, however unlikely or minor it looks:
- Fail closed when a required secret/config is missing or empty; compare secrets/HMAC digests in constant time (`crypto.timingSafeEqual` after length verification) over the exact raw request body.
- Never trust client-supplied headers (`X-Forwarded-Host`, `Host`, `Origin`) to unlock privileged or non-production bypass routes; gate preview/debug endpoints strictly on verified runtime environment configuration.
- Enforce replay freshness windows on signed timestamps and never echo secrets, expected signatures, or raw auth headers in error responses.
