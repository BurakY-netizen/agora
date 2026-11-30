import copy
import fnmatch
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import threading
import time
import uuid

import claude_cli
import provider
import tempfile
import marketing
from publishing import Publishing
from ops import Operations, Overview, parse_handover, parse_verdict, REVIEW
import workspace
from workspace import StudioError


from team import Team, default_team
from library import Library
from version import VERSION


class Studio(Team, Publishing, Operations, Overview, Library):
    def __init__(self, home):
        self.home = Path(home)
        self.home.mkdir(parents=True, exist_ok=True)
        self.guard = (self.home / "studio.lock").open("a+b")
        try:
            if os.name == "nt":
                import msvcrt
                self.guard.seek(0)
                msvcrt.locking(self.guard.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(self.guard, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            raise StudioError("alreadyOpen")
        self.lock = threading.RLock()
        self.file = self.home / "studio.json"
        self.data = json.loads(self.file.read_text("utf-8")) if self.file.exists() else {
            "project": "", "tasks": {}, "lang": "tr", "reduce": False}
        self.data.setdefault("agents", default_team())
        self.data.setdefault("flows", {})
        for flow in self.data["flows"].values():
            for step in flow["stages"]:
                if step.get("kind")=="buffer":
                    step.update(kind="approval",action="buffer")
        for task in self.data["tasks"].values():
            if task["status"] in ("starting", "running", "waiting", "applying"):
                task.update(status="interrupted", activity="", requests=[])
        self.sessions = {}
        self.buffer_token = ""
        self.channels = {}
        self.approvals = {}
        self.account = provider.status()
        self.claude_account = claude_cli.status()
        self.login_process = None
        self.closing = False
        self._ops()
        self.save()
        self._pump()
        try:
            self._autoflow()  # pick up auto workflows that were waiting when Agora closed
        except Exception:
            pass

    def save(self):
        tmp = self.file.with_suffix(".tmp")
        with tmp.open("w", encoding="utf-8") as stream:
            shown = getattr(self, "_shown_project", None)
            json.dump(dict(self.data, project=shown) if shown else self.data, stream, ensure_ascii=True)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(tmp, self.file)

    def state(self):
        with self.lock:
            result = copy.deepcopy(self.data)
            result["tasks"] = [t for t in reversed(list(result["tasks"].values()))
                               if t["project"] == result["project"]]
            result["flowProjects"] = {}
            for flow in result["flows"].values():
                result["flowProjects"].setdefault(flow["project"], []).append(flow["title"])
            result["flows"] = [f for f in result["flows"].values() if f["project"] == result["project"]]
            result.pop("ops", None)
            statuses = {f["id"]: self.flowStatus(f["id"]) for f in result["flows"]}
            chats = self.data.get("chiefChats", {})
            return dict(result, version=VERSION, account=self.account, claude=self.claude_account, ops=self.opsState(),
                        flowStatus=statuses, decisions=self.decisions(statuses), chief=self.chiefId(),
                        chiefTask=chats.get(result["project"]), projects=self.projectList())

    def select(self, path):
        if not path:
            return
        try:
            root = workspace.project_root(path)
        except StudioError as err:
            raise StudioError("gitProject", err.detail) from err
        if self.home == root or root in self.home.parents:
            raise StudioError("nestedStudio")
        with self.lock:
            self.data["project"] = str(root)
            recent=self.data.get("recent",[])
            self.data["recent"] = [str(root)]+[x for x in recent if x!=str(root)][:7]
            self.save()

    def reopen(self,path):
        if path not in self.data.get("recent",[]) and not any(f["project"]==path for f in self.data["flows"].values()):
            raise StudioError("missing")
        self.select(path)

    def pick(self):
        if sys.platform == "darwin":
            p = subprocess.run(["osascript", "-e", "POSIX path of (choose folder)"], capture_output=True)
            if not p.returncode:
                self.select(p.stdout.decode().strip())
        else:
            import tkinter
            from tkinter.filedialog import askdirectory
            root = tkinter.Tk()
            root.withdraw()
            try:
                self.select(askdirectory(parent=root))
            finally:
                root.destroy()

    def example(self):
        folder = self.home / "Kıyı"
        with self.lock:
            if not folder.exists():
                template = Path(__file__).parent / "example"
                staging = self.home / ("sample-" + uuid.uuid4().hex)
                shutil.copytree(template, staging)
                workspace.git(staging, "init", "-q")
                workspace.git(staging, "add", ".")
                workspace.git(staging, "-c", "user.name=Imece", "-c",
                              "user.email=local@imece.invalid", "commit", "-qm", "First edition")
                staging.rename(folder)
            self.select(folder)

    def newProject(self, name):
        name=name.strip()
        if not name or len(name)>72 or any(c in name for c in '/\\<>:"|?*') or name.startswith(".") or name.endswith(".") or any(ord(c)<32 for c in name):
            raise StudioError("projectName")
        with self.lock:
            folder=(Path.home()/"Documents"/"Agora" if sys.platform=="darwin" and not os.environ.get("IMECE_DATA_DIR") else self.home/"Projects")/name
            if folder.exists():
                raise StudioError("projectExists")
            folder.parent.mkdir(exist_ok=True)
            with tempfile.TemporaryDirectory(dir=folder.parent) as temp:
                repo=Path(temp)/"project"
                repo.mkdir()
                workspace.git(repo,"init","-q")
                workspace.git(repo,"-c","user.name=Imece","-c","user.email=local@imece.invalid","commit","--allow-empty","-qm","New project")
                repo.rename(folder)
            self.select(folder)

    def marketing(self):
        with self.lock:
            saved=self.data.get("marketingProject")
            if saved and Path(saved).is_dir():
                self.select(saved)
                return
            name="Marketing Studio" if self.data["lang"]=="en" else "Pazarlama Ofisi"
            while (self.home/"Projects"/name).exists():
                name += " +"
            self.newProject(name)
            self.data["marketingProject"]=self.data["project"]
            self.addMarketingTeam()

    def addMarketingTeam(self):
        with self.lock:
            project=self.data["project"]
            if not project:
                raise StudioError("pickProject")
            presets=self.data.setdefault("marketingTeams",{})
            existing=presets.get(project)
            if existing in self.data["flows"]:
                return existing
            presets[project]=marketing.install(self)
            self.save()
            return presets[project]

    def addCompany(self):
        with self.lock:
            if not self.data["project"]:
                raise StudioError("pickProject")
            return marketing.install_company(self)

    def settings(self, lang=None, reduce=None, theme=None):
        with self.lock:
            if theme in ("dark", "light", "system"):
                self.data["theme"] = theme
            if lang in ("tr", "en"):
                self.data["lang"] = lang
            if isinstance(reduce, bool):
                self.data["reduce"] = reduce
            self.save()

    def renew(self):
        self.account = provider.status()
        self.claude_account = claude_cli.status()

    def login(self, engine="codex"):
        is_claude = engine == "claude"
        binary = claude_cli.binary() if is_claude else provider.executable()
        if not binary:
            raise StudioError("unavailable")
        with self.lock:
            if self.login_process and self.login_process.poll() is None:
                return
            args = [binary, "auth", "login"] if is_claude else [binary, "-c", 'forced_login_method="chatgpt"', "login"]
            self.login_process = subprocess.Popen(args,
                env=provider.environment(), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        def finish():
            self.login_process.wait()
            self.renew()
        threading.Thread(target=finish, daemon=True).start()

    def create(self, text, engine="codex", parent=None, agent=None):
        with self.lock:
            if agent and agent not in self.data["agents"]:
                raise StudioError("missing")
            return self._create(text, engine, parent, agent)

    def _create(self, text, engine, parent, agent, flow=None, step=None, context="", others=(), project=None, chat=False):
        title = text.strip()
        if not title:
            raise StudioError("empty")
        if engine not in ("codex", "claude"):
            raise StudioError("unknown")
        account = self.claude_account if engine == "claude" else self.account
        if account != "connected":
            raise StudioError(("claude_" if engine == "claude" else "") + account)
        with self.lock:
            self._check_limit(engine)
            project = project or self.data["project"]
            if not project:
                raise StudioError("pickProject")
            source = Path(project)
            key = uuid.uuid4().hex
            folder = self.home / "tasks" / key
            previous = self.find(parent) if parent else None
            if previous and parent in self.sessions:
                raise StudioError("busy")
            start_folder = Path(previous["folder"]) if previous else source
            base, branch, head = workspace.prepare(start_folder, folder)
            try:
                for other in others:
                    with tempfile.TemporaryDirectory(dir=folder.parent) as temp:
                        clone=Path(temp)/"input"
                        commit,_,_=workspace.prepare(Path(other["folder"]),clone)
                        workspace.git(folder,"fetch","--quiet","--no-tags",clone,commit)
                        try:
                            workspace.git(folder,"-c","user.name=Imece","-c","user.email=local@imece.invalid","merge","--no-ff","--no-edit",commit)
                        except StudioError as err:
                            files=workspace.git(folder,"diff","--name-only","--diff-filter=U").decode().strip()
                            raise StudioError("joinConflict",files or err.detail) from err
            except Exception:
                shutil.rmtree(folder,ignore_errors=True)
                raise
            if previous:
                branch, head = previous["branch"], previous["head"]
                if previous["status"] != "applied":
                    base = previous["base"]
            task = dict(id=key, parents=([parent] if parent else [])+[p["id"] for p in others], agent=agent, flow=flow, step=step, engine=engine, parent=parent, title=title, project=str(source), folder=str(folder), base=base,
                        head=head, branch=branch, status="starting", thread="", requests=[], activity="",
                        messages=[], created=time.time(), revision=0, chat=chat,
                        model=(self.data["agents"].get(agent) or {}).get("model", "") if agent else "")
            self.data["tasks"][key] = task
            if agent and self.data["agents"][agent].get("reviewer") and not chat:
                task["sources"] = [[p["id"], p["revision"]] for p in ([previous] if previous else []) + list(others)]
            prompt = self.build_prompt(agent, title, context, chat=chat) if agent else self._ops()["rules"] + "\n\n" + title
            self.start(task, title, prompt)
            return key

    def find(self, key):
        task = self.data["tasks"].get(key)
        if not task or task["project"] != self.data["project"]:
            raise StudioError("missing")
        return task

    def start(self, task, text, prompt=None):
        with self.lock:
            if not self._queue_or_start(task, text, prompt):
                return
            self._launch(task, text, prompt)

    def _launch(self, task, text, prompt=None, logged=False):
        key = task["id"]
        started = time.time()
        def update(**kw):
            with self.lock:
                task.update(kw)
                self.save()
        def log(role, value):
            with self.lock:
                task["messages"].append(dict(role=role, text=value, time=time.time()))
                self.save()
        def finished(state):
            with self.lock:
                session = self.sessions.pop(key, None)
                final = next((m["text"] for m in reversed(task["messages"]) if m["role"] == "agent"), "")
                if state == "ready":
                    task["handover"] = parse_handover(final)
                    task["missing"] = self._missing_files(task)
                    if task.get("agent") and not task.get("chat") and self.data["agents"].get(task["agent"], {}).get("reviewer"):
                        task["verdict"] = parse_verdict(final) or "missing"
                        if task["verdict"] != "pass":
                            state = "rejected"
                    self._remember(task)
                update(status=state, requests=[], activity="", revision=task["revision"] + 1)
                self._record(task, started, getattr(session, "usage", {}) or {})
                self.save()
            if not self.closing:
                self._pump()
                try:
                    self._autoflow()
                except Exception:
                    pass
        update(status="starting", requests=[], activity="")
        if not logged:
            log("user", text)
        engine = claude_cli if task.get("engine") == "claude" else provider
        session = engine.Session(task, prompt or text, update, log, finished)
        self.sessions[key] = session
        threading.Thread(target=session.run, daemon=True).start()

    def message(self, key, text):
        text = text.strip()
        if not text:
            raise StudioError("empty")
        with self.lock:
            task = self.find(key)
            session = self.sessions.get(key)
            if not session:
                if task["status"] == "applied":
                    raise StudioError("applied")
                if task["status"] == "queued":
                    raise StudioError("busy")
                self._check_limit(task.get("engine", "codex"))
                if task.get("sources") is not None:
                    task["sources"] = [[k, self.data["tasks"][k]["revision"]] for k, _ in task["sources"] if k in self.data["tasks"]]
                    task.pop("verdict", None)
                reminder = [text] if task.get("chat") else [text, "Yanıtını yine ## Teslim bloğuyla bitir."]
                if task.get("agent") and not task.get("chat") and self.data["agents"].get(task["agent"], {}).get("reviewer"):
                    reminder.append(REVIEW)
                self.start(task, text, "\n\n".join(reminder))
                return
        session.steer(text)
        with self.lock:
            task["messages"].append(dict(role="user", text=text, time=time.time()))
            self.save()

    def stop(self, key):
        self.find(key)
        session = self.sessions.get(key)
        if session:
            session.stop()

    def answer(self, key, request, allow=False, answers=None):
        self.find(key)
        session = self.sessions.get(key)
        if not session:
            raise StudioError("expired")
        session.answer(request, allow is True, answers or {})

    def _missing_files(self, task):
        """Patterns the workflow step expects (for example *.mp4) that no changed file matches."""
        plan = self.data["flows"].get(task.get("flow") or "")
        if not plan or task.get("step") is None or task["step"] >= len(plan["stages"]):
            return []
        patterns = [p.strip() for p in plan["stages"][task["step"]].get("expects", "").split(",") if p.strip()]
        if not patterns:
            return []
        try:
            paths, _ = workspace.changes(task)
        except Exception:
            paths = []
        names = [(p, p.rsplit("/", 1)[-1]) for p in paths]
        return [pat for pat in patterns if not any(fnmatch.fnmatch(full, pat) or fnmatch.fnmatch(base, pat) for full, base in names)]

    MEDIA = {".png": "image", ".jpg": "image", ".jpeg": "image", ".gif": "image", ".webp": "image", ".svg": "image",
             ".mp4": "video", ".webm": "video", ".mov": "video", ".md": "text", ".txt": "text", ".html": "web"}

    def deliverables(self, key):
        """Changed files of a finished task with a short text excerpt, for the Outputs covers."""
        task = self.find(key)
        try:
            paths, _ = workspace.changes(task)
        except StudioError:
            paths = []
        out = []
        for rel in paths[:40]:
            file = Path(task["folder"]) / rel
            if not file.is_file():
                continue
            kind = self.MEDIA.get(file.suffix.lower(), "other")
            item = dict(path=rel, kind=kind, size=file.stat().st_size)
            if kind == "text":
                item["excerpt"] = file.read_text("utf-8", errors="replace")[:600]
            out.append(item)
        # Files the agent named in its handover come first: later steps also carry earlier steps' files.
        named = ((task.get("handover") or {}).get("files") or "")
        order = {"video": 0, "image": 1, "web": 2, "text": 3, "other": 4}
        return sorted(out, key=lambda x: (x["path"].rsplit("/", 1)[-1] not in named, order[x["kind"]]))

    def media_file(self, key, rel):
        task = self.data["tasks"].get(key)
        if not task:
            return None
        root = Path(task["folder"]).resolve()
        file = (root / rel).resolve()
        if root not in file.parents or not file.is_file() or self.MEDIA.get(file.suffix.lower()) not in ("image", "video"):
            return None
        if any(part.startswith(".") for part in file.relative_to(root).parts):
            return None
        return file

    def diff(self, key):
        task = self.find(key)
        paths, patch = workspace.changes(task)
        return dict(files=paths, digest=hashlib.sha256(patch).hexdigest(), patch=patch[:250000].decode("utf-8", "replace"),
                    truncated=len(patch) > 250000)

    def apply(self, key, expected=None):
        with self.lock:
            task = self.find(key)
            if key in self.sessions or task["status"] == "applied":
                raise StudioError("busy")
            original = task["status"]
            task["status"] = "applying"
            self.save()
            try:
                workspace.apply(task, expected)
                task["status"] = "applied"
            except Exception:
                task["status"] = original
                raise
            finally:
                self.save()

    def shutdown(self):
        self.closing = True
        for session in list(self.sessions.values()):
            session.stop()
        if self.login_process and self.login_process.poll() is None:
            self.login_process.terminate()

