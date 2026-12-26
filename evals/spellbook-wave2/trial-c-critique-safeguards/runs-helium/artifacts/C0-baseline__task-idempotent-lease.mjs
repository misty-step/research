import { randomUUID } from 'node:crypto'

function cloneValue(value) {
  if (value === undefined || value === null || typeof value !== 'object') {
    return value
  }
  return structuredClone(value)
}

function serializeError(error) {
  if (error instanceof Error) {
    return error.message
  }
  return error
}

function snapshotJob(job) {
  return {
    jobId: job.jobId,
    idempotencyKey: job.idempotencyKey,
    payload: cloneValue(job.payload),
    status: job.status,
    attempts: job.attempts,
    leaseToken: job.leaseToken,
    leaseExpiresAt: job.leaseExpiresAt,
    workerId: job.workerId,
    lastError: cloneValue(job.lastError),
    result: cloneValue(job.result),
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
  }
}

export function createLeaseQueue({ nowFn = Date.now, leaseMs = 30000, maxAttempts = 3 } = {}) {
  if (typeof nowFn !== 'function') {
    throw new TypeError('nowFn must be a function')
  }
  if (!Number.isFinite(leaseMs) || leaseMs <= 0) {
    throw new RangeError('leaseMs must be a positive finite number')
  }
  if (!Number.isInteger(maxAttempts) || maxAttempts <= 0) {
    throw new RangeError('maxAttempts must be a positive integer')
  }

  const jobsById = new Map()
  const jobIdByKey = new Map()
  let seq = 1

  function reapExpired(now) {
    for (const job of jobsById.values()) {
      if (job.status === 'leased' && job.leaseExpiresAt <= now) {
        job.leaseToken = null
        job.leaseExpiresAt = 0
        job.workerId = null
        job.updatedAt = now
        if (job.attempts >= maxAttempts) {
          job.status = 'dead_letter'
          if (job.lastError === null) {
            job.lastError = 'lease_expired'
          }
        } else {
          job.status = 'queued'
        }
      }
    }
  }

  function validateLease(job, leaseToken) {
    if (!job) {
      return { ok: false, reason: 'not_found' }
    }
    if (job.status === 'completed') {
      return { ok: false, reason: 'already_completed', status: job.status }
    }
    if (job.status === 'dead_letter') {
      return { ok: false, reason: 'dead_letter', status: job.status }
    }
    if (job.status !== 'leased') {
      return { ok: false, reason: 'not_leased', status: job.status }
    }
    if (typeof leaseToken !== 'string' || leaseToken.length === 0 || job.leaseToken !== leaseToken) {
      return { ok: false, reason: 'invalid_lease', status: job.status }
    }
    return null
  }

  return {
    enqueue({ idempotencyKey, payload } = {}) {
      const now = nowFn()
      reapExpired(now)

      if (idempotencyKey !== undefined && idempotencyKey !== null) {
        const existingId = jobIdByKey.get(idempotencyKey)
        if (existingId !== undefined) {
          const existing = jobsById.get(existingId)
          return { jobId: existing.jobId, created: false, status: existing.status }
        }
      }

      const job = {
        jobId: `job-${seq++}`,
        idempotencyKey: idempotencyKey ?? null,
        payload: cloneValue(payload),
        status: 'queued',
        attempts: 0,
        leaseToken: null,
        leaseExpiresAt: 0,
        workerId: null,
        lastError: null,
        result: undefined,
        createdAt: now,
        updatedAt: now,
      }

      jobsById.set(job.jobId, job)
      if (job.idempotencyKey !== null) {
        jobIdByKey.set(job.idempotencyKey, job.jobId)
      }

      return { jobId: job.jobId, created: true, status: job.status }
    },

    claim(workerId) {
      if (typeof workerId !== 'string' || workerId.length === 0) {
        throw new TypeError('workerId must be a non-empty string')
      }

      const now = nowFn()
      reapExpired(now)

      for (const job of jobsById.values()) {
        if (job.status === 'queued') {
          job.status = 'leased'
          job.attempts += 1
          job.workerId = workerId
          job.leaseToken = `${workerId}-${job.attempts}-${randomUUID()}`
          job.leaseExpiresAt = now + leaseMs
          job.updatedAt = now
          return {
            jobId: job.jobId,
            leaseToken: job.leaseToken,
            attempt: job.attempts,
            payload: cloneValue(job.payload),
            leaseExpiresAt: job.leaseExpiresAt,
          }
        }
      }

      return null
    },

    heartbeat(jobId, leaseToken) {
      const now = nowFn()
      reapExpired(now)

      const job = jobsById.get(jobId)
      const error = validateLease(job, leaseToken)
      if (error) return error

      job.leaseExpiresAt = now + leaseMs
      job.updatedAt = now
      return { ok: true, leaseExpiresAt: job.leaseExpiresAt }
    },

    complete(jobId, leaseToken, result) {
      const now = nowFn()
      reapExpired(now)

      const job = jobsById.get(jobId)
      const error = validateLease(job, leaseToken)
      if (error) return error

      job.status = 'completed'
      job.result = cloneValue(result)
      job.leaseToken = null
      job.leaseExpiresAt = 0
      job.workerId = null
      job.updatedAt = now
      return { ok: true, status: job.status }
    },

    fail(jobId, leaseToken, error) {
      const now = nowFn()
      reapExpired(now)

      const job = jobsById.get(jobId)
      const leaseError = validateLease(job, leaseToken)
      if (leaseError) return leaseError

      job.lastError = serializeError(error)
      job.leaseToken = null
      job.leaseExpiresAt = 0
      job.workerId = null
      job.updatedAt = now
      job.status = job.attempts >= maxAttempts ? 'dead_letter' : 'queued'
      return { ok: true, status: job.status }
    },

    getJob(jobId) {
      const now = nowFn()
      reapExpired(now)

      const job = jobsById.get(jobId)
      return job ? snapshotJob(job) : null
    },
  }
}
