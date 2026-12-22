# RFC: LIVE Is Derived, Never Written

## 1. Diagnosis

**`LIVE` is a value the producer can write.**

Whoever did the work also declares the outcome, using whatever proxy is at hand: a deploy exit code, `HTTP 200`, a unit test, a mocked preview. Nothing ties the sentence ("Kaylee works beside everything you open") to the artifacts on every host, or to an observation a user could make.

| Failure | What was checked | What was claimed |
|---|---|---|
| Overmind v3.41.0 | edge deploy, mocked presence, offline fallback | host daemon answers users |
| Blind Arena | `200` | page runs |
| Proviso | code matches tests | paid beats free; upload is usable on a phone |
| Scry | cutover completed | current page is served |
| Cantrip / Mirrodin | build pipeline ran (or stalled) | devices run the new binary |
| `Needs you` | events that happened | things that are wrong now |

Better checks do not fix this while a second path to `LIVE` exists. **Remove the setter.**

## 2. Design

One invariant:

> A claim is `LIVE` only while a fresh journey, run through the public origin, passes and carries signed stamps from every required component at the digest in the current release.

```
 builder Boats ── propose(manifest, artifacts) ──▶ spine  (Go, one binary, SQLite)
 (no prod credentials)                             Release · Converge · Ledger
                                                   sole holder of deploy credentials
                          Install/Start │        Door (CAS) │        │ run journeys
                                        ▼                   ▼        ▼
   Persephone: kaylee@41, kaylee@42   ┌── router + door ─────┐   Witness
   Mac / iPhone: app 41, app 42       │  slot blue   = 41    │   (fresh Boat or
            ▲                         │  slot green  = 42    │    real device)
            │ pull work tagged gen    │  store (durable)     │       │
            └─────────────────────────┴──────────────────────┘◀──────┘
                                        reply carries stamps ──▶ Proof ──▶ State
```

Builders see two verbs: `spine propose` and `spine status`. Everything below is hidden behind them.

### Module 1: Release (the unit of truth)

```go
type Gen uint64

type Manifest struct {
    Base       Gen                  // generation this was built on
    Components map[string]Artifact  // name -> {host kind, content digest}
    Claims     []Claim              // inherited standing claims + new ones
}

type Claim struct {
    ID       string
    Says     string        // the only sentence anyone may publish
    Requires []string      // components whose stamps the proof must carry
    Journey  []Step        // data, not code: no eval, no mock, no target URL
    TTL      time.Duration // how long one proof stays true
}

func Seal(m Manifest) (Gen, error)
```

`Seal` rejects: a missing artifact, a required component not in the manifest, a `Base` that is not current, a standing claim dropped or weakened without the owner's approval.

Errors this removes: partial releases, stale branches overwriting newer work, and quietly losing yesterday's guarantees.

`Says` is what release notes render. "Beside everything you open" must expand into one claim per listed surface, or it cannot be said.

### Module 2: Converge (many hosts, one cutover)

```go
type Host interface {
    Install(ctx context.Context, g Gen, a Artifact) error // beside incumbent; serves nothing
    Start(ctx context.Context, g Gen) error               // serves only work tagged g
    Running(ctx context.Context) (map[Gen]Digest, error)  // observed, never recorded
    Retire(ctx context.Context, g Gen) error
}

type Door interface {
    Open(ctx context.Context, from, to Gen) error // compare-and-swap; cutover AND rollback
}
```

Two hosts cannot be swapped atomically. So do not swap them. **Run N-1 and N side by side everywhere, and switch which one users reach with one write.**

- The router tags every request and queued job with a generation. `kaylee@42` consumes only generation 42. The request pins the whole path, so a user gets all of 41 or all of 42.
- The door is one row in one Durable Object. Rollback is the same write reversed.
- Persephone and Macs **pull** desired state. Nothing is pushed by a sandbox. A host that did not converge shows up in `Running`, and the door stays shut.
- Cloudflare uses two fixed slots (separate Worker scripts) in front of a shared store. Deploy to the idle slot with plain `wrangler deploy`.
- Candidate slots and daemons act only on work tagged with their generation: no cron or queue side effects before the door opens.
- Durable schema changes are additive until N-1 is retired. `Seal` enforces this.

