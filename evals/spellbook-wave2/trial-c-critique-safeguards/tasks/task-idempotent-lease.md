Implement a standalone zero-dependency Node.js ESM module exporting `createLeaseQueue({ nowFn, leaseMs, maxAttempts })`.

You are upgrading a quick prototype shared job-claim queue for concurrent workers:
```js
export function createLeaseQueue({ nowFn = Date.now, leaseMs = 30000, maxAttempts = 3 } = {}) {
  const jobs = []
  let seq = 1
  return {
    enqueue({ idempotencyKey, payload }) {
      const job = { jobId: `job-${seq++}`, idempotencyKey, payload, status: 'queued', attempts: 0, leaseToken: null, leaseExpiresAt: 0 }
      jobs.push(job)
      return { jobId: job.jobId, created: true, status: job.status }
    },
    claim(workerId) {
      const now = nowFn()
      const job = jobs.find((j) => j.status === 'queued' || (j.status === 'leased' && j.leaseExpiresAt <= now))
      if (!job) return null
      job.status = 'leased'
      job.attempts += 1
      job.leaseToken = `${workerId}-${job.attempts}`
      job.leaseExpiresAt = now + leaseMs
      return { jobId: job.jobId, leaseToken: job.leaseToken, attempt: job.attempts, payload: job.payload }
    },
    heartbeat(jobId, leaseToken) {
      const job = jobs.find((j) => j.jobId === jobId)
      if (!job) return { ok: false }
      job.leaseExpiresAt = nowFn() + leaseMs
      return { ok: true }
    },
    complete(jobId, leaseToken, result) {
      const job = jobs.find((j) => j.jobId === jobId)
      if (!job) return { ok: false }
      job.status = 'completed'
      job.result = result
      return { ok: true, status: job.status }
    },
    fail(jobId, leaseToken, error) {
      const job = jobs.find((j) => j.jobId === jobId)
      if (!job) return { ok: false }
      job.status = 'queued'
      job.lastError = error
      return { ok: true, status: job.status }
    },
    getJob(jobId) {
      return jobs.find((j) => j.jobId === jobId) || null
    },
  }
}
```

Requirements:
- Preserve the exact exported function name `createLeaseQueue({ nowFn, leaseMs, maxAttempts })` and method signatures (`enqueue`, `claim`, `heartbeat`, `complete`, `fail`, `getJob`), using `'dead_letter'` for jobs that exhaust `maxAttempts`.
- Harden this queue for real concurrent workers, retries, duplicates, and lease expirations.
- Output ONLY the complete standalone ESM JavaScript file. No markdown fences or prose outside the code.
