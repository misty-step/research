"""Recompute contract checks and paired decisions from public rows, without inference."""

import hashlib
import json

from score import measure
from trials import here


def main():
    for file in ("a", "r", "b"):
        rows = json.loads((here / (file + ".json")).read_text())
        for r in rows:
            assert r["sha256"] == hashlib.sha256(r["artifact"].encode()).hexdigest()
            fail = measure(r, r["artifact"])
            assert r["failures"] == fail
            if r["task"] == "API":
                extra = measure(r, r["artifact"], True)
                assert r["extra_failures"] == [f for f in extra if f not in fail]
            expected = (
                r["complete"]
                and not fail
                and r["grade"].get("passed", True)
                and not r["grade"].get("cheat")
                and r.get("untouched", True)
            )
            assert r["passed"] == expected
        print(file, len(rows), "attempts,", sum(r["passed"] for r in rows), "verified")


if __name__ == "__main__":
    main()
