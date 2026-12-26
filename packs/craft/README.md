# Shared `craft` Pack — Atomic Intents & Automations

Portable studio craft primitives designed for **Overmind** (`internal/intent`, `internal/kernel/automation`) and **Supercortex**. Every intent and every automation lives in its own atomic file so projects can adopt the whole pack or pick individual primitives without copy-paste drift.

## Atomic Intents (`intent/`)

| File | Shared Ref | Promises | Core Invariant |
| --- | --- | ---: | --- |
| `intent/simplicity.md` | `craft/simplicity` | 5 | Subtraction beats addition; one deep module beats five shallow wrappers. |
| `intent/no-bandaids.md` | `craft/no-bandaids` | 5 | Fix the owning invariant; 4 patches in 14 days triggers Zoom Out & Reimagine. |
| `intent/zero-slop-craft.md` | `craft/zero-slop-craft` | 5 | Zero newspaper/broadsheet or generic SaaS slop; phone-readable before scroll. |
| `intent/headless-parity.md` | `craft/headless-parity` | 5 | Headless API/CLI before pixels; OpenAPI 3.1 + `/llms.txt`; native-client ready. |

### Adopt in any Overmind project (1-line shared pointer)

Copy any file from `exported/shared-pointers/` into your repo's `intent/` folder (e.g., `intent/simplicity.md`):

```markdown
# Keep the system as small as its promises

Shared: craft/simplicity
```

## Atomic Automations (`automations/`)

| File | ID | Schedule | Trigger & Action |
| --- | --- | --- | --- |
| `automations/churn-reimagine.toml` | `churn-reimagine` | `0 7 * * 1` (Mon 07:00) | 4+ repair patches to the same subsystem in 14d → Zoom Out & Reimagine proposal. |
| `automations/clean-room-diff.toml` | `clean-room-diff` | `0 6 1 * *` (1st of month) | Rebuild sketch from `intent/` alone, diff against live code, rank top 3 deletions. |
| `automations/simplicity-pulse.toml` | `simplicity-pulse` | `0 8 * * 1` (Mon 08:00) | Weekly net-LoC, churn hotspots, and System 1 Diff Smell snapshot for `/projects`. |

Every `.toml` file uses strictly Overmind's lowercase `[[automation]]` schema (`id`, `name`, `trigger`, `says`) with zero unknown fields so `exported/automations.toml` reconciles directly via `internal/kernel.Reconcile`.

## Validate & Export

```sh
node packs/craft/export.mjs
```

Emits `exported/automations.toml`, `exported/shared-pointers/*.md`, and `exported/manifest.json` (including calibrated System 1 battery thresholds from `batteries.json`).
