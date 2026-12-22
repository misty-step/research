# Claude 5.6 effort and policy-comparison eval

Report: https://research.mistystep.io/experiments/claude-56-effort-and-pdf-eval

| Step | Command | Calls a model |
| --- | --- | --- |
| Rebuild the page data | `python3 export-ledger.py` | no |
| Re-score saved runs | `python3 analyze.py results` | no |
| Coding runs | `python3 run_code.py 1,2 6` | Claude Code on a subscription |
| Policy runs | `python3 run_pdf.py 1,2 4`, then `3,4,5,6,7,8` and `9,…,16` | Claude Code on a subscription |
| Longest pair, three repeats | `python3 run_stress.py` | Claude Code on a subscription |
| Blind code review | `python3 grade_code.py 1,2 3` | Codex CLI, Antigravity CLI |
| Policy adjudication | `python3 grade_pdf.py 4 '*__r1'`, `python3 grade_iso.py` | Codex CLI |

The runners expect a scratch tree at `/bench`: `base/<task>` is the repository at the parent of the merged commit, `hidden/<task>` its later tests, `gold/<task>` the merged diff, `prompts/`, and `pdf/<pair>`. The agents run as a separate `bench` user that cannot read the answers or reach GitHub. `checks.sh` runs the hidden tests and regression checks. Every unfixed base must fail it and every merged fix must pass it before a run counts.

Kept out of this public folder: change requests and code from two private repositories, the policy PDFs, and the generator that made them (it lives with Proviso). `results/planted-changes.json` lists every planted change with its exact wording on both sides.

`copy.json` holds the prose. Figures inside it are `{setup.path}` references into `results/results.json`.
