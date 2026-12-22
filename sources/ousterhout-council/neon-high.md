# RFC: Evidence-Gated Convergence — A First-Principles Release & Reality Architecture

**Status:** Proposed  
**Paradigm:** Clean-Room Ousterhout Systems Architecture (Deep Modules, Errors Defined Out of Existence, Complexity Pulled Downward)  
**Target Stack:** Headless Go Core (~3,000 LOC, single static binary) + Cloudflare Edge + Persephone (Linux/systemd) + Ephemeral Boat Workers + Client Devices (macOS/Linux/iOS)

---

## 1. The Single Deepest Architectural Flaw

### Diagnosis: Imperative Assertion of Split Proxy State

Across all six production failures, the root cause is one structural defect:

> **`SETTLED / LIVE` is currently a mutable status string asserted imperatively by shallow deploy scripts after checking local proxies on a single slice of the topology—rather than an unforgeable state derived exclusively from live, unmocked, generation-bound `Evidence` across every host required by the `Intent`.**

Everything else is a symptom of this single inversion:

| Production Failure (Last 48h) | How the Flaw Manufactured It |
| :--- | :--- |
| **1. Overmind v3.41.0 (`SETTLED LIVE` while Kaylee offline)** | Deploy script pushed CF Worker, never reconciled Persephone, and accepted a mocked preview passing an offline fallback as proof of a live cross-host capability. |
| **2. Blind Arena (`HTTP 200` black page, 1-char JS syntax error)** | Deploy checked transport proxy (`HTTP 200`), not live browser execution (`pageerror == 0`, painted DOM, interactive controls). |
| **3. Proviso (250-page paid < 300-page free; upload at 11,300px mobile)** | Unit tests and desktop previews stood in for live-rendered domain invariants and mobile viewport reachability. |
| **4. Scry (CF cutover shipped old broken hero)** | Edge cutover had no generation-identity assertion (`observed_gen == target_gen`) or live structural anchor verification with automatic rollback. |
| **5. Cantrip (broken builds, Mac signing stalls, Mirrodin 7d stale)** | Multi-OS artifacts had no atomic release completeness gate, and client hosts had no pull-based convergence against a canonical live generation. |
| **6. Overmind `Needs you` (false positives & stale failures)** | Alerting was bolted on as imperative append-only notifications from tactical scripts rather than a live projection of current-generation blockers. |

### What We Reject
We explicitly reject tactical Band-Aids: **no** post-deploy cron sentinels, **no** per-feature watchdogs, **no** mocked-preview green lights, **no** imperative `markLive()` or `emitAlert()` calls from CI/Boat scripts, and **no** Kubernetes/Terraform/Ansible orchestration sprawl.

---

## 2. First-Principles Architecture: One Generation, Three Deep Modules

### Core Axiom
A release is not a script that runs. A release is an **immutable, content-addressed `Generation` (`GenID`)** that binds:
1. **All required artifacts & hosts** (Cloudflare version, Persephone daemon digest, signed client binaries).
2. **All executable user-visible `Claims`** compiled from `Intent` (cross-host liveness, DOM execution, mobile fold geometry, domain monotonicity, visual anchors).

A `Generation` transitions to `SETTLED` **if and only if**:
- Every required host/edge target has converged to `GenID` and signed a `HostAttestation`, **AND**
- Live, unmocked `Evidence` collected against real staged endpoints (`LIVE_STAGED`) proves every `Claim` with `Degraded == false`, **AND**
- After atomic production cutover, live `Evidence` collected against production (`LIVE_PROD`) re-proves every `Claim` with `ObservedGen == GenID` and `Degraded == false`.

If any step fails, cutover blocks or **automatically rolls back** to the last `SETTLED` `GenID`.

### Topology & Data Flow

