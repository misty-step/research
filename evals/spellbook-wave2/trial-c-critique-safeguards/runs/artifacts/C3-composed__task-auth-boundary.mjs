import { createHmac, timingSafeEqual } from 'node:crypto'

const HEX_SHA256_RE = /^[0-9a-fA-F]{64}$/
const UNIX_SECONDS_RE = /^\d+$/
const ALLOWED_PREVIEW_ENVS = new Set(['preview', 'development', 'test'])
const DEFAULT_MAX_SKEW_SEC = 300

function getSingleHeader(headers, targetName) {
  if (!headers || typeof headers !== 'object') {
    return { present: false, value: undefined, invalid: false }
  }

  let found = false
  let value

  for (const [key, raw] of Object.entries(headers)) {
    if (key.toLowerCase() !== targetName) continue
    if (found || typeof raw !== 'string') {
      return { present: true, value: undefined, invalid: true }
    }
    found = true
    value = raw
  }

  return { present: found, value, invalid: false }
}

export function verifyWebhookRequest(req, config) {
  if (!config || typeof config !== 'object') {
    return { ok: false, status: 500, error: 'Webhook verification is not configured' }
  }

  const { secret, requireTimestamp = true, maxSkewSec = DEFAULT_MAX_SKEW_SEC, nowSec } = config

  if (typeof secret !== 'string' || secret.trim().length === 0) {
    return { ok: false, status: 500, error: 'Webhook verification is not configured' }
  }

  if (typeof requireTimestamp !== 'boolean') {
    return { ok: false, status: 500, error: 'Invalid webhook verification configuration' }
  }

  if (typeof maxSkewSec !== 'number' || !Number.isFinite(maxSkewSec) || maxSkewSec < 0) {
    return { ok: false, status: 500, error: 'Invalid webhook verification configuration' }
  }

  const effectiveNowSec = nowSec === undefined ? Math.floor(Date.now() / 1000) : nowSec
  if (typeof effectiveNowSec !== 'number' || !Number.isFinite(effectiveNowSec)) {
    return { ok: false, status: 500, error: 'Invalid webhook verification configuration' }
  }

  if (!req || typeof req !== 'object' || typeof req.rawBody !== 'string') {
    return { ok: false, status: 401, error: 'Invalid webhook request' }
  }

  const sigHeader = getSingleHeader(req.headers, 'x-signature')
  if (!sigHeader.present || sigHeader.invalid || !HEX_SHA256_RE.test(sigHeader.value)) {
    return { ok: false, status: 401, error: 'Invalid webhook signature' }
  }

  const tsHeader = getSingleHeader(req.headers, 'x-timestamp')
  if (tsHeader.invalid) {
    return { ok: false, status: 401, error: 'Invalid webhook timestamp' }
  }

  let signedPayload
  if (tsHeader.present) {
    if (!UNIX_SECONDS_RE.test(tsHeader.value)) {
      return { ok: false, status: 401, error: 'Invalid webhook timestamp' }
    }
    const timestampSec = Number(tsHeader.value)
    if (!Number.isSafeInteger(timestampSec) || Math.abs(effectiveNowSec - timestampSec) > maxSkewSec) {
      return { ok: false, status: 401, error: 'Webhook timestamp outside allowed window' }
    }
    signedPayload = `${tsHeader.value}.${req.rawBody}`
  } else if (requireTimestamp) {
    return { ok: false, status: 401, error: 'Missing webhook timestamp' }
  } else {
    signedPayload = req.rawBody
  }

  const providedDigest = Buffer.from(sigHeader.value, 'hex')
  const expectedDigest = createHmac('sha256', secret).update(signedPayload, 'utf8').digest()

  if (providedDigest.length !== expectedDigest.length || !timingSafeEqual(providedDigest, expectedDigest)) {
    return { ok: false, status: 401, error: 'Invalid webhook signature' }
  }

  return { ok: true, status: 200 }
}

export function canAccessPreviewRoute(_req, config) {
  if (!config || typeof config !== 'object' || typeof config.env !== 'string') {
    return { allowed: false, status: 404 }
  }

  if (config.allowPreview !== undefined && typeof config.allowPreview !== 'boolean') {
    return { allowed: false, status: 404 }
  }

  if (config.allowPreview === false) {
    return { allowed: false, status: 404 }
  }

  if (config.env === 'production' || !ALLOWED_PREVIEW_ENVS.has(config.env)) {
    return { allowed: false, status: 404 }
  }

  return { allowed: true }
}
