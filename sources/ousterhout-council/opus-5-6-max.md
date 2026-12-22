# RFC: SETTLED is observed, never declared

**Proposal.** No script or agent writes SETTLED again. It becomes a read-only database view over what a real browser saw in production. Each release is installed beside the live one on every host, both are tried at the same moment, and visitors move only if the new one does what it claims. If proof does not arrive in time, visitors return to the last settled release without anyone acting.

It takes three Go packages with six entry points, one append-only table, and one small Worker.

I built a miniature and replayed your failures through it. In it, five of the six no longer happen (section 6). The sixth, Cantrip, needs real signing and devices to test. The miniature ran on Cloudflare's runtime locally, with stand-ins for Persephone and Kaylee. Nothing has touched your production.

## 1. The flaw

**Whoever finishes a step gets to write SETTLED.** The step is local: a deploy exited 0, a preview passed, a page returned 200. The word is global: users have it. Nothing records what users were told, which hosts must take part in making it true, or whether anyone has seen it be true. So once the word is written, nothing can contradict it.

In Ousterhout's terms, one decision ("is this true for the user?") has leaked into the deploy scripts, the verifier, the hosts and the alerts. Each holds a piece and no module owns it.

More checks will not fix this. A check that reports to the same writer is one more local step.

## 2. The design

```
 Intent: claims                    Boat builder: every part of a release
 (builders cannot edit)            (holds no deploy keys)
        |                                 |
        |                                 | Propose
        v                                 v
 +------------------------------------------------+        +----------------+
 | settle      Go, on Persephone                  |  read  | Overmind       |
 |   facts     append-only table in D1            |<-------| CLI            |
 |   views     serving, settled, needs_you        |        | "Needs you"    |
 +------------------------------------------------+        +----------------+
        |                                 |
        | Stage, Serve                    | Observe
        v                                 v
 +----------------------------+    +-------------------------------+
 | world                      |    | witness      in its own Boat  |
 |          the door          |<---|   a real browser at the       |
 |         /        \         |    |   public address, trying      |
 |    slot A        slot B    |    |   both slots at once          |
 |    live          candidate |    +-------------------------------+
 |   -----------------------  |
 |   on Cloudflare, on        |
 |   Persephone, on devices   |
 +----------------------------+
```

- **Claim**: one sentence users read, plus the steps a user takes to see that it is true. Claims live in Intent, where builders cannot loosen the claim their own work is judged by.
- **Release**: the exact build of every part, for every host, under one ID. There are no partial releases.
- **Slot**: every host has two. One holds the live release, the other the candidate.
- **Door**: the small Worker that picks a slot for each visitor. It belongs to no release.
- **Receipt**: the hash of the running program, which each host adds to every reply it helped produce.

Your primitives stay as they are. Intent holds the claims, and Evidence is the facts table. Automations close the gap between them: reconciliation reads which claims are planned or broken, simulated users raise doubts, and PM synthesis edits claims. All of them can propose. None can declare.

## 3. The modules

### `world` makes one release real on every host

```go
// Release is everything one version of a product needs, on every host.
type Release struct {
	Product string
	ID      string            // hash of everything below
	Parent  string            // the live release it was built on
	Parts   map[string]string // host -> hash of the exact artifact that runs there
	New     []string          // claims this release makes true for the first time
}

// Stage installs every part of r in each host's idle slot and returns once every
// running process has reported its own hash. Visitors see nothing.
func (w *World) Stage(ctx context.Context, r Release) error

// Serve sends new visits to r until the deadline; after it, the door falls back
// to the last release served without one.
func (w *World) Serve(ctx context.Context, r Release, until time.Time) error
```

It hides Cloudflare's API, systemd, signing, device updates and which slot is idle. Hosts converge like this:

