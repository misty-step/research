import { createHmac, timingSafeEqual } from 'node:crypto'

const HEX_SHA256_RE = /^[0-9a-f]{64}$/i
const UNIX_SECONDS_RE = /^\d+$/
const DEFAULT_MAX_SKEW_SEC = 300
const ALLOWED_PREVIEW_ENVS = new Set(['preview', 'development', 'test'])

function getHeader(headers, targetName) {
  if (!headers || typeof headers !== 'object') return null

  let found = null
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() !== targetName) continue
    if (found !== null || typeof value !== 'string') return null
    found = value
  }
  return found
}

export function verifyWebhookRequest(req, config = {}) {
  const secret = config?.secret
  if (typeof secret !== 'string' || secret.length === 0) {
    return { ok: false, status: 500, error: 'Webhook secret is not configured' }
  }

  const maxSkewSec = config?.maxSkewSec ?? DEFAULT_MAX_SKEW_SEC
  if (typeof maxSkewSec !== 'number' || !Number.isFinite(maxSkewSec) || maxSkewSec < 0) {
    return { ok: false, status: 500, error: 'Invalid maxSkewSec configuration' }
  }

  const nowSec = config?.nowSec ?? Math.floor(Date.now() / 1000)
  if (typeof nowSec !== 'number' || !Number.isFinite(nowSec)) {
    return { ok: false, status: 500, error: 'Invalid nowSec configuration' }
  }

  if (!req || typeof req.rawBody !== 'string') {
    return { ok: false, status: 401, error: 'Invalid request payload' }
  }

  const signature = getHeader(req.headers, 'x-signature')
  if (!signature || !HEX_SHA256_RE.test(signature)) {
    return { ok: false, status: 401, error: 'Invalid signature' }
  }

  const requireTimestamp = config?.requireTimestamp !== false
  const timestampHeader = getHeader(req.headers, 'x-timestamp')

  let payload
  if (timestampHeader !== null && timestampHeader.length > 0) {
    if (!UNIX_SECONDS_RE.test(timestampHeader)) {
      return { ok: false, status: 401, error: 'Invalid timestamp' }
    }
    const timestampSec = Number(timestampHeader)
    if (!Number.isSafeInteger(timestampSec) || Math.abs(nowSec - timestampSec) > maxSkewSec) {
      return { ok: false, status: 401, error: 'Timestamp outside allowed window' }
    }
    payload = `${timestampHeader}.${req.rawBody}`
  } else if (requireTimestamp) {
    return { ok: false, status: 401, error: 'Missing timestamp' }
  } else {
    payload = req.rawBody
  }

  const expectedDigest = createHmac('sha256', secret).update(payload, 'utf8').digest()
  const providedDigest = Buffer.from(signature, 'hex')

  if (
    providedDigest.length !== expectedDigest.length ||
    !timingSafeEqual(providedDigest, expectedDigest)
  ) {
    return { ok: false, status: 401, error: 'Invalid signature' }
  }

  return { ok: true, status: 200 }
}

export function canAccessPreviewRoute(_req, config = {}) {
  if (config?.allowPreview === false) {
    return { allowed: false, status: 404 }
  }

  const env = typeof config?.env === 'string' ? config.env.trim().toLowerCase() : ''
  if (ALLOWED_PREVIEW_ENVS.has(env)) {
    return { allowed: true }
  }

  return { allowed: false, status: 404 }
}
