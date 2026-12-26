"""Loopback transport within one disposable namespace. No external network."""

import http.server
import json
import os
import socket
import subprocess
import sys
import threading
from pathlib import Path

arm, brief, goal = sys.argv[1:]
model = "pilot"


class Local(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        raw = self.rfile.read(int(self.headers["content-length"]))
        with socket.socket(socket.AF_UNIX) as s:
            s.connect("/connection")
            s.sendall(raw + b"\n")
            reply = json.loads(s.makefile("rb").readline())
        if not reply:
            self.send_error(400, "study stopped")
            return
        data = json.loads(raw)
        stream = isinstance(data, dict) and data.get("stream")
        self.send_response(200)
        self.send_header(
            "Content-Type", "text/event-stream" if stream else "application/json"
        )
        self.end_headers()
        choice = reply["choices"][0]
        if stream:
            msg = choice["message"]
            for i, call in enumerate(msg.get("tool_calls", [])):
                call["index"] = i
            for delta, reason in [(msg, None), ({}, choice["finish_reason"])]:
                chunk = dict(
                    reply,
                    object="chat.completion.chunk",
                    choices=[{"index": 0, "delta": delta, "finish_reason": reason}],
                )
                if not reason:
                    chunk.pop("usage")
                self.wfile.write(("data: " + json.dumps(chunk) + "\n\n").encode())
            self.wfile.write(b"data: [DONE]\n\n")
        else:
            self.wfile.write(json.dumps(reply).encode())


srv = http.server.HTTPServer(("127.0.0.1", 0), Local)
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = "http://127.0.0.1:" + str(srv.server_port)
d = Path("/tmp/setup")
(d / "sessions").mkdir(parents=True)
(d / "brief.md").write_text(brief)
if arm == "overmind":
    os.environ["BRIDGE"] = base
    cmd = ["/native", brief, goal]
elif arm in ("goose", "recovery"):
    os.environ.update(
        GOOSE_PROVIDER="openai",
        OPENAI_HOST=base,
        OPENAI_BASE_PATH="v1/chat/completions",
        OPENAI_API_KEY="loopback",
        GOOSE_MODEL=model,
        GOOSE_MODE="auto",
        GOOSE_DISABLE_KEYRING="1",
        XDG_CONFIG_HOME="/tmp/config",
        XDG_DATA_HOME="/tmp/data",
        XDG_STATE_HOME="/tmp/state",
    )
    cmd = [
        "/goose",
        "run",
        "--output-format",
        "stream-json",
        "--name",
        "pilot",
        "--system" if arm == "recovery" else "--instructions",
        brief if arm == "recovery" else str(d / "brief.md"),
        "--text",
        goal,
    ]
else:
    conf = {
        "baseUrl": base + "/v1",
        "api": "openai-completions",
        "apiKey": "loopback",
        "models": [
            {
                "id": model,
                "name": model,
                "reasoning": False,
                "input": ["text", "image"],
                "contextWindow": 131072,
                "maxTokens": 32000,
                "cost": {"input": 0, "output": 0, "cacheRead": 0, "cacheWrite": 0},
            }
        ],
    }
    (d / "models.json").write_text(json.dumps({"providers": {"purse": conf}}))
    (d / "settings.json").write_text('{"retry":{"enabled":false}}')
    if arm == "prime":
        os.environ.update(
            PRIME_AGENT_CODING_AGENT_DIR=str(d),
            PRIME_AGENT_DAEMON_SOCKET=str(d / "daemon.sock"),
        )
        cmd = [
            "prime-agent",
            "--no-context-files",
            "--provider",
            "purse",
            "--model",
            model,
        ]
    else:
        cmd = [
            "pi",
            "--approve",
            "--agent-dir",
            str(d),
            "--no-mcp",
            "--model",
            "purse/" + model,
        ]
    cmd += [
        "--mode",
        "json",
        "--offline",
        "--session-dir",
        str(d / "sessions"),
        "--no-skills",
        "--no-prompt-templates",
        "--no-themes",
        "--append-system-prompt",
        str(d / "brief.md"),
        "--thinking",
        "off",
        "-p",
        "--",
        goal,
    ]
sys.exit(subprocess.call(cmd))
