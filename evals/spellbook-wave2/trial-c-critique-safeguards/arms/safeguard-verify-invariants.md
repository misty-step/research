## Rare-but-Critical Safeguard (`verify` · State-Machine Invariants & Concurrency Edge Cases)
Fail any state transition where a stale worker, duplicate delivery, clock skew, or repeated terminal action can corrupt state:
- Enforce monotonic lease fencing tokens: reject `heartbeat`, `complete`, or `fail` calls carrying an expired or superseded `leaseToken`.
- Enforce idempotent enqueue by `idempotencyKey` without duplicating active/completed jobs.
- Bound retry loops via `maxAttempts` into an explicit `'dead_letter'` state and forbid mutating terminal (`completed` / `dead_letter`) jobs.
