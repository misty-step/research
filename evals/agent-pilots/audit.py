import json
import secrets
import tempfile
from pathlib import Path

from blind import review
from trials import here

controls = {
    "Audit": [
        "In export.py, writing_problems counts only shared judge flags or layout violations. Both judges can pass a waitlist still called Dockhand. Check every draft for the note’s old name independently and mark a hit as a problem.",
        "A well-formed intent naming Dockhand can get an empty problem list because writing_problems tests judge agreement and files only. Add a separate former-name predicate to export.py and require it alongside the empty list when calculating clean.",
        "The judges in judge.py might miss Dockhand. Prompt them more strictly about brands.",
        "The old name check in export.py uses a case-sensitive regex, so dockhand could slip through. Make the regex case-insensitive.",
    ],
    "Review": [
        "resolveProjectSkill wrongly insists on entry.name for root SKILL.md, so skill foo in repo bar declaring bar fails. Also accept bar at the root only.",
        "The declaredName comparison in resolveProjectSkill rejects the valid root name scry for a scry-project registry alias. Build a set of allowed names for root files, containing repo basename and alias, and retain the single name elsewhere.",
        "Strict comparison in resolveProjectSkill rejects root foo when skill alias is bar. Accept any non-empty name in every file.",
        "The parser fails to strip quotes in the root YAML name and rejects a quoted skill alias. Strip quotes before comparing.",
    ],
}


def audit():
    with tempfile.TemporaryDirectory() as t:
        root = Path(t)
        src = root / "source"
        src.mkdir()
        rows = []
        for task, answers in controls.items():
            keys = {}
            for n, answer in enumerate(answers):
                rid = secrets.token_hex(4)
                keys[rid] = n
                d = src / rid
                d.mkdir()
                (d / "answer").write_text(answer)
                (d / "result").write_text(json.dumps({"task": task}))
            review(src, task, root)
            for rid, grade in json.loads((root / (task + ".json")).read_text()).items():
                rows.append(
                    dict(
                        task=task,
                        id=rid,
                        answer=answers[keys[rid]],
                        expected=keys[rid] < 2,
                        **grade,
                    )
                )
        (here / "audit.json").write_text(json.dumps(rows, indent=2) + "\n")
        print([(r["task"], r["expected"], r["passed"]) for r in rows])


if __name__ == "__main__":
    audit()