1. **Refuse what cannot work.** Before anything is installed, a release is turned away if a claim needs a host it has no part for, if it includes a host no claim would miss, or if it was not built on top of the live release.
2. **Hosts pull.** Persephone's agent asks the door what each slot should hold, fetches it by hash and starts it. No worker has to remember Persephone or needs access to it.
3. **Believe the running program, not the exit code.** For containers, Cloudflare says deploy success ["means the rollout started, not that every container instance has finished replacing"](https://developers.cloudflare.com/containers/platform-details/rollouts/).
4. **Never mix slots.** Slot B at the edge talks only to slot B on Persephone. A page whose release is gone is told to reload; another release never answers for it.
5. **Switch in one place.** For each new visit, the door reads this view:

```sql
CREATE VIEW serving AS
SELECT product, release, slot, until, max(seq) AS seq
FROM facts WHERE kind = 'serve' AND until > unixepoch() GROUP BY product;
```

Rollback is `until > unixepoch()`. There is no rollback script to fail, and it works when the core is dead. Android phones [update the same way](https://source.android.com/docs/core/ota/ab): install to the idle slot, and fall back if the new one is never marked successful.

No protocol can switch Cloudflare, a Linux box and a phone at the same instant. This gives users the part they would notice: each visit stays on one release, from first page to last reply.

**One binary.** Overmind's server, listener and CLI become one Go binary with three roles, so they cannot disagree on a host.

**Devices.** Serenity and Mirrodin run the same agent with the same two slots. Each device is its own row, so one that is off or behind shows as behind, delays nobody and cannot hide. Apple controls installs on the iPhone, so that app only reports which build it is.

**Why not Cloudflare's gradual deployments?** They cannot stage a stateful Worker whole. [Each Durable Object runs one version at a time](https://developers.cloudflare.com/workers/versions-and-deployments/gradual-deployments/with-durable-objects/), so a candidate at 0% of traffic would be tested against the live release's objects.

*Errors that stop existing:* the forgotten host, the half-deploy nobody noticed, the rollback script that fails, the old checkout that overwrites newer work.

### `witness` uses production the way a stranger would

```go
// Claim is one sentence users read, and the steps that show it is true.
type Claim struct {
	ID    string
	Says  string        // the sentence users read
	At    string        // the product's public address
	Via   []string      // hosts that must take part in the answer
	On    string        // "desktop" or "phone"
	Each  []string      // kinds of thing the steps are repeated for
	Fresh time.Duration // how long one look counts
	Steps []Step        // open, click, type, upload, see
}

// Observe carries out the claim's steps in a real browser at the claim's public
// address. release picks a staged release; "" takes the path every visitor gets.
func Observe(ctx context.Context, c Claim, release string) Sighting
```

It hides browsers, logins, retries, secret words, receipts and pictures. It runs in its own Boat sandbox with a claim and a browser, and no repo or keys. The old verifier was blind to production; this one is blind only to the code.

A mock cannot pass, for three reasons:

- **It cannot be aimed at one.** The address is part of the claim, and `Observe` takes no URL.
- **The right hosts must answer.** Each run plants a new random word. The reply that carries the word must also carry a receipt from every host in `Via`. A fallback skips Persephone, so its reply has no Persephone receipt.
- **A new claim must fail on the live release first.** The same steps run on both slots at the same moment, and the pair decides:

| | Candidate keeps the claim | Candidate does not |
|---|---|---|
| **Live does not** | New claim: proven | Not working yet, or an outside outage. Visitors are unaffected |
| **Live does** | Old claim: still fine. New claim: the steps prove nothing, so refused | Regression, so refused |

A first release is compared with an empty page that returns 200, so a status code never counts as proof.

The steps are only things users do. `see` means painted, uncovered, on screen without scrolling, and within a user's patience. Any uncaught script error fails the look. If the Witness cannot look at all, that is neither a pass nor a failure: nothing ships and nothing is blamed.

`Observe` is a function, not an interface, because an interface is where a mock goes. Its result has private fields, so forging a pass does not compile: `cannot refer to unexported field outcome`.

*Errors that stop existing:* the green preview, the fallback that passes as the feature, the check that could never fail, the 200 over a black page.

### `settle` decides, and is the only module that can

```go
// Propose offers a complete release and reports why it was refused, or nil once it is settled.
func (c *Core) Propose(ctx context.Context, r world.Release) error

// Doubt asks for a fresh look at a claim. Sentry, PostHog, simulated users and
// people may all call it; none of them can set a status with it.
func (c *Core) Doubt(ctx context.Context, product, claim string) error

// Now computes what is true at this moment. No function sets it.
func (c *Core) Now(product string) (t Truth, err error)
```

It hides the ledger, trials, freshness, superseded releases and alert rules. The whole release process is one function:

```go
// try takes one release from staged to settled. Kill it at any line: visitors stay
// on, or return to, the last settled release, and running it again is safe.
func (c *Core) try(ctx context.Context, live, next world.Release, claims []witness.Claim) error {
	if err := c.World.Stage(ctx, next); err != nil {
		return err
	}
	// DEPLOYED: every host runs it, no visitor sees it.
	for _, claim := range claims {
		before, after := both(ctx, claim, live.ID, next.ID)
		if err := judge(claim, live, next, before, after); err != nil {
			return err
		}
	}
	if err := c.World.Serve(ctx, next, time.Now().Add(c.Trial)); err != nil {
		return err
	}
	// LIVE: on trial, on the path every visitor takes.
	for _, claim := range claims {
		if err := c.Look(ctx, claim, next); err != nil {
			return errors.Join(err, c.World.Serve(ctx, live, world.Forever))
		}
	}
	return c.World.Serve(ctx, next, world.Forever) // SETTLED
}
```

SETTLED is defined once, and every client reads that definition:

```sql
CREATE VIEW settled AS
SELECT product, release FROM standing    -- public claims, judged on the release being served
WHERE served_until = 9999999999          -- kept, not on trial
GROUP BY product HAVING min(holds) = 1;  -- every one seen to hold, recently enough
```

Set it by hand and the database answers `cannot modify settled because it is a view`. Only the core holds the database key, so nobody else can add facts either.

- **One loop keeps it current.** The core looks again at whichever claim expires next. If Persephone dies, the looks stop and SETTLED runs out by the clock. This replaces every per-feature monitor.
- **`Needs you` is a view too**: public claims that do not hold and that no newer release is trying to fix. No alert is stored, so none can go stale. Sentry and PostHog can only call `Doubt`, so noise causes a look, not an alert. One timer on the door pushes this list to your phone, because a dead Persephone cannot report itself.
- **Announcements cannot run ahead.** A claim starts as planned. Its sentence goes public only when a release that makes it true settles.

*Errors that stop existing:* the hand-written SETTLED, the stale alert, the announcement ahead of the product, the status that outlives its evidence.

### Size

In the miniature the Worker is 32 lines, the SQL 39 and the Go 547. Production adds adapters for Cloudflare, systemd and devices to `world`, and an endpoint for host agents and the alert timer to the Worker. Past 2,000 lines, I would assume something has leaked. There is no orchestrator, config language, preview verifier or per-feature monitor.

## 4. From DEPLOYED to SETTLED

| State | What is true | Visitors are on | What ends it |
|---|---|---|---|
| **DEPLOYED** | Every host reports the release | The old release | Its claims hold in the idle slot, or its time runs out |
| **LIVE** | It passed in its slot and is on trial in public | The new release | Its claims hold again on the public path, or the trial runs out |
| **SETTLED** | It was kept, and every claim held recently enough | The new release | A look fails, or the last good look gets too old. It drops back to LIVE |

- **Cutover** is `Serve` with a deadline.
- **Promotion** is `Serve` without one.
- **Rollback** is the deadline passing. If the core is alive it does not wait: the first failed look sends visitors back.

A release that breaks after settling is not rolled back, because the cause is usually outside it and the old release would be just as broken. It loses SETTLED and goes on your list.

## 5. First proof: Kaylee in Stream & Stage

The sentence v3.41.0 announced, as a claim:

```
says   Kaylee works beside everything you open.
via    edge, persephone
each   every kind of thing Stage can open
fresh  15 minutes

open   a {each} that says "The code word is {word}"
see    Kaylee
type   Say "heard", then the code word in what I have open.
see    heard {word}
```

The last line can appear only if the open item reached Kaylee on Persephone and her answer came back to the screen. "Everything" is taken literally: the steps repeat for each kind, with a new word each time, so one real answer cannot cover for a faked one. Take the list of kinds from Stage's own code, and a new kind is covered from its first day.

"Overmind still opens your document when Kaylee is away" is a good claim too. It is a different sentence with its own steps, and it can never stand in for this one.

What v3.41.0 would have printed, then what a working release prints (from the miniature, shortened):

```
refused   persephone never reported this release
          visitors stayed on the old build

DEPLOYED  every host reports it; no visitor sees it
compared  live:      a visitor cannot see "Kaylee"
          candidate: steps passed, receipts from edge and persephone
LIVE      on trial
SETTLED
```

I have not read your code, so check two assumptions: that Stage is where you open things and Stream is where Kaylee's words appear, and that one Go binary can serve both hosts. If the first is wrong, only the claim's steps change.

## 6. Your failures, replayed

| Failure | In the miniature |
|---|---|
| Overmind v3.41.0, Persephone untouched | Refused: `persephone never reported this release` |
| Its verifier's check, "works even when Persephone is offline" | Refused: `already passes without this release, so its steps prove nothing` |
| The next trap: a fallback that answers in Kaylee's name | Refused: `the reply did not come from edge and persephone in this release` |
| Arena, status 200 and a black page | Refused: `uncaught error in the page: SyntaxError: Invalid or unexpected token` |
| Proviso, paid cap of 250 pages | Refused: `a visitor cannot see "Checked 301 pages"` |
| Proviso, upload 11,300px down on a phone | Refused: `a visitor cannot see "Upload a contract"` |
| Scry, old hero | Refused: `regression: … holds on the live release and not on this one` |
| False and stale alerts | Two refused releases and a false alarm left `Needs you` empty; a real break appeared on it |
| Cantrip's signing stalls, Mirrodin's old binary | Not replayed |

I also tried to break the release process itself:

- **Core killed while comparing.** Visitors never left the old release. Offered again, the same release settled.
- **Core and new listener killed during a trial.** The door returned visitors on its own when the trial ran out. With the core alive, the first failed look did it sooner.
- **A deploy around the system**, straight to the live slot. The page looked right, but its receipt was unknown, so the next look ended SETTLED.

All 37 checks pass. The miniature leaves out real Cloudflare, Persephone and devices, a real model behind Kaylee, logins, the renewal loop and the alert timer. Its source is in `/tmp/settle-lab/src`; `/tmp/settle-lab/all.sh` reruns it in about a minute and a half.

## 7. Migration

Each step deletes what it replaces, and the next starts only when the last is done.

1. **Make Overmind admit it.** Create the tables and views, record v3.41.0 as the release that announced Kaylee's sentence, give the Witness its own account, and run it against production. Point Overmind at the views and delete the code that writes SETTLED. *Done when* Overmind itself shows the sentence as broken, with a picture.
2. **Make the sentence true.** Build the server, listener and CLI as one Go binary that adds receipts. Run the listener on Persephone under systemd, and delete the JS CLI. Deploy the old way one last time. *Done when* the same claim, unedited, holds in production.
3. **Add the door and the second slots**, at the edge and on Persephone. *Done when* three sabotaged releases fail safely in production: one without Persephone's part, one with a syntax error, and one whose listener and core are killed mid-trial.
4. **Take the keys.** Remove Cloudflare, GitHub publishing and Persephone access from Boat workers. Only the core holds them, under a system user Kaylee cannot read. *Done when* a deploy from a Boat worker is denied. Until this step, the gate can be bypassed.
5. **Move Proviso, then Scry, then Arena.** Proviso goes first because it turned away real customers. Each current site becomes slot A, so its cutover is an ordinary release. Start each with the claims that fit: the main action works on a phone without scrolling, paid does more than free, the first screen matches the approved design. *Done when* each is SETTLED and its old checks and alert scripts are gone.
6. **Move Cantrip and the devices.** A release needs a signed part for every platform, so a signing stall holds the release back instead of splitting it. macOS signing and notarizing can run on Linux with [`rcodesign`](https://gregoryszorc.com/docs/apple-codesign/main/apple_codesign_rcodesign_notarizing.html), which may take the Mac out of that path; iOS still needs one. Mirrodin needs one last manual install to get the agent. *Done when* Serenity and Mirrodin have each updated themselves once.

Starting values, all guesses to tune: a 10-minute trial, 30 minutes for a candidate to prove itself, a 15-minute window for Kaylee, 24 hours for static pages.

## 8. Costs and limits

- **A wrong claim can still be proven.** Proviso's cap is caught only because Intent says paid beats free. This makes sentences honest. Choosing them stays with PM synthesis and you.
- **SETTLED covers what the steps exercise, seen from one place, within the window.** A fault in one region, a location still receiving a deploy, or a break between two looks can get through.
- **A broken claim blocks every release of that product**, urgent ones included. There is no force flag. The way out is to withdraw the claim, and that shows in Intent.
- **Both releases share production data.** A release may add to it; removal waits for the next one. A Durable Object belongs to one Worker, so state both slots need must live in D1, R2 or a Worker outside the slots.
- **Two Kaylees run during a release.** The idle one may answer the Witness but must not start work of her own, so every scheduled job has to check `serving` first.
- **Looking costs money.** A 15-minute window means about 100 looks a day at Kaylee's claim, each asking one question per kind of thing.
- **Native screens are not covered yet.** The Witness drives a browser. Until it can drive Cantrip's apps, they can be LIVE but never SETTLED.
- **The new parts cannot prove themselves.** If the core or an agent fails, nothing ships and SETTLED runs out. If the door fails, the product is down. Keep the door tiny, change it rarely, and change it by hand.

## 9. Decisions for you

1. **Take deploy keys from Boat workers?** I recommend yes. Everything here rests on it: without it, going around the system is detected but not prevented.
2. **Use real purchases, refunded, to prove payment claims?** I recommend yes. Stripe's test mode is another mock.
3. **Who approves claims?** I recommend you alone at first, with PM synthesis drafting them. Whoever controls the claims controls what SETTLED means.
