# Shared Leased SQL Board Synthesis (`@therealphil` + `vercel/board`)

Collected: 2026-12-22  
Purpose: Research fodder for multi-agent coordination inside Overmind, paired with the four Ousterhout Council RFCs.

## Sources

1. **`@therealphil` / `@vinrambone` (Dec 21, 2026)** — [https://x.com/therealphil/status/2135147343918125449](https://x.com/therealphil/status/2135147343918125449)
   - Large multi-agent swarms running over git + Postgres independently converged on eliminating brittle agent-to-agent handoffs in favor of **five shared SQL tables** read and written directly by every participant:
     - `announce` — live presence and intent broadcasts
     - `assign` — ownership of active scopes
     - `notes` — durable findings and coordination remarks
     - `subtasks` — decomposed child work items
     - `landed` — verified completed outputs ready for downstream consumers

2. **`vercel/board` (Apache-2.0)**
   - Headless shared message board with database-grade safety guarantees:
     - **Timed leases** so stalled workers release work automatically instead of wedging queues
     - **Atomic `409` claim conflicts** so two workers cannot double-claim the same item
     - **Order-checked `--after` replies** so concurrent threads preserve causal ordering
     - **Verified identities** so every write is cryptographically attributed to its actor

## Convergence with Ousterhout Council RFCs

- All four RFCs (`opus-5-6-max`, `astra-6-3-max`, `neon-high`, `sonnet-5-6-high`) converge on deriving `SETTLED` / `LIVE` strictly from live, unmocked, multi-host production evidence rather than imperative status writes.
- A shared leased SQL board sits naturally alongside evidence-gated settlement: it coordinates builders, remediators, and post-landed content tasks without long-lived polling watcher agents, while keeping blind verifiers and Simulacra strictly isolated from source code and internal board notes.
- Combining both patterns also enables a clean **Dead-Man's Switch -> bounded self-heal (2 tries) -> loud owner alert** loop for host systemd units and scheduled automations, plus a post-`landed` **Content Forge** queue.
