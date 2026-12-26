"""Reapply anonymous patches at a clean base. Never run candidate tests."""

import hashlib
import json
import subprocess as sp
import sys
import tempfile
from pathlib import Path

from trials import git, snapshot
from verify import verify


def measure(row, artifact, extra=False):
    task = row["task"]
    if task in ("Audit", "Review"):
        return []
    if not artifact:
        return ["missing patch"]
    with tempfile.TemporaryDirectory() as tmp:
        d = Path(tmp)
        snapshot(task, d)
        sp.run(["git", "apply", "-"], cwd=d, input=artifact.encode(), check=True)
        allowed = {
            "API": {"src/worker.mjs", "scripts/serve.mjs"},
            "Skill": {"scripts/project-skills.mjs"},
            "WAV": {"src/worker.mjs"},
            "Fix": {"scripts/serve.mjs"},
        }
        assert set(git(d, "diff", "--name-only").decode().splitlines()) <= allowed[task]
        return verify(task, d, extra)


def collect(src, out):
    checks = {}
    for root in sorted(src.iterdir()):
        row = json.loads((root / "result").read_text())
        f = root / ("answer" if row["task"] in ("Audit", "Review") else "patch")
        body = f.read_text() if f.exists() else ""
        checks[root.name] = {
            "task": row["task"],
            "artifact": body,
            "sha256": hashlib.sha256(body.encode()).hexdigest(),
            "failures": measure(row, body),
        }
    out.write_text(json.dumps(checks, indent=2))


if __name__ == "__main__":
    collect(*map(Path, sys.argv[1:]))
