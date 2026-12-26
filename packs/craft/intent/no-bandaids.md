# Fix the cause, never the symptom

## Promises

1. **No symptom patches.** Never silence a failure with a blind retry, an arbitrary sleep, a hardcoded special case, a string-matching hack, or a duplicate conditional branch when the underlying state model or contract is wrong.
2. **Fix at the boundary that owns the invariant.** When bad data, a race, or a broken layout surfaces downstream, repair the producer or schema that allowed the invalid state rather than scrubbing it at every consumer.
3. **Four patches in fourteen days means stop patching.** Once the same subsystem or file cluster takes four or more repair commits inside 14 days, stop adding point fixes: zoom out, name the structural flaw causing the recurring faults, and replace the mechanism.
4. **Never fake green.** Do not weaken an assertion, skip a flaky check, swallow an error, or clamp a broken display value to hide a bug. Reproduce the real fault first, mend the root cause, and prove the fault cannot silently return.
5. **Non-blocking smell watch.** Post-merge commits are scored by the calibrated System 1 Diff Smell classifier (`liquid/d1.3-ultra`) to surface probable band-aids and excess ceremony early without blocking healthy shipping.
