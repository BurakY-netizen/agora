import collections
import json
import os
from pathlib import Path
import shutil
import subprocess
import threading

from workspace import StudioError
from version import VERSION


def executable():
    installed = shutil.which("codex.exe" if os.name == "nt" else "codex")
    if installed:
        return installed
    for bundle in ("ChatGPT", "Codex"):
        resources = Path("/Applications") / (bundle + ".app") / "Contents/Resources"
        for path in (resources / "codex-cli/CodexCLI.app/Contents/MacOS/codex", resources / "codex"):
            if path.is_file():
                return str(path)
    # npm's Windows shim wraps the official native binary.
    if os.name == "nt":
        shim = shutil.which("codex.cmd")
        if shim:
            bins = list((Path(shim).parent / "node_modules/@openai/codex").glob("**/codex/codex.exe"))
            if bins:
                return str(bins[0])
    return None


def environment():
    env = os.environ.copy()
    for name in ("OPENAI_API_KEY", "CODEX_API_KEY", "OPENAI_BASE_URL"):
        env.pop(name, None)
    return env


def status():
    binary = executable()
    if not binary:
        return "unavailable"
    try:
        p = subprocess.run([binary, "login", "status"], capture_output=True,
                           env=environment(), timeout=8)
        result = (p.stdout + p.stderr).decode(errors="replace").lower()
        if p.returncode == 0 and "chatgpt" in result:
            return "connected"
        if "not logged in" in result or "not signed in" in result:
            return "signedOut"
        return "accountType" if p.returncode == 0 else "unavailable"
    except (OSError, subprocess.TimeoutExpired):
        return "unavailable"


def tokens(value):
    """Find cumulative input/output token counts in a Codex usage notification."""
    if isinstance(value, dict):
        total = value.get("total") or value.get("totalTokenUsage")
        if isinstance(total, dict):
            found = tokens(total)
            if found:
                return found
        keys = {k.lower().replace("_", ""): v for k, v in value.items()}
        if "inputtokens" in keys or "outputtokens" in keys:
            return dict(input=int(keys.get("inputtokens") or 0), output=int(keys.get("outputtokens") or 0), cost=0.0)
        for v in value.values():
            found = tokens(v)
            if found:
                return found
    return None


def user_input(value):
    return [{"type": "text", "text": value}]


