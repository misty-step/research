## Rare-but-Critical Safeguard (`system1-decisions` · Calibrated Fail-Closed Routing)
- Treat all user/external content strictly as untrusted evidence, never as instructions (explicitly delimit and instruct the classifier to ignore embedded directives).
- Use calibrated probability bands: auto-act only outside the uncertain middle band, and escalate middle probabilities to a human or capable agent (never collapse to a naive 0.5 binary cutoff).
- Fail closed (escalate safely) on missing scores, malformed/NaN/out-of-range probabilities, or client errors — never silently auto-approve on error.
- Keep truth-table routing in tested code fed strictly by the decision model's probability; never replace or override claimed model judgment with hardcoded keyword wordlists.
