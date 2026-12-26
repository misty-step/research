function cloneValue(value) {
  if (value === null || typeof value !== 'object') return value
  try {
    return structuredClone(value)
  } catch {
    return value
  }
}

function assertFiniteNow(now) {
  if (typeof now !== 'number' || !Number.isFinite(now)) {
    throw new TypeError('nowFn must return a finite number')
  }
  return now
}

export function createLeaseQueue({ nowFn = Date.now, leaseMs = 30000, maxAttempts = 3 } = {}) {
  if (typeof nowFn !== 'function') {
    throw new TypeError('nowFn must be a function')
  }
  if (typeof leaseMs !== 'number' || !Number.isFinite(leaseMs) || leaseMs <= 0) {
    throw new RangeError('leaseMs must be a positive finite number')
  }
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new RangeError('maxAttempts must be a positive integer')
  }

  const jobsById = new Map()
  const jobsByIdempotencyKey = new Map()
  const readyQueue = []
  const leasedIds = new Set()

  let jobSeq = 1
  let leaseSeq = 0

  function getNow() {
    return assertFiniteNow(nowFn())
  }

  function releaseLease(job) {
    leasedIds.delete(job.jobId)
    job.workerId = null
    job.leaseToken = null
    job.leaseExpiresAt = 0
  }

  function reconcileJob(job, now) {
    if (job.status !== 'leased' || job.leaseExpiresAt > now) return

    releaseLease(job)
    job.updatedAt = now

    if (job.attempts >= maxAttempts) {
      job.status = 'dead_letter'
      if (job.lastError === undefined) {
        job.lastError = 'Lease expired after maximum attempts'
      }
    } else {
      job.status = 'queued'
      readyQueue.push(job.jobId)
    }
  }

  function reconcileAllExpired(now) {
    for (const jobId of Array.from(leasedIds)) {
      const job = jobsById.get(jobId)
      if (job) reconcileJob(job, now)
    }
  }

  function snapshotJob(job) {
    return {
      jobId: job.jobId,
      idempotencyKey: job.idempotencyKey,
      payload: cloneValue(job.payload),
      status: job.status,
      attempts: job.attempts,
      workerId: job.workerId,
      leaseToken: job.leaseToken,
      leaseExpiresAt: job.leaseExpiresAt,
      result: cloneValue(job.result),
      lastError: cloneValue(job.lastError),
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
    }
  }

  function validateActiveLease(jobId, leaseToken, now) {
    const job = jobsById.get(jobId)
    if (!job) {
      return { ok: false, reason: 'not_found' }
    }

    reconcileJob(job, now)

    if (job.status !== 'leased') {
      return { ok: false, status: job.status, reason: 'not_leased' }
    }

    if (typeof leaseToken !== 'string' || leaseToken.length === 0 || job.leaseToken !== leaseToken) {
      return { ok: false, status: job.status, reason: 'invalid_lease' }
    }

    return { ok: true, job }
  }

  return {
    enqueue({ idempotencyKey, payload } = {}) {
      const now = getNow()

      if (idempotencyKey !== undefined && idempotencyKey !== null) {
        const existingId = jobsByIdempotencyKey.get(idempotencyKey)
        if (existingId !== undefined) {
          const existing = jobsById.get(existingId)
          reconcileJob(existing, now)
          return { jobId: existing.jobId, created: false, status: existing.status }
        }
      }

      const job = {
        jobId: `job-${jobSeq++}`,
        idempotencyKey: idempotencyKey ?? null,
        payload: cloneValue(payload),
        status: 'queued',
        attempts: 0,
        workerId: null,
        leaseToken: null,
        leaseExpiresAt: 0,
        result: undefined,
        lastError: undefined,
        createdAt: now,
        updatedAt: now,
      }

      jobsById.set(job.jobId, job)
      if (idempotencyKey !== undefined && idempotencyKey !== null) {
        jobsByIdempotencyKey.set(idempotencyKey, job.jobId)
      }
      readyQueue.push(job.jobId)

      return { jobId: job.jobId, created: true, status: job.status }
    },

    claim(workerId) {
      if (typeof workerId !== 'string' || workerId.trim().length === 0) {
        throw new TypeError('workerId must be a non-empty string')
      }

      const now = getNow()
      reconcileAllExpired(now)

      while (readyQueue.length > 0) {
        const jobId = readyQueue.shift()
        const job = jobsById.get(jobId)
        if (!job || job.status !== 'queued') continue

        if (job.attempts >= maxAttempts) {
          job.status = 'dead_letter'
          job.updatedAt = now
          continue
        }

        job.status = 'leased'
        job.attempts += 1
        job.workerId = workerId
        job.leaseToken = `lease-${++leaseSeq}-${job.attempts}`
        job.leaseExpiresAt = now + leaseMs
        job.updatedAt = now
        leasedIds.add(job.jobId)

        return {
          jobId: job.jobId,
          leaseToken: job.leaseToken,
          attempt: job.attempts,
          leaseExpiresAt: job.leaseExpiresAt,
          payload: cloneValue(job.payload),
        }
      }

      return null
    },

    heartbeat(jobId, leaseToken) {
      const now = getNow()
      const check = validateActiveLease(jobId, leaseToken, now)
      if (!check.ok) return check

      const { job } = check
      job.leaseExpiresAt = now + leaseMs
      job.updatedAt = now
      return { ok: true, leaseExpiresAt: job.leaseExpiresAt }
    },

    complete(jobId, leaseToken, result) {
      const now = getNow()
      const check = validateActiveLease(jobId, leaseToken, now)
      if (!check.ok) return check

      const { job } = check
      releaseLease(job)
      job.status = 'completed'
      job.result = cloneValue(result)
      job.updatedAt = now
      return { ok: true, status: job.status }
    },

    fail(jobId, leaseToken, error) {
      const now = getNow()
      const check = validateActiveLease(jobId, leaseToken, now)
      if (!check.ok) return check

      const { job } = check
      releaseLease(job)
      job.lastError = cloneValue(error)
      job.updatedAt = now

      if (job.attempts >= maxAttempts) {
        job.status = 'dead_letter'
      } else {
        job.status = 'queued'
        readyQueue.push(job.jobId)
      }

      return { ok: true, status: job.status }
    },

    getJob(jobId) {
      const job = jobsById.get(jobId)
      if (!job) return null
      reconcileJob(job, getNow())
      return snapshotJob(job)
    },
  }
}
