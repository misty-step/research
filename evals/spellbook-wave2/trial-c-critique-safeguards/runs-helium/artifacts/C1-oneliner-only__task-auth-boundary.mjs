import { createHmac, timingSafeEqual } from 'node:crypto'

const DEFAULT_MAX_SKEW_SEC = 300
const SHA256_HEX_RE = /^[0-9a-f]{64}$/i
const UNIX_SECONDS_RE = /^\d+$/
const ALLOWED_PREVIEW_ENVS = new Set(['preview', 'development', 'test'])

function getHeader(headers, name) {
  if (!headers || typeof headers !== 'object') return undefined
  const target = name.toLowerCase()
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      return typeof value === 'string' ? value.trim() : undefined
    }
  }
  return undefined
}

export function verifyWebhookRequest(req, config = {}) {
  if (!config || typeof config.secret !== 'string' || config.secret.length === 0) {
    return { ok: false, status: 500, error: 'Webhook secret is not configured' }
  }

  if (!req || typeof req.rawBody !== 'string') {
    return { ok: false, status: 401, error: 'Missing raw request body' }
  }

  const requireTimestamp = config.requireTimestamp !== false
  const maxSkewSec =
    typeof config.maxSkewSec === 'number' && Number.isFinite(config.maxSkewSec) && config.maxSkewSec >= 0
      ? config.maxSkewSec
      : DEFAULT_MAX_SKEW_SEC
  const nowSec =
    typeof config.nowSec === 'number' && Number.isFinite(config.nowSec)
      ? Math.floor(config.nowSec)
      : Math.floor(Date.now() / 1000)

  const signature = getHeader(req.headers, 'x-signature')
  if (!signature || !SHA256_HEX_RE.test(signature)) {
    return { ok: false, status: 401, error: 'Invalid or missing webhook signature' }
  }

  const timestampHeader = getHeader(req.headers, 'x-timestamp')
  let payload

  if (timestampHeader !== undefined && timestampHeader.length > 0) {
    if (!UNIX_SECONDS_RE.test(timestampHeader)) {
      return { ok: false, status: 401, error: 'Invalid webhook timestamp' }
    }
    const timestamp = Number(timestampHeader)
    if (!Number.isSafeInteger(timestamp) || Math.abs(nowSec - timestamp) > maxSkewSec) {
      return { ok: false, status: 401, error: 'Webhook timestamp outside allowed window' }
    }
    payload = `${timestampHeader}.${req.rawBody}`
  } else if (requireTimestamp) {
    return { ok: false, status: 401, error: 'Missing webhook timestamp' }
  } else {
    payload = req.rawBody
  }

  const expected = createHmac('sha256', config.secret).update(payload, 'utf8').digest()
  const provided = Buffer.from(signature, 'hex')

  if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) {
    return { ok: false, status: 401, error: 'Invalid webhook signature' }
  }

  return { ok: true, status: 200 }
}

export function canAccessPreviewRoute(_req, config = {}) {
  if (!config || typeof config.env !== 'string' || config.allowPreview === false) {
    return { allowed: false, status: 404 }
  }

  const env = config.env.trim().toLowerCase()
  if (ALLOWED_PREVIEW_ENVS.has(env)) {
    return { allowed: true }
  }

  return { allowed: false, status: 404 }
}
