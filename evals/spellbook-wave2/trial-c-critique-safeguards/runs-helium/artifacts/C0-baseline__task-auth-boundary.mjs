import { createHmac, timingSafeEqual } from 'node:crypto'

const SHA256_HEX_RE = /^[0-9a-f]{64}$/i
const UNIX_SECONDS_RE = /^\d+$/
const DEFAULT_MAX_SKEW_SEC = 300
const ALLOWED_PREVIEW_ENVS = new Set(['preview', 'development', 'test'])

function getHeader(headers, name) {
  if (!headers || typeof headers !== 'object') {
    return undefined
  }
  const target = name.toLowerCase()
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      return typeof value === 'string' ? value.trim() : undefined
    }
  }
  return undefined
}

export function verifyWebhookRequest(req, config = {}) {
  if (!config || typeof config !== 'object' || typeof config.secret !== 'string' || config.secret.length === 0) {
    return { ok: false, status: 500, error: 'Webhook secret not configured' }
  }

  if (!req || typeof req !== 'object' || typeof req.rawBody !== 'string') {
    return { ok: false, status: 401, error: 'Invalid request body' }
  }

  const headers = req.headers
  const sig = getHeader(headers, 'x-signature')
  if (!sig || !SHA256_HEX_RE.test(sig)) {
    return { ok: false, status: 401, error: 'Invalid signature' }
  }

  const requireTimestamp = config.requireTimestamp !== false
  const timestampHeader = getHeader(headers, 'x-timestamp')

  let payload = req.rawBody
  if (timestampHeader !== undefined && timestampHeader !== '') {
    if (!UNIX_SECONDS_RE.test(timestampHeader)) {
      return { ok: false, status: 401, error: 'Invalid timestamp' }
    }
    const timestamp = Number(timestampHeader)
    if (!Number.isSafeInteger(timestamp)) {
      return { ok: false, status: 401, error: 'Invalid timestamp' }
    }
    const maxSkewSec =
      typeof config.maxSkewSec === 'number' && Number.isFinite(config.maxSkewSec) && config.maxSkewSec >= 0
        ? config.maxSkewSec
        : DEFAULT_MAX_SKEW_SEC
    const nowSec =
      typeof config.nowSec === 'number' && Number.isFinite(config.nowSec)
        ? config.nowSec
        : Math.floor(Date.now() / 1000)

    if (Math.abs(nowSec - timestamp) > maxSkewSec) {
      return { ok: false, status: 401, error: 'Timestamp expired' }
    }
    payload = `${timestampHeader}.${req.rawBody}`
  } else if (requireTimestamp) {
    return { ok: false, status: 401, error: 'Missing timestamp' }
  }

  const expectedHex = createHmac('sha256', config.secret).update(payload, 'utf8').digest('hex')
  const providedBuf = Buffer.from(sig, 'hex')
  const expectedBuf = Buffer.from(expectedHex, 'hex')

  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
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
