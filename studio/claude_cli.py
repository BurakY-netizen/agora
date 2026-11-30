"""Local bridge to the user's unmodified Claude Code CLI."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import threading
import uuid
from workspace import StudioError

SAFE_TOOLS = ("Read", "Glob", "Grep", "LS", "Edit", "MultiEdit", "Write", "NotebookEdit", "TodoWrite", "WebSearch", "WebFetch",
              "Bash(ls:*)", "Bash(cat:*)", "Bash(head:*)", "Bash(tail:*)", "Bash(wc:*)", "Bash(find:*)", "Bash(grep:*)",
              "Bash(pwd)", "Bash(tree:*)", "Bash(git status:*)", "Bash(git diff:*)", "Bash(git log:*)", "Bash(git show:*)")


def binary():
    found = shutil.which("claude.exe" if os.name == "nt" else "claude")
    if found:
        return found
    name = "claude.exe" if os.name == "nt" else "claude"
    for folder in (Path.home() / ".local/bin", Path("/opt/homebrew/bin"), Path("/usr/local/bin")):
        if (folder / name).is_file():
            return str(folder / name)
    return None


def status(cwd=None):
    tool = binary()
    if not tool:
        return "unavailable"
    try:
        result = subprocess.run([tool, "auth", "status"], cwd=cwd, capture_output=True, timeout=8)
        account = json.loads(result.stdout)
        if not account.get("loggedIn"):
            return "signedOut"
        return "connected" if account.get("authMethod") == "claude.ai" else "accountType"
    except (ValueError, OSError, subprocess.TimeoutExpired):
        return "unavailable"


class Session:
    def __init__(self, task, message, update, log, finished):
        self.task, self.message, self.update = task, message, update
        self.log, self.finished = log, finished
        self.lock = threading.RLock()
        self.pending = {}
        self.process = None
        self.stopped = False
        self.last_text = ""
        self.usage = {}

    def send(self, data):
        with self.lock:
            if not self.process or self.process.poll() is not None:
                raise StudioError("interrupted")
            self.process.stdin.write(json.dumps(data) + "\n")
            self.process.stdin.flush()

    def steer(self, text):
        self.send({"type": "user", "message": {"role": "user", "content": text},
                   "parent_tool_use_id": None, "session_id": self.task.get("thread") or ""})

    def stop(self):
        with self.lock:
            self.stopped = True
            if self.process and self.process.poll() is None:
                self.process.terminate()

    def publish(self):
        self.update(status="waiting" if self.pending else "running", requests=list(self.pending.values()))

    def answer(self, key, allow, answers):
        with self.lock:
            record = self.pending.get(key)
            if not record:
                raise StudioError("expired")
            data = dict(record["params"]["input"])
            if record["kind"].endswith("UserInput"):
                if any(not str(answers.get(q["id"], "")).strip() for q in record["params"]["questions"]):
                    raise StudioError("empty")
                data["answers"] = {q["question"]: answers[q["id"]] for q in record["params"]["questions"]}
            response = {"behavior": "allow", "updatedInput": data} if allow else {
                "behavior": "deny", "message": "Declined by the user."}
            self.send({"type": "control_response", "response": {
                "subtype": "success", "request_id": key, "response": response}})
            del self.pending[key]
            self.publish()

    def request(self, packet):
        req, key = packet["request"], packet["request_id"]
        if req["subtype"] != "can_use_tool":
            self.send({"type": "control_response", "response": {"subtype": "error",
                       "request_id": key, "error": "Unsupported request"}})
            return
        tool, data = req["tool_name"], req["input"]
        params = {"reason": req.get("description") or tool, "input": data, "tool": tool}
        kind = "claude/approval"
        if tool == "AskUserQuestion":
            kind = "claude/requestUserInput"
            params["questions"] = [dict(q, id=str(index)) for index, q in enumerate(data["questions"])]
        with self.lock:
            self.pending[key] = dict(id=key, key=key, kind=kind, params=params)
            self.publish()

    def run(self):
        outcome = "failed"
        try:
            folder = self.task["folder"]
            account = status(folder)
            if account != "connected":
                raise StudioError("claude_" + account)
            args = [binary(), "-p", "--input-format", "stream-json", "--output-format", "stream-json",
                    "--verbose", "--permission-mode", "acceptEdits", "--permission-prompt-tool", "stdio",
                    # Each task runs in its own copy of the project, so reading and editing there is safe.
                    # Anything else (installing, network commands, other shell commands) still asks the owner.
                    "--allowedTools", ",".join(SAFE_TOOLS)]
            if self.task.get("model"):
                args += ["--model", self.task["model"]]
            if self.task.get("thread"):
                args += ["--resume", self.task["thread"]]
            with self.lock:
                if self.stopped:
                    return
                self.process = subprocess.Popen(args, cwd=folder, stdin=subprocess.PIPE,
                    stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8",
                    errors="replace", bufsize=1)
            diagnostic = []
            def drain():
                for line in self.process.stderr:
                    diagnostic[:] = [line.strip()[:1200]]
            threading.Thread(target=drain, daemon=True).start()
            self.send({"type": "control_request", "request_id": uuid.uuid4().hex,
                       "request": {"subtype": "initialize", "hooks": {}}})
            self.steer(self.message)
            for line in self.process.stdout:
                p = json.loads(line)
                kind = p.get("type")
                if kind == "system" and p.get("subtype") == "init":
                    self.update(thread=p["session_id"], status="running")
                elif kind == "control_request":
                    self.request(p)
                elif kind == "control_cancel_request":
                    with self.lock:
                        self.pending.pop(p.get("request_id"), None)
                        self.publish()
                elif kind == "assistant":
                    for block in p.get("message", {}).get("content", []):
                        if block["type"] == "text":
                            self.last_text = block["text"]
                            self.log("agent", self.last_text)
                        if block["type"] == "tool_use" and block.get("name") in ("Write", "Edit"):
                            self.update(activity=block.get("input", {}).get("file_path", ""))
                elif kind == "result":
                    used = p.get("usage") or {}
                    self.usage = dict(input=sum(int(used.get(k) or 0) for k in ("input_tokens", "cache_read_input_tokens", "cache_creation_input_tokens")),
                                      output=int(used.get("output_tokens") or 0), cost=float(p.get("total_cost_usd") or 0))
                    ok = p.get("subtype") == "success" and not p.get("is_error")
                    outcome = "ready" if ok else "failed"
                    text = p.get("result") or "\n".join(map(str, p.get("errors", [])))
                    if text and text != self.last_text:
                        self.log("agent" if ok else "error", text)
                    break
            else:
                if not self.stopped:
                    self.log("error", "\n".join(diagnostic) or "sessionEnded")
        except Exception as err:
            if not self.stopped:
                self.log("error", str(err))
        finally:
            if self.process and self.process.poll() is None:
                self.process.terminate()
                try:
                    self.process.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    self.process.kill()
                    self.process.wait()
            self.finished("stopped" if self.stopped else outcome)

