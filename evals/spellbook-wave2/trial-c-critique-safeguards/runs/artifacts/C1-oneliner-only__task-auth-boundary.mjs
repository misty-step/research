import { createHmac, timingSafeEqual } from 'node:crypto'

const HEX_SHA256_RE = /^[0-9a-fA-F]{64}$/
const UNIX_SECONDS_RE = /^\d+$/
const DEFAULT_MAX_SKEW_SEC = 300
const ALLOWED_PREVIEW_ENVS = new Set(['preview', 'development', 'test'])

function getSingleHeader(headers, targetName) {
  if (!headers || typeof headers !== 'object') {
    return { found: false, ambiguous: false, value: undefined }
  }

  let matchedValue
  let matchCount = 0

  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === targetName) {
      matchCount += 1
      if (matchCount > 1 || typeof value !== 'string') {
        return { found: true, ambiguous: true, value: undefined }
      }
      matchedValue = value.trim()
    }
  }

  if (matchCount === 0 || matchedValue === '') {
    return { found: false, ambiguous: false, value: undefined }
  }

  return { found: true, ambiguous: false, value: matchedValue }
}

export function verifyWebhookRequest(req, config) {
  const cfg = config && typeof config === 'object' ? config : {}

  if (typeof cfg.secret !== 'string' || cfg.secret.length === 0) {
    return { ok: false, status: 500, error: 'Webhook secret is not configured' }
  }

  const requireTimestamp = cfg.requireTimestamp ?? true
  if (typeof requireTimestamp !== 'boolean') {
    return { ok: false, status: 500, error: 'Invalid requireTimestamp configuration' }
  }

  const maxSkewSec = cfg.maxSkewSec ?? DEFAULT_MAX_SKEW_SEC
  if (typeof maxSkewSec !== 'number' || !Number.isFinite(maxSkewSec) || maxSkewSec < 0) {
    return { ok: false, status: 500, error: 'Invalid maxSkewSec configuration' }
  }

  const nowSec = cfg.nowSec ?? Math.floor(Date.now() / 1000)
  if (typeof nowSec !== 'number' || !Number.isFinite(nowSec)) {
    return { ok: false, status: 500, error: 'Invalid nowSec configuration' }
  }

  if (!req || typeof req !== 'object' || typeof req.rawBody !== 'string') {
    return { ok: false, status: 401, error: 'Invalid webhook request' }
  }

  const sigHeader = getSingleHeader(req.headers, 'x-signature')
  if (sigHeader.ambiguous || !sigHeader.found || !HEX_SHA256_RE.test(sigHeader.value)) {
    return { ok: false, status: 401, error: 'Invalid or missing webhook signature' }
  }

  const tsHeader = getSingleHeader(req.headers, 'x-timestamp')
  if (tsHeader.ambiguous) {
    return { ok: false, status: 401, error: 'Invalid webhook timestamp' }
  }

  let payload = req.rawBody

  if (tsHeader.found) {
    if (!UNIX_SECONDS_RE.test(tsHeader.value)) {
      return { ok: false, status: 401, error: 'Invalid webhook timestamp' }
    }
    const timestampSec = Number(tsHeader.value)
    if (!Number.isSafeInteger(timestampSec) || Math.abs(nowSec - timestampSec) > maxSkewSec) {
      return { ok: false, status: 401, error: 'Webhook timestamp outside allowed window' }
    }
    payload = `${tsHeader.value}.${req.rawBody}`
  } else if (requireTimestamp) {
    return { ok: false, status: 401, error: 'Missing webhook timestamp' }
  }

  const expectedHex = createHmac('sha256', cfg.secret).update(payload, 'utf8').digest('hex')
  const providedBuf = Buffer.from(sigHeader.value, 'hex')
  const expectedBuf = Buffer.from(expectedHex, 'hex')

  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
    return { ok: false, status: 401, error: 'Invalid webhook signature' }
  }

  return { ok: true, status: 200 }
}

export function canAccessPreviewRoute(_req, config) {
  const cfg = config && typeof config === 'object' ? config : {}

  if (cfg.allowPreview === false) {
    return { allowed: false, status: 404 }
  }

  const env = typeof cfg.env === 'string' ? cfg.env.trim().toLowerCase() : ''
  if (!ALLOWED_PREVIEW_ENVS.has(env)) {
    return { allowed: false, status: 404 }
  }

  return { allowed: true }
}
