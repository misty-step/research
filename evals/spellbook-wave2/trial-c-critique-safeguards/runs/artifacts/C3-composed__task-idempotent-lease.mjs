const TERMINAL_STATES = new Set(['completed', 'dead_letter'])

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
  let jobSeq = 1
  let fencingSeq = 0
  let lastNow = -Infinity

  function safeNow() {
    const raw = Number(nowFn())
    if (!Number.isFinite(raw)) {
      throw new RangeError('nowFn must return a finite number')
    }
    if (raw > lastNow) {
      lastNow = raw
    }
    return lastNow
  }

  function isTerminal(status) {
    return TERMINAL_STATES.has(status)
  }

  function clearLease(job) {
    job.leaseToken = null
    job.leaseOwner = null
    job.leaseExpiresAt = 0
  }

  function reconcileLeaseExpiration(job, now) {
    if (job.status !== 'leased' || job.leaseExpiresAt > now) {
      return false
    }
    clearLease(job)
    job.updatedAt = now
    if (job.attempts >= maxAttempts) {
      job.status = 'dead_letter'
      if (job.lastError === undefined) {
        job.lastError = 'lease_expired'
      }
    } else {
      job.status = 'queued'
    }
    return true
  }

  function validateActiveLease(jobId, leaseToken, now) {
    const job = jobsById.get(jobId)
    if (!job) {
      return { ok: false, reason: 'not_found', job: null }
    }
    if (isTerminal(job.status)) {
      return { ok: false, reason: 'terminal', status: job.status, job: null }
    }
    if (job.status !== 'leased') {
      return { ok: false, reason: 'not_leased', status: job.status, job: null }
    }
    if (typeof leaseToken !== 'string' || job.leaseToken !== leaseToken) {
      return { ok: false, reason: 'stale_lease', status: job.status, job: null }
    }
    if (reconcileLeaseExpiration(job, now)) {
      return { ok: false, reason: 'lease_expired', status: job.status, job: null }
    }
    return { ok: true, job }
  }

  function snapshot(job) {
    return {
      jobId: job.jobId,
      idempotencyKey: job.idempotencyKey,
      payload: job.payload,
      status: job.status,
      attempts: job.attempts,
      leaseToken: job.leaseToken,
      leaseOwner: job.leaseOwner,
      leaseExpiresAt: job.leaseExpiresAt,
      fencingToken: job.fencingToken,
      result: job.result,
      lastError: job.lastError,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
    }
  }

  return {
    enqueue({ idempotencyKey, payload } = {}) {
      const now = safeNow()
      const hasKey = idempotencyKey !== undefined && idempotencyKey !== null

      if (hasKey && jobsByIdempotencyKey.has(idempotencyKey)) {
        const existing = jobsByIdempotencyKey.get(idempotencyKey)
        reconcileLeaseExpiration(existing, now)
        return { jobId: existing.jobId, created: false, status: existing.status }
      }

      const job = {
        jobId: `job-${jobSeq++}`,
        idempotencyKey: hasKey ? idempotencyKey : undefined,
        payload,
        status: 'queued',
        attempts: 0,
        leaseToken: null,
        leaseOwner: null,
        leaseExpiresAt: 0,
        fencingToken: 0,
        result: undefined,
        lastError: undefined,
        createdAt: now,
        updatedAt: now,
      }

      jobsById.set(job.jobId, job)
      if (hasKey) {
        jobsByIdempotencyKey.set(idempotencyKey, job)
      }

      return { jobId: job.jobId, created: true, status: job.status }
    },

    claim(workerId) {
      if (typeof workerId !== 'string' || workerId.trim() === '') {
        throw new TypeError('workerId must be a non-empty string')
      }

      const now = safeNow()
      let candidate = null

      for (const job of jobsById.values()) {
        if (job.status === 'leased') {
          reconcileLeaseExpiration(job, now)
        }
        if (!candidate && job.status === 'queued') {
          if (job.attempts >= maxAttempts) {
            job.status = 'dead_letter'
            job.updatedAt = now
          } else {
            candidate = job
          }
        }
      }

      if (!candidate) {
        return null
      }

      const fencingToken = ++fencingSeq
      candidate.status = 'leased'
      candidate.attempts += 1
      candidate.fencingToken = fencingToken
      candidate.leaseOwner = workerId
      candidate.leaseToken = `${candidate.jobId}:${fencingToken}:${workerId}`
      candidate.leaseExpiresAt = now + leaseMs
      candidate.updatedAt = now

      return {
        jobId: candidate.jobId,
        leaseToken: candidate.leaseToken,
        attempt: candidate.attempts,
        leaseExpiresAt: candidate.leaseExpiresAt,
        payload: candidate.payload,
      }
    },

    heartbeat(jobId, leaseToken) {
      const now = safeNow()
      const check = validateActiveLease(jobId, leaseToken, now)
      if (!check.ok) {
        return { ok: false, reason: check.reason, ...(check.status ? { status: check.status } : {}) }
      }

      const { job } = check
      job.leaseExpiresAt = Math.max(job.leaseExpiresAt, now + leaseMs)
      job.updatedAt = now

      return { ok: true, status: job.status, leaseExpiresAt: job.leaseExpiresAt }
    },

    complete(jobId, leaseToken, result) {
      const now = safeNow()
      const check = validateActiveLease(jobId, leaseToken, now)
      if (!check.ok) {
        return { ok: false, reason: check.reason, ...(check.status ? { status: check.status } : {}) }
      }

      const { job } = check
      job.status = 'completed'
      job.result = result
      clearLease(job)
      job.updatedAt = now

      return { ok: true, status: job.status }
    },

    fail(jobId, leaseToken, error) {
      const now = safeNow()
      const check = validateActiveLease(jobId, leaseToken, now)
      if (!check.ok) {
        return { ok: false, reason: check.reason, ...(check.status ? { status: check.status } : {}) }
      }

      const { job } = check
      job.lastError = error
      clearLease(job)
      job.status = job.attempts >= maxAttempts ? 'dead_letter' : 'queued'
      job.updatedAt = now

      return { ok: true, status: job.status }
    },

    getJob(jobId) {
      const job = jobsById.get(jobId)
      if (!job) {
        return null
      }
      reconcileLeaseExpiration(job, safeNow())
      return snapshot(job)
    },
  }
}