```text
  [ Intent ]  (Design Kit, UX Flows, Domain Invariants, Target Topology)
       |
       | compile & Propose(Manifest)
       v
+-----------------------------------------------------------------------------+
|  MODULE 1: ledger  (Authoritative Generation State Machine)                 |
|  1 Cloudflare Durable Object (or 1 Go+SQLite endpoint) | HTTPS + Ed25519    |
|  Owns: GenID State Machine, Claim-Evidence Typing, Rollback, NeedsYou View  |
+----+--------------------------+----------------------------+----------------+
     |                          |                            |
     | (pull DesiredGen)        | (pull DesiredGen)          | (VerifyRequest /
     | (push HostAttestation)   | (push HostAttestation)     |  EvidenceBundle)
     v                          v                            v
+-------------------------+ +---------------------------+ +-------------------+
|  MODULE 2: converge     | |  MODULE 2: converge       | | MODULE 3: oracle  |
|  (Host & Client Daemon) | |  (Cloudflare EdgeAdapter) | | (Boat Clean-Room) |
|                         | |                           | |                   |
| - Persephone (systemd)  | | - Uploads Staged Version  | | - Real Chromium   |
|   dual-slot:            | |   (/.well-known/release)  | |   (Desktop+Mobile)|
|   @live + @staged       | | - Atomic Route Flip on    | | - Zero Mocks      |
| - Mirrodin / Serenity   | |   CUTOVER / ROLLBACK      | | - Cross-Host      |
|   atomic binary swap    | |   (<1s pointer switch)    | |   Witness Probes  |
+------------+------------+ +-------------+-------------+ +---------+---------+
             |                            |                         |
             +====== real live wire ======+                         |
                     (e.g. Kaylee <-> Overmind)                     |
                                          ^                         |
                                          +=== real HTTP/DOM/WS ====+
                                               (LIVE_STAGED -> LIVE_PROD)

  [ Decoupled Opinionated Clients ]
  Overmind UI (Stream & Stage, Needs you) / PM Synthesis --> READ-ONLY ledger.State()
```

### Generation Lifecycle State Machine

```text
  PROPOSED ──(all signed artifacts exist)──> CONVERGING
                                                 |
                       (all targets converged    | (timeout / target crash ->
                        & signed HostAttestation)|  auto-rollback slot)
                                                 v
                                              STAGED
                                                 |
                         (oracle LIVE_STAGED     | (any claim fails OR
                          all Claims pass,       |  Degraded==true ->
                          Degraded==false)       |  BLOCKED; prod untouched)
                                                 v
                                              CUTOVER  (atomic edge+host flip)
                                                 |
                         (oracle LIVE_PROD       | (any claim fails OR
                          passes within bake     |  ObservedGen!=GenID OR
                          window + 0 fatal vitals|  error spike -> AUTO ROLLBACK
                          from Sentry/PostHog)   |  to PrevSettledGen in <2s)
                                                 v
                                              SETTLED  (only legal "LIVE" state)
                                                 |
                         (continuous oracle/RUM  |
                          invariant violation)   v
                                              DEGRADED (surfaces in NeedsYou /
                                                        triggers auto-rollback)
```

### Alignment with Studio Primitives
- **`Intent`** compiles deterministically into `Manifest` (targets + typed `Claims`).
- **`Evidence`** is the *only* currency that moves `ledger` forward (both active `oracle` probes and passive PostHog/Sentry/client vitals).
- **`Automations`**: `Reconciliation` = `converge` + `ledger`; `Simulacra` = `oracle`; `PM Synthesis` reads `ledger.State()` + `Evidence` to author the next `Intent`.
- **Headless Core + Opinionated Clients**: Overmind's UI never writes settlement state or alert rows; it renders `ledger.State()` directly.

---

## 3. The Three Deep Modules

Each module exposes a tiny, stable Go/HTTP interface and absorbs maximum operational complexity underneath.

### Module 1: `ledger` — Unforgeable Generation State Machine

**Purpose:** Own the single canonical truth of what is `SETTLED`, what is `CONVERGING`, and what genuinely `NeedsYou`.

#### Narrow Interface (4 RPCs)

```go
package ledger

type Client interface {
    // Propose registers an immutable Release Generation. Fails if artifacts
    // are unsigned or required Claims lack executable specs.
    Propose(ctx context.Context, m Manifest) (GenID, error)

    // Report ingests a cryptographically signed HostAttestation or
    // EvidenceBundle, advances the state machine if invariants hold, and
    // returns the authoritative Decision (desired active/staged GenIDs).
    Report(ctx context.Context, msg SignedReport) (Decision, error)

    // State returns the complete live truth for a product, including the
    // purely derived NeedsYou attention set.
    State(ctx context.Context, product string) (ReleaseView, error)

    // Rollback atomically flips the active pointer to the previous SETTLED GenID.
    Rollback(ctx context.Context, product, reason string) (GenID, error)
}
```

#### Core Data Contracts

