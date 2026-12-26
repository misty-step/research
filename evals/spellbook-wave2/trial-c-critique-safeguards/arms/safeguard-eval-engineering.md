## Rare-but-Critical Safeguard (`eval-engineering` · Leakage-Free Calibration & Honest Denominators)
- Lock train/validation vs held-out test splits strictly: tune thresholds or hyperparameters ONLY on `train`/`val` records, never touching `test` labels.
- Count every attempted item honestly in the denominator: report errored/missing predictions explicitly (`failed_count`) and never silently filter them out to inflate test scores.
- Run a planted-fault calibration self-check on every evaluation pass and fail calibration (`calibration_ok: false`) if any planted fault is missed.
- Handle zero-division edge cases cleanly without emitting `NaN`.
