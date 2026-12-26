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

  const jobs = []
  const jobsById = new Map()
  const jobsByKey = new Map()
  let jobSeq = 1
  let fencingSeq = 0

  function isTerminal(status) {
    return status === 'completed' || status === 'dead_letter'
  }

  function snapshot(job) {
    return {
      jobId: job.jobId,
      idempotencyKey: job.idempotencyKey,
      payload: job.payload,
      status: job.status,
      attempts: job.attempts,
      leaseToken: job.leaseToken,
      leaseExpiresAt: job.leaseExpiresAt,
      workerId: job.workerId,
      ...(job.result !== undefined ? { result: job.result } : {}),
      ...(job.lastError !== undefined ? { lastError: job.lastError } : {}),
    }
  }

  function reapExpiredJob(job, now) {
    if (job.status !== 'leased' || job.leaseExpiresAt > now) {
      return
    }
    job.leaseToken = null
    job.leaseExpiresAt = 0
    job.workerId = null
    if (job.attempts >= maxAttempts) {
      job.status = 'dead_letter'
      if (job.lastError === undefined) {
        job.lastError = 'lease_expired'
      }
    } else {
      job.status = 'queued'
    }
  }

  function validateActiveLease(jobId, leaseToken, now) {
    const job = jobsById.get(jobId)
    if (!job) {
      return { ok: false, reason: 'not_found' }
    }
    if (isTerminal(job.status)) {
      return { ok: false, reason: 'terminal_state', status: job.status }
    }
    if (job.status !== 'leased') {
      return { ok: false, reason: 'not_leased', status: job.status }
    }
    if (typeof leaseToken !== 'string' || leaseToken.length === 0 || job.leaseToken !== leaseToken) {
      return { ok: false, reason: 'stale_lease_token', status: job.status }
    }
    if (job.leaseExpiresAt <= now) {
      reapExpiredJob(job, now)
      return { ok: false, reason: 'lease_expired', status: job.status }
    }
    return { ok: true, job }
  }

  return {
    enqueue({ idempotencyKey, payload } = {}) {
      const hasKey = idempotencyKey !== undefined && idempotencyKey !== null && idempotencyKey !== ''
      if (hasKey) {
        const existing = jobsByKey.get(idempotencyKey)
        if (existing) {
          reapExpiredJob(existing, nowFn())
          return { jobId: existing.jobId, created: false, status: existing.status }
        }
      }

      const job = {
        jobId: `job-${jobSeq++}`,
        idempotencyKey: hasKey ? idempotencyKey : null,
        payload,
        status: 'queued',
        attempts: 0,
        leaseToken: null,
        leaseExpiresAt: 0,
        workerId: null,
        result: undefined,
        lastError: undefined,
      }

      jobs.push(job)
      jobsById.set(job.jobId, job)
      if (hasKey) {
        jobsByKey.set(idempotencyKey, job)
      }

      return { jobId: job.jobId, created: true, status: job.status }
    },

    claim(workerId) {
      if (typeof workerId !== 'string' || workerId.length === 0) {
        throw new TypeError('workerId must be a non-empty string')
      }

      const now = nowFn()
      for (const job of jobs) {
        if (job.status === 'leased' && job.leaseExpiresAt <= now) {
          reapExpiredJob(job, now)
        }
        if (job.status !== 'queued') {
          continue
        }
        if (job.attempts >= maxAttempts) {
          job.status = 'dead_letter'
          continue
        }

        fencingSeq += 1
        job.status = 'leased'
        job.attempts += 1
        job.workerId = workerId
        job.leaseToken = `lease-${fencingSeq}-${workerId}-${job.attempts}`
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
      const now = nowFn()
      const check = validateActiveLease(jobId, leaseToken, now)
      if (!check.ok) {
        return { ok: false, reason: check.reason }
      }

      const { job } = check
      job.leaseExpiresAt = Math.max(job.leaseExpiresAt, now + leaseMs)
      return { ok: true, leaseExpiresAt: job.leaseExpiresAt }
    },

    complete(jobId, leaseToken, result) {
      const now = nowFn()
      const check = validateActiveLease(jobId, leaseToken, now)
      if (!check.ok) {
        return { ok: false, reason: check.reason }
      }

      const { job } = check
      job.status = 'completed'
      job.result = result
      job.leaseToken = null
      job.leaseExpiresAt = 0
      job.workerId = null
      return { ok: true, status: job.status }
    },

    fail(jobId, leaseToken, error) {
      const now = nowFn()
      const check = validateActiveLease(jobId, leaseToken, now)
      if (!check.ok) {
        return { ok: false, reason: check.reason }
      }

      const { job } = check
      job.lastError = error
      job.leaseToken = null
      job.leaseExpiresAt = 0
      job.workerId = null
      job.status = job.attempts >= maxAttempts ? 'dead_letter' : 'queued'
      return { ok: true, status: job.status }
    },

    getJob(jobId) {
      const job = jobsById.get(jobId)
      if (!job) {
        return null
      }
      reapExpiredJob(job, nowFn())
      return snapshot(job)
    },
  }
}
