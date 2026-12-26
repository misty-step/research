import { createHmac, timingSafeEqual } from 'node:crypto'

const ALLOWED_PREVIEW_ENVS = new Set(['preview', 'development', 'test'])
const DEFAULT_MAX_SKEW_SEC = 300
const HEX_SHA256_RE = /^[0-9a-fA-F]{64}$/
const UNIX_SECONDS_RE = /^\d+$/

function getHeader(headers, name) {
  if (!headers || typeof headers !== 'object') return undefined
  const target = name.toLowerCase()
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === target) {
      const value = headers[key]
      return typeof value === 'string' ? value.trim() : undefined
    }
  }
  return undefined
}

export function verifyWebhookRequest(req, config = {}) {
  if (!config || typeof config.secret !== 'string' || config.secret.trim().length === 0) {
    return { ok: false, status: 500, error: 'Webhook verification is not configured' }
  }

  if (!req || typeof req.rawBody !== 'string') {
    return { ok: false, status: 401, error: 'Invalid request body' }
  }

  const requireTimestamp = config.requireTimestamp !== false
  const maxSkewSec =
    typeof config.maxSkewSec === 'number' && Number.isFinite(config.maxSkewSec) && config.maxSkewSec >= 0
      ? config.maxSkewSec
      : DEFAULT_MAX_SKEW_SEC
  const nowSec =
    typeof config.nowSec === 'number' && Number.isFinite(config.nowSec)
      ? config.nowSec
      : Math.floor(Date.now() / 1000)

  const signature = getHeader(req.headers, 'x-signature')
  if (!signature || !HEX_SHA256_RE.test(signature)) {
    return { ok: false, status: 401, error: 'Invalid webhook signature' }
  }

  const timestampHeader = getHeader(req.headers, 'x-timestamp')
  let payload = req.rawBody

  if (requireTimestamp || timestampHeader !== undefined) {
    if (!timestampHeader || !UNIX_SECONDS_RE.test(timestampHeader)) {
      return { ok: false, status: 401, error: 'Invalid or missing webhook timestamp' }
    }
    const timestampSec = Number(timestampHeader)
    if (!Number.isSafeInteger(timestampSec) || Math.abs(nowSec - timestampSec) > maxSkewSec) {
      return { ok: false, status: 401, error: 'Webhook timestamp outside allowed window' }
    }
    payload = `${timestampHeader}.${req.rawBody}`
  }

  const expectedDigest = createHmac('sha256', config.secret).update(payload, 'utf8').digest()
  const providedDigest = Buffer.from(signature, 'hex')

  if (providedDigest.length !== expectedDigest.length || !timingSafeEqual(providedDigest, expectedDigest)) {
    return { ok: false, status: 401, error: 'Invalid webhook signature' }
  }

  return { ok: true, status: 200 }
}

export function canAccessPreviewRoute(_req, config = {}) {
  if (!config || typeof config.env !== 'string') {
    return { allowed: false, status: 404 }
  }

  if (config.allowPreview === false) {
    return { allowed: false, status: 404 }
  }

  const env = config.env.trim().toLowerCase()
  if (ALLOWED_PREVIEW_ENVS.has(env)) {
    return { allowed: true }
  }

  return { allowed: false, status: 404 }
}
