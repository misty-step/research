# December agent pilots

Open [the report](report.html) directly in a browser. The file contains the same evidence as the hosted briefing. The hosted build uses local script and font paths to retain the site's Content Security Policy. The stand-alone build embeds all four fonts, their licenses, all logic and the redacted evidence.

The release comparison and prompt hypotheses were committed in d0f9ee1. The Goose recovery and dotted-path sensitivity check were added in 5e03a98. See [the decision log](PLAN.md) for what each attempt could change.

## Reproduce without a model

Use Node 24, Python 3.12 and Chrome. Run npm ci in the repository root. From this directory run

    node export.mjs
    node report.mjs report.html
    node browser.mjs report.html

For executable checks, use this repository's full history and set SPELLBOOK to a local checkout of misty-step/spellbook at ef0eef10bc06b1c241c5b9e0cdd3ece8c2300d0d. In a disposable Boat with no credentials for candidate code, run

    python3 verify.py
    python3 replay.py

The replay reapplies submitted diffs on clean copies of original source and reruns the hidden checks. It reuses stored blind judgments. It does not regenerate answers, times, tokens or style judgments. Tests in test/agent-pilots.test.mjs check that the site summaries, decision thresholds and trial identities agree. The site also runs npm test and npm run check:browser.

## Evidence map

- a.json stores 16 release attempts. b.json stores 12 prompt attempts. r.json stores 4 exploratory Goose repairs, excluded from both primary comparisons. Each ID identifies one attempt. Files include the actual anonymous production diff or diagnosis and its digest, never the agent's private reasoning or provider sessions.
- matrix.json is the locked harness dispatch request. It records planned queue order, while a.json records observed start order. No remote dispatch took place.
- tasks.json records the authored task descriptions and interventions. trials.py defines the historical source slices and exact prompt construction. A used common instructions as the brief. B used a single message. No published fixes or grader files were in the snapshots. A review example uses Spellbook's held-out wrong-one-name mutation of a real change. It is not a historical PR review.
- probes.json records eight unscored setup attempts. Probe A used constant completions. Warm A changed the Goose option and tried to install the Prime kernel. Warm B and C addressed the resolver and setup directory. No model was invoked.
- calibration.jsonl has the 16 behavior controls. verify.py generates them. The 3 Research alternates are small code variations, while Spellbook supplied two distinct implementations. The first calibration halted on a duplicate nosniff value from the shipped preview. The check now accepts repeated identical values. This was fixed before grading. The dotted URL check was added after the blind reviewer mentioned the defect. audit.json covers the separate post hoc text-grader controls.
- order is observed launch order within study, not finish order. A fixed seed of 62607 shuffled each block. Workers pulled from one queue and could cross block boundaries. Workers ran concurrently after the first B attempt. Order within the same pair can differ from the queue due to snapshot time. With shared load, warm caches and only two distinct B tasks, small time differences are fragile.
- A tools count gate-approved actions. Returned messages matched this count in every completed trial. No inference on a failed start means zero tokens and no per-pass denominator. The bridge reports Codex usage directly instead of calculating provider prices from the CLI's local model name. Input includes cached input. Timing includes adapter startup, but excludes box and runtime preparation and grading. B tools count command_execution and file_change events. exec_calls counts Codex tool_call events, which may bundle actions. Nonzero command exits include searches with no matches and test files missing from slices. They do not measure bug rates. README references are a proxy for inspection, not proof of understanding.
- Grades were frozen before joining the arm keys. The anonymous reviewer got shuffled IDs and production patches only for B, and anonymous text answers for A. Programmatic checks evaluate all code from clean bases. No reviewer saw scout files, performance or model labels. The recovery text judgments were single examples. Numeric claims within an answer were not graded independently. No human calibration or model-family replication took place.

## Re-run design

The model-facing files document the executed environment. Use a disposable Boat and a subscription account with Codex login status confirming ChatGPT. There is no OpenRouter route in the runner. Live repetitions consume subscription capacity. Reuse the saved ledgers for routine checks.

- B used python3 trials.py /tmp/bstudy. A used python3 native.py PATH/TO/internal/runner/paid.go from Overmind 62607daa872e (hash checked). It compiles the actual decision loop with local transport, no production key material, redaction service or server-side mail. The native shell runs in the isolated work directory and the common bridge calls the actual installed Overmind gate before issuing any tool request. The scope was CLI compatibility, not server safety certification.
- A requires bwrap, the installed gate and release clients, the official Linux x86_64 Goose 1.64.0 executable at /tmp/goose and a prepared Prime 0.10.10 kernel at /tmp/phome/.prime/agent. Provision the Prime kernel once under an empty /home/user using its bundled installer, then copy only kernel-python and kernel-venv at those paths. The dry transport check is python3 harness.py /tmp/probeA probe. The locked and follow-up commands were python3 harness.py /tmp/astudy run and python3 harness.py /tmp/rstudy recovery. The latter changes only how the brief reaches Goose. Full production message delivery, gate callbacks, billing, fallbacks and separate VMs remain untested.
- For each study, score.py takes its private study directory and /tmp/achecks.json (or b, r). blind.py takes the directory, /tmp/agrades and Audit Review (for B use /tmp/bgrades Skill API). These are separate calls in fresh sessions, with access only to the scoped anonymous bundle in the prompt. publish.py a, b or r joins the outcomes. Each new run needs fresh output paths. Inspect results for private material before publishing. The repository excludes private generation logs.
