import { createHmac, timingSafeEqual } from 'node:crypto'

const ALLOWED_PREVIEW_ENVS = new Set(['preview', 'development', 'test'])
const DEFAULT_MAX_SKEW_SEC = 300
const HEX_SHA256_RE = /^[0-9a-f]{64}$/i
const UNIX_SECONDS_RE = /^\d+$/

function getHeader(headers, name) {
  if (!headers || typeof headers !== 'object') return undefined
  const target = name.toLowerCase()
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      return typeof value === 'string' ? value : undefined
    }
  }
  return undefined
}

export function verifyWebhookRequest(req, config = {}) {
  if (!config || typeof config !== 'object') {
    return { ok: false, status: 500, error: 'Webhook verification misconfigured' }
  }

  const { secret, requireTimestamp = true, maxSkewSec = DEFAULT_MAX_SKEW_SEC, nowSec } = config

  if (typeof secret !== 'string' || secret.trim().length === 0) {
    return { ok: false, status: 500, error: 'Webhook secret is not configured' }
  }

  if (typeof maxSkewSec !== 'number' || !Number.isFinite(maxSkewSec) || maxSkewSec < 0) {
    return { ok: false, status: 500, error: 'Invalid replay window configuration' }
  }

  const currentSec = nowSec === undefined ? Math.floor(Date.now() / 1000) : nowSec
  if (typeof currentSec !== 'number' || !Number.isFinite(currentSec)) {
    return { ok: false, status: 500, error: 'Invalid clock configuration' }
  }

  if (!req || typeof req !== 'object' || typeof req.rawBody !== 'string') {
    return { ok: false, status: 401, error: 'Invalid webhook request' }
  }

  const signatureHeader = getHeader(req.headers, 'x-signature')
  if (!signatureHeader || !HEX_SHA256_RE.test(signatureHeader)) {
    return { ok: false, status: 401, error: 'Missing or invalid signature' }
  }

  const timestampHeader = getHeader(req.headers, 'x-timestamp')
  let signedPayload = req.rawBody

  if (requireTimestamp || timestampHeader !== undefined) {
    if (!timestampHeader || !UNIX_SECONDS_RE.test(timestampHeader)) {
      return { ok: false, status: 401, error: 'Missing or invalid timestamp' }
    }

    const timestampSec = Number(timestampHeader)
    if (!Number.isSafeInteger(timestampSec) || Math.abs(currentSec - timestampSec) > maxSkewSec) {
      return { ok: false, status: 401, error: 'Timestamp outside allowed window' }
    }

    signedPayload = `${timestampHeader}.${req.rawBody}`
  }

  const expected = createHmac('sha256', secret).update(signedPayload, 'utf8').digest()
  const provided = Buffer.from(signatureHeader, 'hex')

  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return { ok: false, status: 401, error: 'Invalid signature' }
  }

  return { ok: true, status: 200 }
}

export function canAccessPreviewRoute(_req, config = {}) {
  if (!config || typeof config !== 'object') {
    return { allowed: false, status: 404 }
  }

  if (config.allowPreview === false) {
    return { allowed: false, status: 404 }
  }

  if (typeof config.env === 'string' && ALLOWED_PREVIEW_ENVS.has(config.env)) {
    return { allowed: true }
  }

  return { allowed: false, status: 404 }
}
