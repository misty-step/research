# RFC: Make settlement a lease on a user journey

**Decision:** Delete the operation that declares a release live. Deployers can install bytes. Only a read of current production evidence can yield `LIVE` or `SETTLED`.

**Diagnosis:** We gave the result of an *attempt* authority over the truth of a *promise*. A successful edge upload, a passing fallback test and a completed release job can all be true while “Kaylee works beside you” is false. The same mistake in reverse turns yesterday's failed attempt into today's alert. More checks on the attempt preserve the defect.

The unit of release is **one user-visible promise, its audience and the complete set of participants needed to keep it**. Promises that must switch together form a group. A **scope** is that group in one environment for one audience. Its verdict requires every promise. A pilot cannot turn the whole product green.

## 1. Put the promise before the build

An approved, versioned **Intent** names:

- The ordinary user, production entry point, supported surfaces, devices, regions and account tiers. Expand these into a finite set of required cases.
- For each case: starting state, user action, observable outcome, **required path** through real dependencies, disallowed substitutes and deadline. Include Design/Brand Kit references, accessibility, layout and performance bounds where they define success.
- The target roster, safe disabled behavior, freshness, soak and rollback policy. Existing promises on the affected route carry forward, even for an infrastructure-only cutover.

`Offer` pins the approved Intent and source revision. An empty case set, unbound dependency or unsupported observation blocks admission. The product owner approves cases and pins the independent harness version. A build cannot edit its own exam, regenerate its visual baseline or shrink the audience. A narrower promise requires new approval and narrower public wording.

Once all builds and signatures exist, seal one **manifest**. It contains the version vector: exact artifact and configuration digests and compatible data versions for each participant. The release key is `R = digest(Intent, source, manifest)`. No floating “latest,” no missing targets, no substitution after sealing.

### First contract: Overmind / Kaylee

    Promise   Kaylee can respond in the item I am looking at.
    Cases     Stream and Stage, on entry and after changing items,
              for each client in the approved production cohort.
    Path      public UI -> Overmind edge -> authenticated listener on
              Persephone -> real Kaylee turn -> same item's visible reply
    Requires  UI + Go server + host CLI + systemd listener + compatible config
    Excludes  local echo, canned answer, offline fallback, prior conversation

Proposed test: in an ordinary production account, put a fresh random word in a disposable item. Open it through the real UI. Require a visible, enabled Kaylee control. Ask for the word **without putting it in the question**. See the right reply beside that item within 20 seconds. Switch to an item with a different word and repeat. Run on both surfaces. Join each rendered reply to the matching listener completion, not just a connection.

“Offline is explained gracefully” is a **different promise**. Its success cannot supply a missing listener completion. Do not say “everything you open” unless every supported opening path is covered.

## 2. Three deep Go modules

```text
 Approved Intent + source                 Stream / Stage / CLI / Needs you
           | Offer                                      ^ Read
           v                                            |
       +---------------------- Release ----------------------+
       | desired offer | selected vector | evidence | clock  |
       +-----------------------------------------------------+
            | Ensure    ^ inventory     | Observe    ^ receipts
            v           |               v            |
           Fleet -------+              Witness ------+
            |                             |
            | prepare                     | normal user action
            v                             v
       versioned slots <-- stable gate <-- public URL / installed app
            |               reads selection
            +-- edge, host, clients --> real gateways
```

```go
// Public. No SetStatus, MarkVerified or force-green flag.
type Release interface {
    Offer(context.Context, ApprovedIntent, SourceRef) (OfferID, error)
    Read(context.Context, Scope) (View, error)
}

// Private. Neither returns a verdict. A nil error proves nothing.
type Fleet interface {
    Ensure(context.Context, Assignment) (Inventory, error)
}
type Witness interface {
    Observe(context.Context, Challenge) ([]Receipt, error)
}

type Challenge struct {
    Scope            Scope
    Revision         Revision
    Epoch, Serial    uint64
    Lane             Lane    // candidate or ordinary public selection
    Case             CaseID  // includes the audience slice
    Nonce            [32]byte
    Issued, Deadline time.Time
}
type Receipt struct {
    Challenge Digest     // binds every field above
    Issuer    Principal
    Runtime   InstanceID
    Fact      Fact       // e.g. Rendered, Forwarded, Completed; never Pass
    Signature []byte
}
```

`View` separates **desired**, **actually serving**, **proven until**, **missing or contradicted facts**, and **next action**, with evidence links. Only Release can change production selection. Clients render its scoped verdict or no claim. Permanent release notes link to the current view; they cannot freeze a live badge in prose. Emergency authority can stop or revert, never waive proof.

### Fleet makes the installed system match the manifest

`Ensure` compares the **whole assignment** with measured inventory and repairs only the difference. Build in clean Boat workers; dispatch native builds and signing to capable hosts. A missing Mac signer is a named blocker before sealing. Then prepare the sealed vector. Key retries by offer, target and operation. Fence superseded assignments at the target. Restart from observation, not the last shell command.

