export function createLeaseQueue({ nowFn = Date.now, leaseMs = 30000, maxAttempts = 3 } = {}) {
  if (typeof nowFn !== 'function') {
    throw new TypeError('nowFn must be a function')
  }
  if (typeof leaseMs !== 'number' || !Number.isFinite(leaseMs) || leaseMs <= 0) {
    throw new RangeError('leaseMs must be a positive finite number')
  }
  if (!Number.isInteger(maxAttempts) || maxAttempts <= 0) {
    throw new RangeError('maxAttempts must be a positive integer')
  }

  const jobs = new Map()
  const idempotencyIndex = new Map()
  let jobSeq = 1
  let tokenSeq = 0

  function isTerminal(status) {
    return status === 'completed' || status === 'dead_letter'
  }

  function clearLease(job) {
    job.leaseToken = null
    job.leaseExpiresAt = 0
    job.workerId = null
  }

  function validateLease(jobId, leaseToken) {
    const job = jobs.get(jobId)
    if (!job) {
      return { ok: false, reason: 'not_found' }
    }
    if (isTerminal(job.status)) {
      return { ok: false, reason: 'terminal', status: job.status }
    }
    if (job.status !== 'leased') {
      return { ok: false, reason: 'not_leased', status: job.status }
    }
    if (typeof leaseToken !== 'string' || job.leaseToken !== leaseToken) {
      return { ok: false, reason: 'stale_token', status: job.status }
    }
    const now = nowFn()
    if (now >= job.leaseExpiresAt) {
      if (job.attempts >= maxAttempts) {
        job.status = 'dead_letter'
        clearLease(job)
      }
      return { ok: false, reason: 'lease_expired', status: job.status }
    }
    return { ok: true, job, now }
  }

  return {
    enqueue({ idempotencyKey, payload } = {}) {
      if (idempotencyKey !== undefined && idempotencyKey !== null) {
        const existingId = idempotencyIndex.get(idempotencyKey)
        if (existingId !== undefined) {
          const existing = jobs.get(existingId)
          return { jobId: existing.jobId, created: false, status: existing.status }
        }
      }

      const job = {
        jobId: `job-${jobSeq++}`,
        idempotencyKey,
        payload,
        status: 'queued',
        attempts: 0,
        leaseToken: null,
        leaseExpiresAt: 0,
        workerId: null,
      }
      jobs.set(job.jobId, job)
      if (idempotencyKey !== undefined && idempotencyKey !== null) {
        idempotencyIndex.set(idempotencyKey, job.jobId)
      }
      return { jobId: job.jobId, created: true, status: job.status }
    },

    claim(workerId) {
      const now = nowFn()
      for (const job of jobs.values()) {
        if (isTerminal(job.status)) continue

        if (job.status === 'leased' && job.leaseExpiresAt <= now) {
          if (job.attempts >= maxAttempts) {
            job.status = 'dead_letter'
            clearLease(job)
            continue
          }
        } else if (job.status !== 'queued') {
          continue
        }

        if (job.attempts >= maxAttempts) {
          job.status = 'dead_letter'
          clearLease(job)
          continue
        }

        job.status = 'leased'
        job.attempts += 1
        job.workerId = workerId
        job.leaseToken = `${workerId}-${++tokenSeq}`
        job.leaseExpiresAt = now + leaseMs
        return {
          jobId: job.jobId,
          leaseToken: job.leaseToken,
          attempt: job.attempts,
          payload: job.payload,
        }
      }
      return null
    },

    heartbeat(jobId, leaseToken) {
      const check = validateLease(jobId, leaseToken)
      if (!check.ok) {
        return check.status !== undefined
          ? { ok: false, reason: check.reason, status: check.status }
          : { ok: false, reason: check.reason }
      }
      check.job.leaseExpiresAt = check.now + leaseMs
      return { ok: true, leaseExpiresAt: check.job.leaseExpiresAt }
    },

    complete(jobId, leaseToken, result) {
      const check = validateLease(jobId, leaseToken)
      if (!check.ok) {
        return check.status !== undefined
          ? { ok: false, reason: check.reason, status: check.status }
          : { ok: false, reason: check.reason }
      }
      check.job.status = 'completed'
      check.job.result = result
      clearLease(check.job)
      return { ok: true, status: check.job.status }
    },

    fail(jobId, leaseToken, error) {
      const check = validateLease(jobId, leaseToken)
      if (!check.ok) {
        return check.status !== undefined
          ? { ok: false, reason: check.reason, status: check.status }
          : { ok: false, reason: check.reason }
      }
      check.job.lastError = error
      clearLease(check.job)
      check.job.status = check.job.attempts >= maxAttempts ? 'dead_letter' : 'queued'
      return { ok: true, status: check.job.status }
    },

    getJob(jobId) {
      const job = jobs.get(jobId)
      return job ? { ...job } : null
    },
  }
}