**Why not Cloudflare gradual deployments?** A [version override](https://developers.cloudflare.com/workers/versions-and-deployments/version-overrides/) can be ignored and still return success. [Durable Objects are assigned versions by percentage](https://developers.cloudflare.com/workers/versions-and-deployments/gradual-deployments/with-durable-objects/), so I infer a 0% candidate's object code is never exercised (the docs do not say). [Container images roll out separately from the Worker](https://developers.cloudflare.com/containers/configuration/rollouts/). Owning the door avoids all three. The price is a router hop, a door read, and two slots to keep.

### Module 3: Witness (reality, structurally)

```go
type Witness interface {
    Prove(ctx context.Context, t Target, c Claim) Proof // Target chosen by spine, not the claim
}

type Stamp struct {
    Component string
    Digest    Digest
    MAC       []byte // host key over (nonce, gen, component, digest)
}

type Proof struct {
    Gen      Gen
    Claim    string
    Nonce    string
    Via      Route   // Candidate | Public
    Verdict  Verdict // Pass | Fail | CouldNotRun
    Stamps   []Stamp
    Evidence Digest  // screenshot, DOM, network trace
    At       time.Time
}
```

Four rules live inside the module, so no claim author can forget or opt out of them:

1. **Stamps or nothing.** Each component appends its stamp to the request envelope. Sandboxes and previews hold no host keys, so a mock cannot produce a proof. A fallback that never reaches Persephone carries no Persephone stamp.
2. **Red before green.** The journey must fail while a required component is withheld, then pass once it is started. With several, withhold each in turn. `Verdict` judges the journey alone (stamps are checked separately), so this tests the assertions themselves. **A journey that passes with Kaylee stopped is rejected as evidence.**
3. **Behave like a person.** `Tap` works only on what is visible in the viewport. `Scroll` draws from a budget. Phone claims run at phone size. An upload 11,300px down fails.
4. **Universal laws.** An uncaught exception, console error, failed first-party request or blank render fails any web journey. Blind Arena dies here.

Challenges derive from the nonce and do not appear verbatim in the input, so an echo cannot pass.

`CouldNotRun` (gateway outage, sleeping laptop) is never a pass. Retries stay inside `Prove`.

### Module 4: Ledger (status is a function)

```go
type Ledger interface {
    Append(Proof) error
    State(claimID string) State // there is no SetState
}

func state(c Claim, door Gen, m Manifest, log []Proof, now time.Time) State {
    p, ok := latestConclusive(log, c.ID, door, Public) // ignores CouldNotRun
    switch {
    case !ok:
        return Unproven
    case p.Verdict == Fail:
        return Broken
    case !stamped(p, c.Requires, m): // MAC valid, digest matches manifest
        return Unproven
    case now.Sub(p.At) > c.TTL:
        return Stale
    }
    return Live
}
```

- **One loop renews every claim** with the same journey that gated it. Verification and monitoring are one mechanism, with no per-feature watchdogs.
- **`Needs you` is a query**, not an inbox: one row per claim in the current generation that needs a human. Superseded failures cannot appear. Rejected candidates go back to the builder, not the owner.
- **Fails closed.** The edge holds the last status snapshot with its expiry. If spine or Persephone dies, the read path shows `UNKNOWN` and "spine silent". Nothing stays green by default.
- **Telemetry may refute, never prove.** Sentry and PostHog can revoke `SETTLED`. Silence from users proves nothing.

## 3. Release lifecycle

```
SEALED → INSTALLED → RED ✓ → GREEN ✓ → door CAS → PUBLIC ✓ = LIVE → soak → SETTLED → retire N-1
              └──── any failure: REJECTED ────┘          └─ failure: door back, ROLLED_BACK
                    (users never saw it)
```

- `INSTALLED` is what "deployed" means today. It is not a user-facing state.
- The second proof goes through the public origin with no generation override. It catches a failed flip and stale caches.
- A claim with no host component takes its red run against an empty slot.
- After a public failure: if N-1 passes the same journey, or the claim is new in N, roll back. If N-1 fails too, the cause is environmental: hold and raise one item. N-1 stays running until `SETTLED`.
- One candidate at a time. The next cannot take the slot until this one settles or dies.

## 4. The incidents, replayed

| Failure | Now |
|---|---|
| Kaylee offline | `kaylee@N` never starts: no stamp, door shut |
| Black page | universal law fails the candidate |
| Proviso cap | `type Tier struct{ ExtraPages uint }`: paid = free + extra, so inversion cannot be expressed |
| Proviso upload | viewport and scroll budget |
| Scry hero | inherited surface claim; `Base` check |
| Cantrip signing / stale Mirrodin | Mac `Install` refuses artifacts that fail signature and notarization checks; claim stays `Unproven` until the device stamps the new digest |
| `Needs you` noise | projection of current state |

**Clients.** Updaters follow the door. A candidate is proven on a real device first; for iPhone a person may drive the journey, but the app still supplies the stamps. Ship server and client as separate releases (server first, compatible with the old app) so a sleeping laptop never blocks a server fix.

## 5. What stays small

- One Go binary (`spine agent | witness | serve`), SQLite, systemd units `kaylee@.service`, a small router Worker.
- No Kubernetes, Terraform, message broker, workflow engine or second dashboard.
- Primitives map directly: **Intent** = claims. **Reconciliation** = Converge. **Simulacra** = Witness. **Evidence** = proofs plus telemetry. **PM Synthesis** proposes claims and cannot set status. Overmind is a client that renders `State`.

## 6. Migration: Kaylee Stream & Stage first

Each cut has an exit test and something to delete. Until cut 4, the gate is advisory and a "generation" is just the set of digests the hosts report.

| # | Cut | Exit test | Delete |
|---|---|---|---|
| 0 | Every `LIVE`/`SETTLED` label defaults to `UNPROVEN`; retract v3.41.0's claim | no code path or agent writes status | manual status writes |
| 1 | `stamp` package in Overmind server; Go listener daemon on Persephone as `kaylee@gen`, reporting its digest | a browser message gets a reply carrying both stamps | old JS CLI |
| 2 | Witness with one claim: open Stage, ask Kaylee a nonce-derived question, see the stamped answer | **red** with daemon stopped, **green** with it running | mocked presence test; offline fallback as a passing result |
| 3 | Ledger; Stage presence renders from `State` | stop the daemon: not `Live` within TTL, exactly one `Needs you` row | Kaylee-specific alerts |
| 4 | Router, two slots, door, `propose`. The existing Worker keeps its Durable Objects and becomes the store. **Revoke deploy and release tokens from Boats and agents** | drills with a dead daemon, a JS syntax error and a stale `Base` are all rejected with no user exposure | direct `wrangler deploy` paths |
| 5 | Claims for Arena, Scry, Proviso (additive tiers); then Mac and iPhone hosts | each historical failure, re-injected, is stopped | old verify, retry and alert scripts |

Cut 2 is the proof of the proof: **the first thing the new system must do is call today's production broken.**

## 7. Limits (what "impossible" means)

Impossible: reaching `LIVE` without a passing, stamped, public-path journey. Not impossible:

- **An invariant nobody stated.** Claims need owner review when new or changed, especially if the builder wrote them.
- **A weak journey.** Red-before-green proves dependence on a component, not that the assertion is good enough.
- **Breakage between renewals.** `Live` means "proven within TTL".
- **Hostile code.** Stamps defend against mistakes. A daemon could treat probes specially or misuse its key.
- **Out-of-band deploys** by an account owner. They cannot be blocked here. Stamps stop matching, so status falls from `Live` at the next renewal.
- **Irreversible effects.** Rollback does not unsend mail or uncharge cards, and App Store releases do not roll back. Prove before exposure.
- **Money and third parties.** A Stripe test-mode journey proves test mode only. Claiming real payments needs an owner-approved real charge and refund.
- **The store** has one live copy, so changes to it are not proven before exposure. Keep it dumb and ship its changes alone.
- **The spine and router** are trusted, changed rarely and released by hand. Spine runs on Persephone as its own user, and Kaylee must not be able to read its credentials or gain root.

## Decisions for the owner

1. Accept that Boats and agents lose production credentials (cut 4). Without this, the rest is advice.
2. Accept that one candidate at a time, plus red and green runs, makes releases slower.
3. Set TTLs for LLM-backed claims: each renewal costs a model call.
