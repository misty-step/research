import { randomUUID } from 'node:crypto'

export function createLeaseQueue({ nowFn = Date.now, leaseMs = 30000, maxAttempts = 3 } = {}) {
  if (typeof nowFn !== 'function') {
    throw new TypeError('nowFn must be a function')
  }
  if (typeof leaseMs !== 'number' || !Number.isFinite(leaseMs) || leaseMs <= 0) {
    throw new RangeError('leaseMs must be a finite positive number')
  }
  if (!Number.isInteger(maxAttempts) || maxAttempts <= 0) {
    throw new RangeError('maxAttempts must be a positive integer')
  }

  const jobs = []
  const byId = new Map()
  const byIdempotencyKey = new Map()
  let seq = 1

  function clone(value) {
    if (value === undefined || value === null || typeof value !== 'object') {
      return value
    }
    return structuredClone(value)
  }

  function snapshot(job) {
    return {
      jobId: job.jobId,
      idempotencyKey: job.idempotencyKey,
      payload: clone(job.payload),
      status: job.status,
      attempts: job.attempts,
      leaseToken: job.leaseToken,
      leaseOwner: job.leaseOwner,
      leaseExpiresAt: job.leaseExpiresAt,
      ...(Object.prototype.hasOwnProperty.call(job, 'result') ? { result: clone(job.result) } : {}),
      ...(Object.prototype.hasOwnProperty.call(job, 'lastError') ? { lastError: clone(job.lastError) } : {}),
    }
  }

  function expireIfNeeded(job, now) {
    if (job.status !== 'leased' || job.leaseExpiresAt > now) {
      return false
    }
    job.leaseToken = null
    job.leaseOwner = null
    job.leaseExpiresAt = 0
    if (job.attempts >= maxAttempts) {
      job.status = 'dead_letter'
      if (!Object.prototype.hasOwnProperty.call(job, 'lastError')) {
        job.lastError = 'lease_expired'
      }
    } else {
      job.status = 'queued'
    }
    return true
  }

  function validateLease(jobId, leaseToken, now) {
    const job = byId.get(jobId)
    if (!job) {
      return { ok: false, reason: 'not_found' }
    }
    if (expireIfNeeded(job, now)) {
      return { ok: false, status: job.status, reason: 'lease_expired' }
    }
    if (job.status !== 'leased') {
      return { ok: false, status: job.status, reason: 'not_leased' }
    }
    if (typeof leaseToken !== 'string' || job.leaseToken !== leaseToken) {
      return { ok: false, status: job.status, reason: 'invalid_lease_token' }
    }
    return { ok: true, job }
  }

  return {
    enqueue({ idempotencyKey, payload } = {}) {
      if (idempotencyKey !== undefined && idempotencyKey !== null) {
        if (typeof idempotencyKey !== 'string' || idempotencyKey.length === 0) {
          throw new TypeError('idempotencyKey must be a non-empty string when provided')
        }
        const existingId = byIdempotencyKey.get(idempotencyKey)
        if (existingId !== undefined) {
          const existing = byId.get(existingId)
          return { jobId: existing.jobId, created: false, status: existing.status }
        }
      }

      const job = {
        jobId: `job-${seq++}`,
        idempotencyKey: idempotencyKey ?? null,
        payload: clone(payload),
        status: 'queued',
        attempts: 0,
        leaseToken: null,
        leaseOwner: null,
        leaseExpiresAt: 0,
      }
      jobs.push(job)
      byId.set(job.jobId, job)
      if (job.idempotencyKey !== null) {
        byIdempotencyKey.set(job.idempotencyKey, job.jobId)
      }
      return { jobId: job.jobId, created: true, status: job.status }
    },

    claim(workerId) {
      if (typeof workerId !== 'string' || workerId.length === 0) {
        throw new TypeError('workerId must be a non-empty string')
      }
      const now = nowFn()
      let candidate = null
      for (const job of jobs) {
        if (job.status === 'leased') {
          expireIfNeeded(job, now)
        }
        if (candidate === null && job.status === 'queued') {
          candidate = job
        }
      }
      if (!candidate) {
        return null
      }
      candidate.status = 'leased'
      candidate.attempts += 1
      candidate.leaseOwner = workerId
      candidate.leaseToken = `${candidate.jobId}:${candidate.attempts}:${randomUUID()}`
      candidate.leaseExpiresAt = now + leaseMs
      return {
        jobId: candidate.jobId,
        leaseToken: candidate.leaseToken,
        attempt: candidate.attempts,
        payload: clone(candidate.payload),
      }
    },

    heartbeat(jobId, leaseToken) {
      const now = nowFn()
      const check = validateLease(jobId, leaseToken, now)
      if (!check.ok) {
        return check
      }
      check.job.leaseExpiresAt = now + leaseMs
      return { ok: true, status: check.job.status, leaseExpiresAt: check.job.leaseExpiresAt }
    },

    complete(jobId, leaseToken, result) {
      const now = nowFn()
      const check = validateLease(jobId, leaseToken, now)
      if (!check.ok) {
        return check
      }
      const { job } = check
      job.status = 'completed'
      job.result = clone(result)
      job.leaseToken = null
      job.leaseOwner = null
      job.leaseExpiresAt = 0
      return { ok: true, status: job.status }
    },

    fail(jobId, leaseToken, error) {
      const now = nowFn()
      const check = validateLease(jobId, leaseToken, now)
      if (!check.ok) {
        return check
      }
      const { job } = check
      job.lastError = clone(error)
      job.leaseToken = null
      job.leaseOwner = null
      job.leaseExpiresAt = 0
      job.status = job.attempts >= maxAttempts ? 'dead_letter' : 'queued'
      return { ok: true, status: job.status }
    },

    getJob(jobId) {
      const job = byId.get(jobId)
      if (!job) {
        return null
      }
      expireIfNeeded(job, nowFn())
      return snapshot(job)
    },
  }
}
