function cloneValue(value) {
  if (value === null || typeof value !== 'object') {
    return value
  }
  try {
    return structuredClone(value)
  } catch {
    return value
  }
}

export function createLeaseQueue({ nowFn = Date.now, leaseMs = 30000, maxAttempts = 3 } = {}) {
  if (typeof nowFn !== 'function') {
    throw new TypeError('nowFn must be a function')
  }
  if (!Number.isFinite(leaseMs) || leaseMs <= 0) {
    throw new RangeError('leaseMs must be a positive finite number')
  }
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new RangeError('maxAttempts must be a positive integer')
  }

  const jobsById = new Map()
  const jobsByIdempotencyKey = new Map()
  let seq = 1
  let tokenSeq = 1

  function reconcileJob(job, now) {
    if (job.status === 'leased' && job.leaseExpiresAt <= now) {
      job.leaseToken = null
      job.workerId = null
      job.leaseExpiresAt = 0
      job.updatedAt = now
      if (job.attempts >= maxAttempts) {
        job.status = 'dead_letter'
        if (job.lastError == null) {
          job.lastError = 'lease_expired'
        }
      } else {
        job.status = 'queued'
      }
    }
  }

  function validateActiveLease(jobId, leaseToken, now) {
    const job = jobsById.get(jobId)
    if (!job) {
      return { ok: false, reason: 'not_found' }
    }
    reconcileJob(job, now)
    if (job.status !== 'leased') {
      return { ok: false, reason: 'not_leased', status: job.status }
    }
    if (typeof leaseToken !== 'string' || leaseToken.length === 0 || job.leaseToken !== leaseToken) {
      return { ok: false, reason: 'invalid_lease_token', status: job.status }
    }
    return { ok: true, job }
  }

  function snapshotJob(job) {
    return {
      jobId: job.jobId,
      idempotencyKey: job.idempotencyKey,
      payload: cloneValue(job.payload),
      status: job.status,
      attempts: job.attempts,
      maxAttempts: job.maxAttempts,
      workerId: job.workerId,
      leaseToken: job.leaseToken,
      leaseExpiresAt: job.leaseExpiresAt,
      result: cloneValue(job.result),
      lastError: cloneValue(job.lastError),
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
    }
  }

  return {
    enqueue({ idempotencyKey = null, payload } = {}) {
      const now = nowFn()
      if (idempotencyKey !== null && idempotencyKey !== undefined) {
        const existing = jobsByIdempotencyKey.get(idempotencyKey)
        if (existing) {
          reconcileJob(existing, now)
          return { jobId: existing.jobId, created: false, status: existing.status }
        }
      }

      const job = {
        jobId: `job-${seq++}`,
        idempotencyKey: idempotencyKey ?? null,
        payload: cloneValue(payload),
        status: 'queued',
        attempts: 0,
        maxAttempts,
        workerId: null,
        leaseToken: null,
        leaseExpiresAt: 0,
        result: undefined,
        lastError: null,
        createdAt: now,
        updatedAt: now,
      }

      jobsById.set(job.jobId, job)
      if (job.idempotencyKey !== null) {
        jobsByIdempotencyKey.set(job.idempotencyKey, job)
      }

      return { jobId: job.jobId, created: true, status: job.status }
    },

    claim(workerId) {
      if (typeof workerId !== 'string' || workerId.trim() === '') {
        throw new TypeError('workerId must be a non-empty string')
      }

      const now = nowFn()
      for (const job of jobsById.values()) {
        reconcileJob(job, now)
        if (job.status !== 'queued') {
          continue
        }
        if (job.attempts >= maxAttempts) {
          job.status = 'dead_letter'
          job.updatedAt = now
          continue
        }

        job.status = 'leased'
        job.attempts += 1
        job.workerId = workerId
        job.leaseToken = `${workerId}-${job.attempts}-${tokenSeq++}`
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

      return null
    },

    heartbeat(jobId, leaseToken) {
      const now = nowFn()
      const check = validateActiveLease(jobId, leaseToken, now)
      if (!check.ok) {
        return check.status ? { ok: false, reason: check.reason, status: check.status } : { ok: false, reason: check.reason }
      }

      const { job } = check
      job.leaseExpiresAt = now + leaseMs
      job.updatedAt = now
      return { ok: true, leaseExpiresAt: job.leaseExpiresAt }
    },

    complete(jobId, leaseToken, result) {
      const now = nowFn()
      const check = validateActiveLease(jobId, leaseToken, now)
      if (!check.ok) {
        return check.status ? { ok: false, reason: check.reason, status: check.status } : { ok: false, reason: check.reason }
      }

      const { job } = check
      job.status = 'completed'
      job.result = cloneValue(result)
      job.leaseToken = null
      job.workerId = null
      job.leaseExpiresAt = 0
      job.updatedAt = now
      return { ok: true, status: job.status }
    },

    fail(jobId, leaseToken, error) {
      const now = nowFn()
      const check = validateActiveLease(jobId, leaseToken, now)
      if (!check.ok) {
        return check.status ? { ok: false, reason: check.reason, status: check.status } : { ok: false, reason: check.reason }
      }

      const { job } = check
      job.lastError = cloneValue(error)
      job.leaseToken = null
      job.workerId = null
      job.leaseExpiresAt = 0
      job.updatedAt = now
      job.status = job.attempts >= maxAttempts ? 'dead_letter' : 'queued'
      return { ok: true, status: job.status }
    },

    getJob(jobId) {
      const job = jobsById.get(jobId)
      if (!job) {
        return null
      }
      reconcileJob(job, nowFn())
      return snapshotJob(job)
    },
  }
}
