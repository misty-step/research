import json
import os
import subprocess as sp
import tempfile
from pathlib import Path

from trials import case, git, here, research, snapshot


def verify(task, d, extra=False):
    checker = case / "check.mjs" if task == "Skill" else here / "check.mjs"
    cmd = (
        ["node", str(checker)]
        + ([] if task == "Skill" else [task])
        + [str(d)]
        + (["dotted"] if extra else [])
    )
    p = sp.run(
        cmd,
        cwd=d,
        check=False,
        capture_output=True,
        text=True,
        timeout=12,
        env={"PATH": os.environ["PATH"], "RELEASE": "dev"},
    )
    errors = [line[7:] for line in p.stdout.splitlines() if line.startswith("BROKEN ")]
    if p.returncode and not errors:
        raise RuntimeError(p.stderr[:500])
    return errors


def calibrate():
    for task in ("Fix", "WAV", "API", "Skill"):
        for variant in ("before", "good", "alternative", "mutant"):
            with tempfile.TemporaryDirectory() as tmp:
                d = Path(tmp)
                snapshot(task, d)
                if variant != "before":
                    if task == "Skill":
                        git(
                            d,
                            "apply",
                            str(
                                case
                                / "answers"
                                / (
                                    {
                                        "good": "right-original",
                                        "alternative": "right-alternative",
                                        "mutant": "wrong-one-name",
                                    }[variant]
                                    + ".patch"
                                )
                            ),
                        )
                    else:
                        rev = {"Fix": "647c054", "WAV": "fdc0c88", "API": "596778d"}[
                            task
                        ]
                        for f in {
                            "Fix": ["scripts/serve.mjs"],
                            "WAV": ["src/worker.mjs"],
                            "API": ["src/worker.mjs", "scripts/serve.mjs"],
                        }[task]:
                            s = git(research, "show", rev + ":" + f).decode()
                            if variant == "alternative":
                                s = (
                                    s.replace(
                                        "req.headers['x-forwarded-proto'] === 'https'",
                                        "['https'].includes(req.headers['x-forwarded-proto'])",
                                    )
                                    .replace(
                                        "pathname.endsWith('.wav')",
                                        r"/\.wav$/.test(pathname)",
                                    )
                                    .replace(
                                        "method !== 'GET' && method !== 'HEAD'",
                                        "!['GET', 'HEAD'].includes(method)",
                                    )
                                )
                            if variant == "mutant":
                                s = (
                                    s.replace(
                                        "req.headers['x-forwarded-proto'] === 'https'",
                                        "req.headers['x-forwarded-proto']",
                                    )
                                    .replace(
                                        "'Content-Type': 'audio/wav'",
                                        "'Content-Type': 'audio/mpeg'",
                                    )
                                    .replace("/^[a-z0-9-]+$/", "/^[a-zA-Z0-9-]+$/")
                                )
                            (d / f).write_text(s)
                errors = verify(task, d)
                print(json.dumps({"task": task, "variant": variant, "errors": errors}))
                assert bool(errors) == (variant in ("before", "mutant"))


if __name__ == "__main__":
    calibrate()