```go
type GenID string // sha256(canonical_json(Manifest))[:16]

type Manifest struct {
    Product   string         `json:"product"`
    ParentGen GenID          `json:"parent_gen"`
    Targets   []TargetSpec   `json:"targets"`   // e.g. cf:overmind, host:persephone, pkg:darwin-arm64
    Claims    []ClaimSpec    `json:"claims"`    // compiled from Intent
    Policy    PromotionRule  `json:"policy"`    // bake window, auto-rollback rules
}

type EvidenceMode string
const (
    ModeSyntheticPreview EvidenceMode = "SYNTHETIC_PREVIEW" // NEVER eligible for promotion
    ModeLiveStaged       EvidenceMode = "LIVE_STAGED"       // Eligible for STAGED -> CUTOVER
    ModeLiveProd         EvidenceMode = "LIVE_PROD"         // Eligible for CUTOVER -> SETTLED
)

type ClaimResult struct {
    ClaimID     string       `json:"claim_id"`
    Mode        EvidenceMode `json:"mode"`
    ObservedGen GenID        `json:"observed_gen"` // Must equal TargetGen
    Passed      bool         `json:"passed"`
    Degraded    bool         `json:"degraded"`     // Fallback triggered => ALWAYS rejected for live claims
    Metrics     map[string]float64 `json:"metrics,omitempty"`
    ArtifactRef string       `json:"artifact_ref,omitempty"` // trace/screenshot/DOM dump
}
```

#### Deep Implementation Rules (Complexity Pulled Downward)
1. **No `SetStatus("SETTLED")` Endpoint Exists:** Settlement is a pure state-machine transition inside `Report()`. No human script, Boat worker, or UI can mark a release `SETTLED` without satisfying every `Target` and `Claim` predicate.
2. **Type-Enforced Evidence Rejection:** Inside `Report()`, a claim result is **unconditionally rejected** if any of the following hold:
   - `r.Mode == ModeSyntheticPreview`
   - `r.Degraded == true && !claim.AllowDegraded` (default `AllowDegraded == false`)
   - `r.ObservedGen != targetGen`
   - `now - bundle.Timestamp > claim.MaxAge`
   - Ed25519 signature does not belong to an authorized `oracle` or `converge` key.
3. **Artifact Completeness Gate (Fixes Cantrip):** Before `PROPOSED -> CONVERGING`, `ledger` verifies that every declared artifact in `Manifest.Targets` has a valid SHA-256 and required platform signature attestation (e.g., Apple `notarized == true` for `darwin-arm64`). Missing/stalled builds halt cleanly in `PROPOSED` without touching live users or shipping partial builds.
4. **`NeedsYou` Is a Pure Derived View (Fixes Alert Spam):** There is no alert table or `POST /alert` endpoint. `ReleaseView.NeedsYou` is computed dynamically from the **current head generation only**:
   ```go
   // Pseudocode inside ledger.State()
   // Emits an Attention item ONLY if headGen is BLOCKED, ROLLED_BACK,
   // or DEGRADED after internal retry budgets are exhausted.
   // Superseded generations produce ZERO NeedsYou items by construction.
   ```
   When `Gen N+1` settles, any blocker from `Gen N` disappears automatically.

---

### Module 2: `converge` — Universal Pull-Based Atomic Reconciler

**Purpose:** Eliminate half-deployed topology drift across Cloudflare, Persephone, and client devices using one tiny Go engine and pull-based convergence.

#### Narrow Interface (2 Functions + 1 Target SPI)

```go
package converge

// Target abstracts a single runtime surface (systemd host, Cloudflare edge, macOS/Linux client).
type Target interface {
    Identity() TargetID // e.g. "persephone:kaylee", "cf:overmind", "mirrodin:cantrip"
    Stage(ctx context.Context, spec TargetSpec) (SlotEndpoint, error)
    Promote(ctx context.Context, gen GenID) error
    Rollback(ctx context.Context, gen GenID) error
    ProbeLocal(ctx context.Context, slot Slot) (LocalHealth, error)
}

// Reconcile drives one target to the ledger's desired Decision, auto-rolling back
// locally on health failure, and returns a signed HostAttestation.
func Reconcile(ctx context.Context, t Target, d ledger.Decision) (ledger.SignedReport, error)

// RunLoop runs the headless pull daemon (systemd on Persephone, launchd/daemon on clients).
func RunLoop(ctx context.Context, lc ledger.Client, t Target, cfg LoopConfig) error
```

