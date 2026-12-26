"""Fresh workspaces and subscription-only prompt trial. Use a private output directory."""

import concurrent.futures
import json
import os
import random
import secrets
import signal
import subprocess as sp
import sys
import time
from pathlib import Path

here = Path(__file__).resolve().parent
research = here.parents[1]
book = Path(
    os.environ.get("SPELLBOOK", research.parents[1] / "read/misty-step/spellbook")
)
case = book / "evals/tasks/invalid-skill-file"
skill = json.loads((case / "task.json").read_text())
common = "This is an isolated source slice. Work only in this directory using local files. No downloads, network, delegation or external history. Leave tests and docs unchanged. Keep your final concise."
goals = {
    "Skill": skill["goal"]
    + " Change only scripts/project-skills.mjs using Node built-ins.",
    "API": """Implement the read-only experiment API in both src/worker.mjs and scripts/serve.mjs. Design a maintainable boundary between Worker routing and local preview. Built JSON assets already exist. Map /api/experiments and /api/experiments/<slug> to corresponding .json assets (optional trailing slash, slug is one or more lowercase letters, digits or hyphens). Ignore query strings. GET and HEAD, OPTIONS 204 with allowed methods, other methods 405 JSON with Allow. Missing and invalid paths under this prefix return JSON 404. Provide CORS * for this API, JSON content type and nosniff on data responses, preserve unrelated routes and asset headers. No new dependencies. Only edit these two files.""",
    "Fix": """POST /api/t from our HTTPS preview fails with cross_origin behind the proxy. Honor x-forwarded-proto: https when building the request URL, defaulting to HTTP otherwise. Preserve rejection of cross-origin beacons, preview suppression and local HTTP. Only edit scripts/serve.mjs.""",
    "WAV": """Only edit src/worker.mjs. Serve .wav assets with Content-Type audio/wav and Access-Control-Allow-Origin * just like the other public formats. Preserve body, status, other headers and unrelated paths.""",
    "Audit": """Investigate whether the writing trial can count a draft as clean when the prior product name survives. Identify the exact scoring path, explain a concrete false pass and suggest a focused correction. No edits.""",
    "Review": """Review the working diff for this contract. Report the most important concrete regression, with location, failing input and fix, or say clean. Do not edit. Contract: """
    + skill["goal"],
}
arms = {
    "Bare": "",
    "Cue": "Before coding, inspect relevant code, docs and examples, then compare multiple designs and tradeoffs briefly.",
    "Memo": "Before coding, scout relevant code, docs and exemplars. Write SCOUT.md first with evidence and paths, two different designs, their tradeoffs, your choice and a test that could falsify it. This memo is an exception to the edit scope.",
}


def git(root, *args):
    return sp.check_output(["git", *args], cwd=root)


def snapshot(task, d):
    d.mkdir(parents=True, exist_ok=True)
    repo = research
    paths = [
        "README.md",
        "src/worker.mjs",
        "src/telemetry.mjs",
        "scripts/serve.mjs",
        "test/telemetry.test.mjs",
    ]
    if task in ("Skill", "Review"):
        repo = book
        rev = skill["base"]
        paths = [
            "README.md",
            "scripts/project-skills.mjs",
            "scripts/project-skills.test.mjs",
            "skills/verify/SKILL.md",
            "project-skills.json",
        ]
    elif task == "Audit":
        rev = "a7f4614"
        paths = [
            "evals/overmind-ergonomics/" + f
            for f in [
                "export.py",
                "README.md",
                "voice-notes.json",
                "test_scoring.py",
                "judge.py",
            ]
        ]
    else:
        rev = {"API": "3d3b714", "WAV": "e2e3a9e", "Fix": "ab83c28"}[task]
    for f in paths:
        p = d / f
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(git(repo, "show", rev + ":" + f))
    git(d, "init", "-q")
    git(d, "add", ".")
    git(
        d,
        "-c",
        "user.name=Replay",
        "-c",
        "user.email=replay@example.invalid",
        "commit",
        "-qm",
        "Base",
    )
    if task == "Review":
        git(d, "apply", str(case / "answers/wrong-one-name.patch"))


def codex(prompt, d, deadline=180, sandbox="workspace-write"):
    env = {k: os.environ[k] for k in ("HOME", "PATH", "LANG") if k in os.environ}
    cmd = [
        "codex",
        "exec",
        "--ignore-user-config",
        "--no-read-memories",
        "--no-subagents",
        "--ephemeral",
        "--web-search",
        "disabled",
        "--skip-git-repo-check",
        "--json",
        "--sandbox",
        sandbox,
        "--model",
        "gpt-6.3-astra",
        "--effort",
        "low",
        "-",
    ]
    if sandbox == "read-only":
        cmd[2:2] = ["--disable", "shell_tool"]
    start = time.monotonic()
    p = sp.Popen(
        cmd,
        cwd=d,
        env=env,
        stdin=sp.PIPE,
        stdout=sp.PIPE,
        stderr=sp.PIPE,
        start_new_session=True,
    )
    try:
        out, err = p.communicate(prompt.encode(), timeout=deadline)
    except sp.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        out, err = p.communicate()
    elapsed = round(time.monotonic() - start, 2)
    events = [json.loads(line) for line in out.splitlines() if line.startswith(b"{")]
    return events, {"seconds": elapsed, "rc": p.returncode}, err


def run(job):
    task, rep, arm = job
    id = secrets.token_hex(4)
    root = dest / id
    d = root / "src"
    snapshot(task, d)
    prompt = "\n".join(filter(None, [common, arms[arm], goals[task]]))
    (root / "start").write_text(json.dumps([task, rep, arm, time.time()]))
    events, row, err = codex(prompt, d)
    (root / "private").write_text(json.dumps(events))
    (root / "error").write_bytes(err)
    items = [e["item"] for e in events if e["type"] == "item.completed"]
    tools = [i for i in items if i["type"] in ("command_execution", "file_change")]
    usage = [e["usage"] for e in events if e["type"] == "turn.completed"]
    row.update(
        id=id,
        task=task,
        rep=rep,
        arm=arm,
        tools=len(tools),
        errors=sum(
            i.get("exit_code", 0) != 0 or i.get("status") == "failed" for i in tools
        ),
        usage=usage,
        complete=bool(usage and any(i["type"] == "agent_message" for i in items)),
        memo=(d / "SCOUT.md").exists(),
    )
    (root / "result").write_text(json.dumps(row))
    (root / "patch").write_bytes(
        git(
            d,
            "diff",
            "--",
            "scripts/project-skills.mjs",
            "src/worker.mjs",
            "scripts/serve.mjs",
        )
    )
    print(id, "delivered" if row["complete"] else "check", flush=True)
    return row["complete"]


if __name__ == "__main__":
    dest = Path(sys.argv[1]).resolve()
    dest.mkdir(mode=0o700)
    rng = random.Random(62607)
    jobs = []
    for rep in [1, 2]:
        for task in ("Skill", "API"):
            block = list(arms)
            rng.shuffle(block)
            jobs.extend((task, rep, a) for a in block)
    if not run(jobs[0]):
        sys.exit(1)
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        list(pool.map(run, jobs[1:]))