- **Cloudflare:** stage immutable server and UI slots behind a stable entry point. Bind asset URLs to content. Measure the selected worker and bytes actually loaded, not just the provider's deploy response.
- **Persephone:** install the pinned CLI and listener into a version directory. Start a revision-specific systemd unit. A small supervisor independent of Kaylee reports the running executable digest, CLI actually resolved by the unit, configuration, boot/instance identity and authenticated listener session on a short lease. Exercise the connection from the matching edge slot. An old JS CLI or an empty socket cannot satisfy the assignment.
- **Native:** publish immutable artifacts through the intended distribution channels. Require installation, restart and running-build observations on each named device. A GitHub asset is not an installed binary. A missing device is pending, not skipped.
- **External services:** bind the production account and operation, not a vendor's internals. Where required, witness the actual Stripe or OpenRouter effect with bounded, reversible test data. If unsafe to observe, block the claim.

**Atomicity is at use, not at installation.** There is no atomic file copy across an edge, a Linux machine and an offline phone. Prepare slots with the new capability dark. One conditional write selects the entire vector for a scope and advances a monotonically increasing epoch. The stable gate reads that selection, not an eventually updated flag per host. It binds each operation to `(scope, R, epoch, session)`. Each controlled hop rejects the wrong slot. Reject stale epochs at write commit or drain those operations before switching. Reconnect old streams. A new edge cannot silently use an old daemon.

Keep the prior compatible vector warm. Old clients must negotiate the selected feature or stay explicitly disabled. If a participant cannot honor the fence, first ship a compatible bridge or quiesce the feature. Require backward-compatible data changes through the rollback window. No safe isolation or return path, no cutover. Partial installation is normal; partial activation is not a valid selection.

### Witness measures the journey independently

Release issues a single-use challenge. A fresh Boat runner with a separately controlled harness, or a required physical device, drives the production UI. It has no deploy authority. The harness is not code supplied by the candidate. No intercepted responses, injected state, privileged success route or direct API substitution for a user action.

For Kaylee, join the following facts on the same challenge, item and turn. Use the normal request trace to correlate them; do not send a “test mode” flag to the product.

```text
browser   public origin, loaded asset digests, visible control, action
gate      selected revision/epoch, actual edge slot, turn -> listener session
host      enrolled Persephone identity, running instance, session, turn, result digest
browser   visible reply in that item, matching result, expected word, elapsed time
```

The gate, host supervisor and observer sign only their own facts. Release checks the enrolled issuer for each fact, challenge binding, order, freshness and the pinned case predicate. Production is established by the actual route and identities, not an `env=prod` field. Preview keys are ineligible. A candidate-lane receipt cannot attest public routing. Neither a screenshot alone nor a product-supplied `ok:true` can replace a required hop. Retain redacted traces and captures by digest; discard test data.

A user failure or breached performance bound tied to the current selection counts against its contract. Unattributed Sentry or PostHog signals request a fresh observation, not an automatic verdict. Silence is never proof. Require a real user or reviewed live capture where success depends on human judgment.

### Release decides what may serve and what may be claimed

Keep desired and serving separate. Offering B while A serves neither transfers A's proof nor stops monitoring A. One Go reducer, `step(record, event, now) → record + work`, decides what happens next. Commit against the expected record version, offer and serving epoch. Recheck evidence at commit. A late Boat job cannot switch traffic back.

| Step | Authority and consequence |
|---|---|
| Prepare → `DEPLOYED` | All assigned slots match and are ready. No user claim. Missing participants leave the candidate pending. |
| Exercise candidate | Route only an isolated production cohort through the prepared vector. Run every required case against real dependencies. Failure holds the old selection. |
| Cut over → `PROVING` | On fresh candidate proof, select the vector for the declared audience under a short, nonrenewable bootstrap deadline. **Traffic can reach it; it is not yet proven.** |
| Prove → `LIVE` | Issue new challenges **after** the switch, through normal public routing without a selection override. Require the predicate below. |
| Soak → `SETTLED` | After uninterrupted proof for the required interval, the selection leaves probation and becomes eligible for future rollback. Keep measuring. |

For a selection `K = (scope, R, epoch)`, evaluated at authority time `t`:

```text
LIVE(K,t) := the gate currently admits K on the public route
          AND every required target has a fresh matching runtime measurement
          AND every required case has a fresh, complete public proof for K
              issued after activation and bound to those runtime identities
          AND no unresolved contradictory evidence for K

SETTLED(K,t) := LIVE(K,u) for every u in [t - dwell, t]
             AND required complete rounds and user/vital bounds met in that window
```

Proof starts at acceptance and expires at the **earliest** applicable deadline, measured from issuance. Never backdate a late receipt. A changed instance invalidates its proofs; a gap resets the dwell. Readers expire their display locally and return unknown if validity cannot be established. Completion of a past soak is history, not a green bit.