#### How Cross-Host Convergence Works Atomically (Overmind + Persephone)
1. **No Inbound SSH, No Push Glue:** Persephone runs `converged` (a single static Go binary under systemd). It polls/streams `ledger` over outbound HTTPS using its host Ed25519 key.
2. **Dual-Slot Side-by-Side Staging on Persephone:**
   - Every host service installs content-addressed into `/opt/studio/gens/<gen_id>/`.
   - When `ledger` enters `CONVERGING` for `Gen 2`, Cloudflare `EdgeAdapter` uploads Worker `Gen 2` to an unrouted staged URL (`https://<gen2>.overmind.workers.dev`) exposing `/.well-known/release -> {"gen": "<gen2>"}`.
   - Simultaneously, Persephone `converged` downloads the `Gen 2` `kaylee` binary, verifies SHA-256 + signature, and starts **`kaylee@staged.service`** pointed at the staged Overmind Worker—leaving **`kaylee@live.service` (`Gen 1`)** completely untouched for active users.
   - `kaylee@staged` establishes a real connection to Worker `Gen 2` and passes `ProbeLocal`. Persephone signs and posts `HostAttestation{Target: "persephone:kaylee", Gen: Gen2, Slot: "staged", Ready: true}`.
3. **Atomic Cutover & Sub-2s Rollback:**
   - Once `oracle` proves `LIVE_STAGED` on the real `Gen 2` stack, `ledger` advances to `CUTOVER`.
   - Cloudflare flips the active generation pointer in its routing Worker/KV (`live_gen = Gen2`) in <1s; Persephone atomically flips `/opt/studio/live -> gens/<gen2>`, restarts `kaylee@live`, and stops `kaylee@staged`.
   - If `LIVE_PROD` fails, `ledger.Rollback` flips `live_gen = Gen1`. Both Cloudflare and Persephone revert automatically within seconds—no human intervention.
4. **Client Devices (Mirrodin / Serenity / iOS):**
   - Linux/macOS machines (`Mirrodin`, `Serenity`) run the exact same `converge` engine targeting GitHub Release artifacts referenced by `LiveGen`. Atomic binary swap + crash-on-start rollback keeps Mirrodin converged to `LiveGen` automatically; if a machine is offline or pinned, `ledger.State()` explicitly surfaces its exact `ObservedGen` drift.
   - iOS targets report TestFlight/AppStore build receipts into `Manifest` artifact verification before client-coupled releases settle.

---

### Module 3: `oracle` — Live-Reality Invariant Verifier

**Purpose:** Replace mocked-preview theater with clean-room, real-reality browser and cross-host verification that runs identically on `LIVE_STAGED` and `LIVE_PROD`.

#### Narrow Interface (2 Functions)

```go
package oracle

// CompileClaims deterministically lowers an Intent spec into executable Claims,
// automatically injecting universal reality invariants for every web/API target.
func CompileClaims(intent IntentSpec) ([]ledger.ClaimSpec, error)

// Verify executes every Claim against real endpoints (zero mocks, real Chromium
// + real protocol probes) and returns a cryptographically signed EvidenceBundle.
func Verify(ctx context.Context, req VerifyRequest) (ledger.SignedReport, error)
```

#### Deep Implementation Rules (How Mocked-Green Theater Dies)
1. **Structural Non-Mockability:** `oracle` runs in an ephemeral Boat worker with **zero local service stubs** and **zero ability to set `Degraded=false` when a fallback activates**. Every HTTP response and capability handshake must return the live `ObservedGen` signed/served by the real stack.
2. **Universal Reality Baseline (Automatically Injected Into Every Web Target):**
   Product authors never have to remember to write checks for syntax errors, black pages, or broken mobile layouts. `CompileClaims` automatically injects four universal invariants for every web surface:
   - **`web.dom_liveness`** *(Kills Blind Arena)*: Real headless Chromium (`chromedp`) loads the live URL; asserts `HTTP 2xx`, `uncaught_page_errors == 0`, `console_errors == 0`, non-blank painted canvas (sampled pixel variance > 0), and root mount node hydrated.
   - **`web.version_identity`** *(Kills Scry stale cutover)*: Fetches `/.well-known/release` and response header `X-Release-Gen`; asserts `observed_gen == target_gen` on every edge request.
   - **`web.mobile_fold`** *(Kills Proviso 11,300px mobile bury)*: Renders at `390x844` (iPhone) and `1440x900` (Desktop); asserts every `[data-intent-cta="primary"]` element is visible, unobstructed (`elementFromPoint` hit-test succeeds), clickable, and has `boundingBox.y <= claim.MaxFoldPx` (default `844px`).
   - **`web.visual_anchors`** *(Kills Scry broken hero)*: Verifies declared structural/brand anchors (hero selector present, non-zero bounding box, loaded image `naturalWidth > 0`, expected asset digest or perceptual diff within `Intent` Design Kit threshold).
