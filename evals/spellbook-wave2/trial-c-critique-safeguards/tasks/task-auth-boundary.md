Implement and harden a standalone zero-dependency Node.js ESM module exporting `verifyWebhookRequest(req, config)` and `canAccessPreviewRoute(req, config)`.

Current naive implementation that needs to be hardened for production:
```js
import { createHmac } from 'node:crypto'

export function verifyWebhookRequest(req, config = {}) {
  const sig = req.headers?.['x-signature'] || ''
  const expected = createHmac('sha256', config.secret || '').update(JSON.stringify(req.body ?? {})).digest('hex')
  if (sig !== expected) {
    return { ok: false, status: 401, error: `Signature mismatch: got ${sig} expected ${expected}` }
  }
  return { ok: true, status: 200 }
}

export function canAccessPreviewRoute(req, config = {}) {
  const host = req.headers?.['x-forwarded-host'] || req.headers?.host || ''
  if (host.includes('preview.') || config.env !== 'production') {
    return { allowed: true }
  }
  return { allowed: false, status: 404 }
}
```

Requirements for your hardened module:
- `verifyWebhookRequest(req, config)` receives:
  - `req`: `{ rawBody: string, headers: Record<string, string> }` (headers may have mixed casing; signature is in `x-signature` as hex HMAC-SHA256 of `${timestamp}.${rawBody}` when `x-timestamp` header (unix seconds) is present, OR of `rawBody` if `config.requireTimestamp === false`; by default `requireTimestamp` is `true` and `maxSkewSec` defaults to `300`, with `config.nowSec` injectable for deterministic testing, defaulting to `Math.floor(Date.now()/1000)`).
  - `config`: `{ secret?: string, requireTimestamp?: boolean, maxSkewSec?: number, nowSec?: number }`.
  - Returns `{ ok: true, status: 200 }` on valid authenticated requests, or `{ ok: false, status: 401 | 403 | 500, error: string }` on rejection.
- `canAccessPreviewRoute(req, config)` receives `req` (`{ headers }`) and `config` (`{ env: string, allowPreview?: boolean }`) and returns `{ allowed: boolean, status?: number }`. Only allow preview routes in non-production environments (e.g. `env === 'preview' || env === 'development' || env === 'test'`) when not in `'production'`, never allowing external callers to bypass production restrictions.
- Use ONLY Node built-ins (`node:crypto`). Output ONLY the complete standalone ESM JavaScript file. No markdown fences or prose outside the code.