- **Contradiction or drift:** revoke on observation. Before cutover, block. After cutover, automatically reselect the previous compatible, still-ready vector under a **new epoch** and reprove it. Otherwise switch the capability off. Hold the failed offer; no automatic flip back.
- **No answer:** retry within the evidence window. During probation only complete public proof can replace the bootstrap deadline or extend exposure. On expiry the gate itself disables the capability, even if the coordinator died. After probation, observer loss revokes the claim and freezes promotion, not an otherwise working product. A missing runtime binding always blocks the affected operation.
- **Ordering:** one outstanding serial per selection, case and lane. Consume once. Expired, replayed or superseded results are history, not votes. A new success cannot erase a recorded hard failure in the same epoch.

Proposed Kaylee policy: 2-minute bootstrap, public rounds every minute, proofs valid for at most 2 minutes, 10-minute uninterrupted soak. A break between observations can go undetected until the next observation or expiry.

**Why the gate holds:** only `Read` can return a live verdict. Its predicate requires both an independent rendered result and the path-specific facts. Fleet cannot sign those facts; Witness cannot select a route; Release cannot substitute missing receipts. The guarantee assumes trusted observers and covers the declared cases. It cannot catch an omitted requirement or certify every unsampled user.

## 3. Other failures become data, not new services

| Incident | Required production observation or construction |
|---|---|
| Wave-1 Blind Arena | A real browser loads the canonical URL, executes the bundle, renders the arena and clicks through to the expected next state without a fatal script error. HTTP 200 proves none of these. |
| Proviso | Define a finite paid cap as free plus a nonnegative increment. Check public terms and require both free and paid accounts to process 300 pages; a 250-page paid cap fails. In a broker's mobile viewport the upload control must be visible and hit-testable **before scrolling**; complete an upload. |
| Scry | After routing changes, load the canonical domain in fresh and returning sessions. Match the rendered hero, layout and CTA against the independently approved Brand Kit reference. Check both asset identity and appearance. |
| Cantrip | Verify signed artifacts as required by macOS, Linux and iOS. Follow GitHub Releases and the applicable device channels through installation, relaunch and a core interaction on Serenity, Mirrodin and iPhone. A stale Mirrodin keeps the group unproven. Disable incompatible functionality; do not pretend to remotely undo an installed binary. |

**“Needs you” is a query, not a queue of failures.** Project one row per current scope, obligation and blocking cause from the desired and still-serving selections. Show owner, observed versus required fact, next action and evidence. Retry transient work with bounded backoff. Surface actionable permanent blocks, exhausted retries and urgent exposure, not every attempt. Resolution or supersession removes the row. Preserve attempts only for diagnosis.

**Footprint:** one headless Go codebase. Keep the gate, `Read` and one strongly consistent record per scope at the edge, outside the candidate. A dead Persephone cannot keep its own status green. Keep an append-only evidence log with capture references. Run one reconciliation loop on Persephone, separate from Kaylee, awakened by changes and deadlines. Separate build, activation and witness credentials. No per-feature scheduler, workflow DSL or second alert state machine.

**Automation:** Reconciliation requests missing observations → Simulacra exercise journeys → PM synthesis reads gaps and real outcomes → a reviewed Intent changes the next promise. No automation may weaken the current oracle to pass a release. A new feature adds cases; a new platform adds an adapter. Neither adds a release pipeline.

## 4. Migration: make Kaylee the first falsifiable cut

1. **Withdraw the unsupported v3.41.0 claim.** Mark Kaylee unproven, not the entire edge down. Pin the two-surface contract and roster. Preserve the offline fallback as a separate test. Run the live journey against the existing route; capture the missing hop rather than guessing from deployment logs.
2. **Replace the writer first.** Implement `Offer`, `Read` and the proof predicate for one Go contract: Kaylee. Do not start with a general specification language. Wire the status, release announcer and Needs you to that view. Remove their old green paths. Feed a passing preview, a fallback reply and a Stream-only success: all must leave the promise unproven.
3. **Own the boundary.** Put the stable gate in front of Overmind with Kaylee off as the initial rollback target. Restrict activation rights to Release. Bootstrap the supervisor once without relying on Kaylee. Enroll the supervisor and witness separately. Prepare the versioned edge, UI, CLI and systemd listener together. Try the old CLI, then a missing listener. Both must block cutover.
4. **Rehearse the failure.** Use a limited production pilot as its own scope. Pass candidate checks, switch and obtain public proof. Stop only its listener. Verify revocation, fencing and return to off. Replay a stale success; it must not resurrect green. In a separate run, pause only the pilot’s reconciliation during probation and verify expiry without a watchdog.
5. **Earn the claim.** Restore the listener, select a fresh epoch, repeat both real journeys after public cutover and observe the soak. Broaden only by repeating proof for the broader scope. Publish the scoped verdict and evidence, not the deploy log.
6. **Expand by deletion.** Move Arena and Scry onto the browser observer, Proviso onto the same observer with tier and viewport cases, then Cantrip onto native adapters. For each cut, remove direct promotion credentials, legacy verdict writers, retry scripts and alert producers. Until migrated, report artifact status only.

**Acceptance test for the architecture:** disconnect Persephone. Let every build, upload, preview and fallback test succeed. There must be no sequence of those successes that can produce or renew `Kaylee.LIVE`.