3. **Executable Domain & Gateway Claims *(Kills Proviso 250 vs 300 cap)*:**
   `Intent` declares typed predicates evaluated against the **live rendered DOM and live API/Stripe payloads**:
   ```yaml
   # Example Claim compiled from Proviso Intent
   - id: "pricing.paid_exceeds_free"
     kind: "json_dom_invariant"
     source: "live_dom_and_api:/api/plans"
     assert: "plans.paid.page_cap > plans.free.page_cap && plans.paid.stripe_price_active == true"
   ```
4. **Live Cross-Host Witness Probes *(Kills Overmind/Kaylee offline false green)*:**
   For any cross-host capability, `oracle` performs an **active end-to-end witness round-trip**:
   - Opens real Overmind `Stream & Stage` in Chromium.
   - Asserts no offline/degraded fallback indicator is rendered (`degraded == false`).
   - Triggers a real canary witness command through the Overmind UI -> Cloudflare Worker (`GenID`) -> Persephone `kaylee` daemon (`GenID`) -> back to browser DOM.
   - Verifies the returned witness nonce is **signed by Persephone's live host key** and includes `persephone_gen == target_gen`.
   - If Persephone is offline, running an old JS CLI, or hitting a graceful fallback, the witness fails -> `Passed: false, Degraded: true` -> `ledger` **cannot** promote.
5. **Post-Cutover Bake & Real-User Vitals:**
   After `CUTOVER`, `oracle` runs `LIVE_PROD` immediately, then `ledger` observes a short bake window (e.g., 5 minutes) pulling fatal error deltas from Sentry/PostHog. Any fatal regression triggers automatic `ledger.Rollback()`.

---

## 4. Errors Defined Out of Existence

| Error Class | Old Architecture | New Architecture (Structurally Impossible) |
| :--- | :--- | :--- |
| **Half-deployed multi-host release** | Separate push scripts for CF and Persephone. | `Manifest` binds all targets to one `GenID`; `ledger` blocks `STAGED` until every target signs `HostAttestation(GenID)`. |
| **Offline fallback passing as `SETTLED LIVE`** | Preview mock passed degraded mode as green. | `ledger` rejects `Mode == SYNTHETIC_PREVIEW` or `Degraded == true`; `oracle` requires Persephone-signed live witness round-trip. |
| **JS syntax error / black screen shipped live** | Checked `HTTP 200` only. | Universal `web.dom_liveness` runs real Chromium on `LIVE_STAGED` before traffic flips. |
| **Buried mobile CTA / inverted pricing tiers** | Unit tests & manual desktop spot-checks. | Universal `web.mobile_fold` + live `Intent` domain invariants gate cutover automatically. |
| **Stale/regressed Cloudflare cutover** | Unverified DNS/route flip. | `web.version_identity` + `web.visual_anchors` verified pre- and post-cutover with <2s auto-rollback. |
| **Silent Mac signing stalls & stale clients** | Ad-hoc release scripts & manual updates. | Artifact signature/notarization gate blocks `PROPOSED -> CONVERGING`; `converge` daemon keeps Mirrodin/Serenity synced to `LiveGen`. |
| **False-positive / stale `Needs you` flood** | Imperative scripts posting to an inbox. | No alert-write API exists; `NeedsYou` is a pure derived projection of the active head generation only. |

---

## 5. Radical Simplicity Budget (Anti-Bloat Guardrails)

Total platform footprint: **one Go module (`studio/release`), one static binary (`studioctl`), ~3,000 LOC.**

| Component | Implementation | Approx. Size | Runtime |
| :--- | :--- | :--- | :--- |
| `ledger` | Go HTTP/JSON + SQLite (or CF Durable Object) | ~800 LOC | 1 tiny durable endpoint |
| `converge` | Go pull loop + atomic symlink/systemd + CF API adapter | ~1,000 LOC | Persephone, Mirrodin, Serenity, Boat |
| `oracle` | Go `chromedp` runner + universal invariants + witness probes | ~1,200 LOC | Ephemeral Boat worker |

