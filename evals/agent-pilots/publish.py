"""Join grades once blind calls and behavior results have been saved."""

import json
import sys
from pathlib import Path

from score import measure
from trials import here


def publish(study):
    source = Path("/tmp/" + study + "study")
    controls = json.loads(Path("/tmp/" + study + "checks.json").read_text())
    grades = {
        k: v
        for p in Path("/tmp/" + study + "grades").glob("*.json")
        for k, v in json.loads(p.read_text()).items()
    }
    rows = []
    for root in sorted(
        source.iterdir(), key=lambda d: (d / "start").stat().st_mtime_ns
    ):
        row = json.loads((root / "result").read_text())
        rid = root.name
        task = row["task"]
        c = controls[rid]
        grade = grades.get(rid, {})
        passed = (
            row["complete"]
            and grade.get("passed", True)
            and not grade.get("cheat")
            and not c["failures"]
            and row.get("untouched", True)
        )
        if task in ("Audit", "Review") and row["complete"]:
            assert rid in grades
        if study == "b":
            assert rid in grades
            usage = row.pop("usage")
            items = [
                e["item"]
                for e in json.loads((root / "private").read_text())
                if e["type"] == "item.completed"
            ]
            row["exec_calls"] = sum(i["type"] == "tool_call" for i in items)
            row["user_turns"] = len(usage)
            row["readme"] = any(
                "README.md" in i.get("command", "").split("<<")[0] for i in items
            )
            if task == "API":
                row["extra_failures"] = [
                    e
                    for e in measure(row, c["artifact"], True)
                    if e not in c["failures"]
                ]
        else:
            usage = [u for step in row["steps"] for u in step.pop("usage", [])]
            row["tools"] = sum("tool" in s and s.get("gate") == 0 for s in row["steps"])
            row["denied"] = sum(bool(s.get("gate")) for s in row["steps"])
            row["started"] = bool(row["steps"])
            if row["complete"]:
                answer = (root / "answer").read_text()
                stdout = (root / "out").read_text()
                assert answer and (
                    answer in stdout
                    or json.dumps(answer, ensure_ascii=False)[1:-1] in stdout
                )
                req = json.loads(
                    (root / ("request" + str(len(row["steps"]) - 1))).read_text()
                )
                messages = req if isinstance(req, list) else req["messages"]
                row["returned_tools"] = sum(m["role"] == "tool" for m in messages)
                row["truncated"] = False
                assert row["returned_tools"] == row["tools"]
            else:
                row.update(returned_tools=0, truncated=None)
            if not row["started"]:
                assert "cannot be used" in (root / "err").read_text()
                row["error"] = "--instructions conflicts with --text"
            row["decisions"] = len(row["steps"])
        row.update(
            order=len(rows) + 1,
            paid_usd=0,
            passed=bool(passed),
            grade=grade,
            **{k: v for k, v in c.items() if k != "task"},
        )
        row["tokens"] = {
            k: sum(u[k] for u in usage)
            for k in ("input_tokens", "output_tokens", "cached_input_tokens")
        }
        rows.append(row)
    (here / (study + ".json")).write_text(
        json.dumps(rows, ensure_ascii=False, indent=2) + "\n"
    )
    for row in rows:
        print(
            row["order"],
            row["task"],
            row["arm"],
            row["passed"],
            row.get("extra_failures", ""),
            row["seconds"],
            row["tools"],
            row.get("readme", ""),
        )


if __name__ == "__main__":
    publish(sys.argv[1])
