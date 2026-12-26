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
  let leaseSeq = 1

  const isTerminal = (status) => status === 'completed' || status === 'dead_letter'

  const getNow = () => {
    const now = nowFn()
    if (!Number.isFinite(now)) {
      throw new RangeError('nowFn must return a finite number')
    }
    return now
  }

  const validateLease = (jobId, leaseToken, now) => {
    const job = jobsById.get(jobId)
    if (!job) return { ok: false, reason: 'not_found' }
    if (isTerminal(job.status)) return { ok: false, reason: 'terminal', status: job.status }
    if (job.status !== 'leased' || !leaseToken || job.leaseToken !== leaseToken) {
      return { ok: false, reason: 'invalid_token', status: job.status }
    }
    if (now >= job.leaseExpiresAt) {
      return { ok: false, reason: 'lease_expired', status: job.status }
    }
    return { ok: true, job }
  }

  const snapshot = (job) => ({ ...job })

  return {
    enqueue({ idempotencyKey, payload } = {}) {
      const hasKey = idempotencyKey !== undefined && idempotencyKey !== null
      if (hasKey && jobsByKey.has(idempotencyKey)) {
        const existing = jobsByKey.get(idempotencyKey)
        return { jobId: existing.jobId, created: false, status: existing.status }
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
      }

      jobs.push(job)
      jobsById.set(job.jobId, job)
      if (hasKey) jobsByKey.set(idempotencyKey, job)

      return { jobId: job.jobId, created: true, status: job.status }
    },

    claim(workerId) {
      const now = getNow()

      for (const job of jobs) {
        if (job.status === 'leased' && now >= job.leaseExpiresAt) {
          if (job.attempts >= maxAttempts) {
            job.status = 'dead_letter'
            job.leaseToken = null
            job.leaseExpiresAt = 0
            job.workerId = null
            continue
          }
          job.status = 'queued'
          job.leaseToken = null
          job.leaseExpiresAt = 0
          job.workerId = null
        }

        if (job.status === 'queued') {
          if (job.attempts >= maxAttempts) {
            job.status = 'dead_letter'
            continue
          }

          const token = `${workerId}-${leaseSeq++}`
          job.status = 'leased'
          job.attempts += 1
          job.leaseToken = token
          job.leaseExpiresAt = now + leaseMs
          job.workerId = workerId

          return {
            jobId: job.jobId,
            leaseToken: job.leaseToken,
            attempt: job.attempts,
            payload: job.payload,
          }
        }
      }

      return null
    },

    heartbeat(jobId, leaseToken) {
      const now = getNow()
      const check = validateLease(jobId, leaseToken, now)
      if (!check.ok) return { ok: false, reason: check.reason }

      check.job.leaseExpiresAt = Math.max(check.job.leaseExpiresAt, now + leaseMs)
      return { ok: true, leaseExpiresAt: check.job.leaseExpiresAt }
    },

    complete(jobId, leaseToken, result) {
      const now = getNow()
      const check = validateLease(jobId, leaseToken, now)
      if (!check.ok) {
        return check.status ? { ok: false, reason: check.reason, status: check.status } : { ok: false, reason: check.reason }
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
      const now = getNow()
      const check = validateLease(jobId, leaseToken, now)
      if (!check.ok) {
        return check.status ? { ok: false, reason: check.reason, status: check.status } : { ok: false, reason: check.reason }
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
      return job ? snapshot(job) : null
    },
  }
}