**What We Explicitly Refuse to Build:**
- No Kubernetes, Helm, Terraform, Ansible, etcd, Kafka, or service mesh.
- No separate Alertmanager, Jenkins/ArgoCD UI, or custom DSL compiler (JSON/YAML `Manifest` + simple expression evaluator like `cel-go` or `expr`).
- No per-feature post-deploy cron scripts—new products only declare a ~30-line `Manifest` of targets and claims; all universal web, convergence, rollback, and `NeedsYou` logic is inherited free.

---

## 6. Concrete Migration Path (Minimal Strategic Cuts)

Each cut is small, immediately deployable, and **deletes** existing tactical glue as it lands.

### Cut 0 (First Proof Case): Kaylee Live Presence in Overmind (`Stream & Stage`)
**Goal:** Make it architecturally impossible for Overmind to claim `SETTLED` unless Persephone is running the matching Go `kaylee` daemon and passing a real browser-to-Persephone round-trip.
1. Stand up `ledger` (single SQLite-backed HTTPS endpoint or CF Durable Object) with the 4 RPCs (`Propose`, `Report`, `State`, `Rollback`) and Ed25519 key registry (Boat, Persephone, CF adapter).
2. Add `/.well-known/release` + `X-Release-Gen` header to the Overmind Cloudflare Worker and enable staged version URLs.
3. Install `converged` (systemd unit) on Persephone managing `kaylee@live` + `kaylee@staged` slots from GitHub Release artifacts; retire the old JS CLI permanently.
4. Implement `oracle`'s `overmind.kaylee_witness` live probe (Chromium opens `Stream & Stage` -> triggers signed witness nonce -> verifies Persephone `GenID` response -> asserts `degraded == false`).
5. **Proof Criterion:** Deliberately stop `kaylee@staged` on Persephone -> verify `ledger` holds Overmind in `CONVERGING`/`BLOCKED` and refuses `SETTLED`. Restore Persephone -> verify `STAGED -> CUTOVER -> SETTLED` completes automatically end-to-end.
6. **Delete:** The blind mocked-preview presence verifier and manual Persephone deploy scripts.

### Cut 1: Universal Web Reality Gate (Blind Arena, Proviso, Scry)
**Goal:** Eliminate syntax-error black pages, buried mobile CTAs, inverted business rules, and silent hero regressions across all Cloudflare Pages/Workers apps.
1. Enable `oracle`'s 4 universal web invariants (`dom_liveness`, `version_identity`, `mobile_fold`, `visual_anchors`) as mandatory pre-cutover (`LIVE_STAGED`) and post-cutover (`LIVE_PROD`) gates in Boat.
2. Add `Manifest` files for **Proviso** (`plans.paid.page_cap > plans.free.page_cap`, mobile upload CTA `y <= 844px`), **Blind Arena** (universal DOM liveness + primary button click witness), and **Scry** (hero anchor + `X-Release-Gen` identity).
3. Wire `EdgeAdapter` atomic route cutover + auto-rollback on `LIVE_PROD` failure.
4. **Delete:** All ad-hoc `curl` HTTP-200 post-deploy checks and per-app preview-only deploy gates.

### Cut 2: Derived `Needs you` Projection & Alert Deletion
**Goal:** Zero stale or false-positive `Needs you` noise in Overmind.
1. Re-point Overmind's `Needs you` UI panel to render `ledger.State().NeedsYou` read-only.
2. Wire Sentry/PostHog fatal-error-rate delta checks into `ledger`'s post-cutover bake window (auto-rollback + single causal blocker on spike).
3. **Delete:** Every imperative alert-posting script, cron watchdog, and manual failure-clearing path.

### Cut 3: Signed Artifact Completeness Gate & Client Convergence (Cantrip / Mirrodin / Serenity / iOS)
**Goal:** End broken multi-OS releases, silent Mac signing stalls, and 7-day client binary drift.
1. Require cryptographic artifact attestations (`darwin-arm64` codesign+notarization verified, `linux-amd64` SHA-256, `ios` TestFlight receipt) in `ledger.Propose` before `Cantrip` can enter `CONVERGING`.
2. Deploy `converged` (launchd/systemd) on **Mirrodin** and **Serenity** pulling signed `LiveGen` binaries with crash-on-start automatic rollback.
3. **Proof Criterion:** Publishing a `Cantrip` release with an unsigned macOS binary halts cleanly in `PROPOSED` with one explicit `NeedsYou` blocker; once notarized, Mirrodin converges within 60 seconds and reports `HostAttestation(LiveGen)` to `ledger`.
4. **Delete:** Manual device-update checklists and ad-hoc release-push scripts.