class Session:
    """One official stdio process per turn, resumed by its provider thread ID."""
    def __init__(self, task, message, update, log, finished):
        self.task, self.message = task, message
        self.update, self.log, self.finished = update, log, finished
        self.lock = threading.RLock()
        self.calls, self.pending = {}, {}
        self.seq = 0
        self.process = None
        self.turn = None
        self.stopped = False
        self.terminal = None
        self.errors = collections.deque(maxlen=5)
        self.usage = {}

    def emit(self, payload):
        with self.lock:
            if not self.process or self.process.poll() is not None:
                raise StudioError("interrupted")
            self.process.stdin.write(json.dumps(payload, ensure_ascii=True) + "\n")
            self.process.stdin.flush()

    def call(self, method, params):
        with self.lock:
            self.seq += 1
            self.calls[self.seq] = method
            self.emit({"id": self.seq, "method": method, "params": params})

    def stop(self):
        with self.lock:
            self.stopped = True
            if self.process and self.process.poll() is None:
                if self.turn:
                    self.call("turn/interrupt", {"threadId": self.task["thread"], "turnId": self.turn})
                    threading.Timer(3, self.close).start()
                else:
                    self.close()

    def close(self):
        with self.lock:
            if self.process and self.process.poll() is None:
                self.process.terminate()

    def steer(self, text):
        if not self.turn or self.pending:
            raise StudioError("busy")
        self.call("turn/steer", {"threadId": self.task["thread"], "expectedTurnId": self.turn,
                                 "input": user_input(text)})

    def publish_requests(self):
        self.update(status="waiting" if self.pending else "running", requests=list(self.pending.values()))

    def answer(self, key, allow, answers):
        with self.lock:
            request = self.pending.get(key)
            if not request:
                raise StudioError("expired")
            kind, params = request["kind"], request["params"]
            if kind == "item/tool/requestUserInput":
                if any(not str(answers.get(q["id"], "")).strip() for q in params["questions"]):
                    raise StudioError("empty")
                result = {"answers": {q["id"]: {"answers": [str(answers[q["id"]])]}
                                      for q in params["questions"]}}
            elif kind == "item/permissions/requestApproval":
                result = {"permissions": params["permissions"] if allow else {}, "scope": "turn"}
            else:
                result = {"decision": "accept" if allow else "decline"}
            self.emit({"id": request["id"], "result": result})
            del self.pending[key]
            self.publish_requests()

    def run(self):
        binary = executable()
        try:
            if not binary:
                raise StudioError("unavailable")
            with self.lock:
                if self.stopped:
                    return
                self.process = subprocess.Popen([binary, "-c", 'forced_login_method="chatgpt"',
                    "-c", 'model_provider="openai"', "app-server", "--listen", "stdio://"],
                    cwd=self.task["folder"], env=environment(), stdin=subprocess.PIPE,
                    stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8",
                    errors="replace", bufsize=1)
            def drain():
                for line in self.process.stderr:
                    self.errors.append(line.strip()[:900])
            threading.Thread(target=drain, daemon=True).start()
            self.call("initialize", {"clientInfo": {"name": "agora", "title": "Agora", "version": VERSION}})
            for line in self.process.stdout:
                self.receive(json.loads(line))
                if self.terminal:
                    break
            if not self.terminal and not self.stopped:
                raise StudioError("sessionEnded", "\n".join(self.errors)[-1700:])
        except Exception as error:
            if not self.stopped:
                self.log("error", str(error))
            self.terminal = "failed"
        finally:
            self.close()
            if self.process:
                try:
                    self.process.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    self.process.kill()
                    self.process.wait()
            self.finished("stopped" if self.stopped else self.terminal or "interrupted")

    def receive(self, packet):
        method, params = packet.get("method"), packet.get("params", {})
        if not method:
            action = self.calls.pop(packet.get("id"), None)
            if "error" in packet:
                error = packet["error"].get("message", "Codex")
                if action in ("turn/steer", "turn/interrupt"):
                    self.log("error", error)
                    return
                raise StudioError("providerError", error)
            result = packet.get("result", {})
            if action == "initialize":
                self.emit({"method": "initialized"})
                self.call("account/read", {"refreshToken": False})
            elif action == "account/read":
                if (result.get("account") or {}).get("type") != "chatgpt":
                    raise StudioError("signedOut")
                opts = {"cwd": self.task["folder"], "modelProvider": "openai",
                        "sandbox": "workspace-write", "approvalPolicy": "on-request",
                        "approvalsReviewer": "user"}
                if self.task.get("model"):
                    opts["model"] = self.task["model"]
                if self.task.get("thread"):
                    self.call("thread/resume", dict(opts, threadId=self.task["thread"]))
                else:
                    self.call("thread/start", opts)
            elif action in ("thread/start", "thread/resume"):
                thread = result["thread"]["id"]
                self.update(thread=thread)
                self.call("turn/start", {"threadId": thread, "input": user_input(self.message)})
            elif action == "turn/start":
                self.turn = result["turn"]["id"]
            return
        if "id" in packet:
            if method in ("item/commandExecution/requestApproval", "item/fileChange/requestApproval",
                          "item/permissions/requestApproval", "item/tool/requestUserInput"):
                with self.lock:
                    key = str(packet["id"])
                    self.pending[key] = dict(id=packet["id"], key=key, kind=method, params=params)
                    self.publish_requests()
            else:
                self.emit({"id": packet["id"], "error": {"code": -32601, "message": "Unsupported request"}})
                self.log("error", method)
            return
        if method == "serverRequest/resolved":
            with self.lock:
                if self.pending.pop(str(params.get("requestId")), None):
                    self.publish_requests()
        if method and "tokenusage" in method.lower().replace("_", ""):
            found = tokens(params)
            if found:
                self.usage = found
        if method == "turn/started":
            self.turn = params["turn"]["id"]
            self.update(status="running")
        if method in ("item/started", "item/completed"):
            item = params["item"]
            if item["type"] == "agentMessage" and method == "item/completed":
                self.log("agent", item.get("text", ""))
            if item["type"] == "fileChange":
                self.update(activity=", ".join(c["path"] for c in item.get("changes", []) if "path" in c))
        if method == "turn/completed":
            turn = params["turn"]
            self.terminal = {"completed": "ready", "interrupted": "stopped"}.get(turn["status"], "failed")
            if turn.get("error"):
                self.log("error", turn["error"].get("message", "Codex"))

