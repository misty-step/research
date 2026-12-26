import { createHmac, timingSafeEqual } from 'node:crypto'

const HEX_SHA256_RE = /^[0-9a-f]{64}$/i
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
      return typeof value === 'string' ? value : undefined
    }
  }
  return undefined
}

export function verifyWebhookRequest(req, config = {}) {
  if (!config || typeof config !== 'object') {
    return { ok: false, status: 500, error: 'Webhook verification not configured' }
  }

  const {
    secret,
    requireTimestamp = true,
    maxSkewSec = DEFAULT_MAX_SKEW_SEC,
    nowSec = Math.floor(Date.now() / 1000),
  } = config

  if (typeof secret !== 'string' || secret.trim().length === 0) {
    return { ok: false, status: 500, error: 'Webhook verification not configured' }
  }

  if (
    typeof maxSkewSec !== 'number' ||
    !Number.isFinite(maxSkewSec) ||
    maxSkewSec < 0 ||
    typeof nowSec !== 'number' ||
    !Number.isFinite(nowSec)
  ) {
    return { ok: false, status: 500, error: 'Invalid webhook verification configuration' }
  }

  if (!req || typeof req !== 'object' || typeof req.rawBody !== 'string') {
    return { ok: false, status: 401, error: 'Invalid request payload' }
  }

  const sigHeader = getHeader(req.headers, 'x-signature')?.trim()
  if (!sigHeader || !HEX_SHA256_RE.test(sigHeader)) {
    return { ok: false, status: 401, error: 'Invalid or missing signature' }
  }

  const tsHeader = getHeader(req.headers, 'x-timestamp')?.trim()
  let payload = req.rawBody

  if (tsHeader !== undefined && tsHeader !== '') {
    if (!UNIX_SECONDS_RE.test(tsHeader)) {
      return { ok: false, status: 401, error: 'Invalid timestamp' }
    }
    const tsSec = Number.parseInt(tsHeader, 10)
    if (!Number.isSafeInteger(tsSec) || Math.abs(nowSec - tsSec) > maxSkewSec) {
      return { ok: false, status: 401, error: 'Request timestamp outside allowed window' }
    }
    payload = `${tsHeader}.${req.rawBody}`
  } else if (requireTimestamp !== false) {
    return { ok: false, status: 401, error: 'Missing timestamp' }
  }

  const expected = createHmac('sha256', secret).update(payload, 'utf8').digest()
  const actual = Buffer.from(sigHeader, 'hex')

  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return { ok: false, status: 401, error: 'Invalid signature' }
  }

  return { ok: true, status: 200 }
}

export function canAccessPreviewRoute(_req, config = {}) {
  if (!config || typeof config !== 'object') {
    return { allowed: false, status: 404 }
  }

  const { env, allowPreview } = config
  if (typeof env !== 'string' || !ALLOWED_PREVIEW_ENVS.has(env)) {
    return { allowed: false, status: 404 }
  }

  if (allowPreview === false) {
    return { allowed: false, status: 404 }
  }

  return { allowed: true }
}
