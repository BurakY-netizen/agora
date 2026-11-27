"""Operations layer: team import, agent memory, handovers, independent review,
parallel-task limit with a queue, usage tracking, daily caps and schedules."""
import datetime
import json
import re
import threading
import time
import uuid
from pathlib import Path

from workspace import StudioError

DEFAULT_RULES = (
    "Ofis kuralları:\n"
    "* Para harcama, ücretli hizmete üye olma, hesap açma. Bunlar için önce kullanıcıya sor.\n"
    "* Hiçbir şeyi yayınlama, e-posta veya mesaj gönderme. Taslak hazırla, onayı kullanıcı verir.\n"
    "* Şifre, API anahtarı veya kişisel veri isteme ve dosyaya yazma.\n"
    "* Emin olmadığın bilgiyi uydurma. Bilmiyorsan bilmiyorum de.\n"
    "* Proje klasöründe CLAUDE.md veya AGENTS.md varsa işe başlamadan önce oku ve uy."
)

HANDOVER = (
    "İşin sonunda yanıtını şu teslim bloğuyla bitir (başlıklar aynen kalsın):\n"
    "## Teslim\n"
    "Durum: Tamam | Kısmen | Takıldı\n"
    "Dosyalar: değiştirdiğin veya oluşturduğun dosyalar\n"
    "Nasıl kontrol ettim: kanıtın (test, ekran, kaynak)\n"
    "Açık sorular: varsa kullanıcının vermesi gereken kararlar\n"
    "Öğrendiklerim: bir sonraki işte işine yarayacak kalıcı bir ders (yoksa boş bırak)"
)

REVIEW = (
    "Bu adımda bağımsız kontrolcüsün. Önceki adımların teslimini brief ile karşılaştır. "
    "Dosyaları düzeltme, sadece kanıtla raporla. Teslim bloğundan sonra en son satıra "
    "tek başına ya 'KARAR: GEÇTİ' ya da 'KARAR: KALDI' yaz."
)

STATUS_WORDS = {"tamam": "done", "kısmen": "partial", "kismen": "partial", "takıldı": "blocked", "takildi": "blocked"}
FIELD_KEYS = (("durum", "status"), ("dosyalar", "files"), ("nasıl kontrol ettim", "checked"),
              ("nasil kontrol ettim", "checked"), ("açık sorular", "questions"), ("acik sorular", "questions"),
              ("öğrendiklerim", "learned"), ("ogrendiklerim", "learned"))
NAMES = {"chief-of-staff": "Chief of Staff", "strategy": "Strategy", "research": "Research", "product": "Product",
         "engineer": "Engineer", "dilci": "Dilci", "tasarimci": "Tasarımcı", "marketing": "Marketing",
         "finance": "Finance", "kontrolcu": "Kontrolcü", "okur": "Okur"}
ROLES = {"chief-of-staff": "Ekip yöneticisi", "strategy": "Strateji", "research": "Araştırma", "product": "Ürün",
         "engineer": "Yazılım", "dilci": "Türkçe editör", "tasarimci": "Tasarım", "marketing": "Büyüme ve içerik",
         "finance": "Bütçe ve uyum", "kontrolcu": "Bağımsız kontrol", "okur": "Test okurları"}
MEMORY_LIMIT = 6000
CONTEXT_LIMIT = 12000


def parse_handover(text):
    """Read the '## Teslim' block at the end of an agent's final message."""
    if not text:
        return None
    match = None
    for m in re.finditer(r"^#{1,4}\s*Teslim\s*$", text, flags=re.M | re.I):
        match = m
    if not match:
        return None
    result = {}
    for line in text[match.end():].splitlines():
        clean = line.strip().lstrip("*-• ").strip()
        if ":" not in clean:
            continue
        label, value = clean.split(":", 1)
        label = label.strip().strip("*").strip().lower()
        for word, key in FIELD_KEYS:
            if label == word:
                result[key] = value.strip().strip("*").strip()
    if "status" in result:
        word = result["status"].split()[0].strip(".,|").lower() if result["status"] else ""
        result["status"] = STATUS_WORDS.get(word, "unknown")
    return result or None


def parse_verdict(text):
    if not text:
        return None
    found = re.findall(r"KARAR\s*:\s*(GEÇTİ|GECTI|KALDI)", text, flags=re.I)
    if not found:
        return None
    return "pass" if found[-1].upper().replace("Ç", "C").replace("İ", "I") == "GECTI" else "fail"


def frontmatter(text):
    meta, body = {}, text
    if text.startswith("---"):
        end = text.find("\n---", 3)
        if end > 0:
            for line in text[3:end].splitlines():
                if ":" in line:
                    k, v = line.split(":", 1)
                    meta[k.strip().lower()] = v.strip().strip('"').strip("'")
            body = text[end + 4:].lstrip("\n")
    return meta, body


class Operations:
    # ----- settings -------------------------------------------------------
    def _ops(self):
        ops = self.data.setdefault("ops", {})
        ops.setdefault("maxParallel", 2)
        ops.setdefault("dailyLimit", {"codex": 0, "claude": 0})
        ops.setdefault("rules", DEFAULT_RULES)
        ops.setdefault("bufferMode", "draft")
        ops.setdefault("schedules", {})
        ops.setdefault("usage", [])
        ops.setdefault("queue", [])
        return ops

    def operations(self, maxParallel=None, dailyLimit=None, rules=None, bufferMode=None):
        with self.lock:
            ops = self._ops()
            if maxParallel is not None:
                if type(maxParallel) is not int or not 1 <= maxParallel <= 6:
                    raise StudioError("invalidSetting")
                ops["maxParallel"] = maxParallel
            if dailyLimit is not None:
                if not isinstance(dailyLimit, dict) or any(k not in ("codex", "claude") or type(v) is not int or not 0 <= v <= 500 for k, v in dailyLimit.items()):
                    raise StudioError("invalidSetting")
                ops["dailyLimit"].update(dailyLimit)
            if rules is not None:
                if not isinstance(rules, str) or len(rules) > 8000:
                    raise StudioError("invalidSetting")
                ops["rules"] = rules.strip()
            if bufferMode is not None:
                if bufferMode not in ("draft", "scheduled"):
                    raise StudioError("invalidSetting")
                ops["bufferMode"] = bufferMode
            self.save()
            self._pump()
            return self.opsState()

    def opsState(self):
        with self.lock:
            ops = self._ops()
            return dict(maxParallel=ops["maxParallel"], dailyLimit=dict(ops["dailyLimit"]), rules=ops["rules"],
                        bufferMode=ops["bufferMode"], schedules=list(ops["schedules"].values()),
                        usage=self.usageSummary(), queue=list(ops["queue"]), running=len(self.sessions))

    # ----- agent prompts, memory and team import --------------------------
    def _memory_file(self, agent):
        return self.home / "memory" / (re.sub(r"[^a-z0-9_-]", "_", agent.lower()) + ".md")

    def agentMemory(self, agent):
        with self.lock:
            if agent not in self.data["agents"]:
                raise StudioError("missing")
            file = self._memory_file(agent)
            return file.read_text("utf-8") if file.is_file() else ""

    def clearMemory(self, agent):
        with self.lock:
            if agent not in self.data["agents"]:
                raise StudioError("missing")
            file = self._memory_file(agent)
            if file.is_file():
                file.unlink()

    def _remember(self, task):
        lesson = (task.get("handover") or {}).get("learned", "").strip()
        if not task.get("agent") or not lesson or lesson in ("-", "—", "yok", "Yok"):
            return
        file = self._memory_file(task["agent"])
        file.parent.mkdir(parents=True, exist_ok=True)
        old = file.read_text("utf-8") if file.is_file() else ""
        line = "* " + datetime.date.today().isoformat() + " · " + task["title"][:80] + ": " + lesson[:500]
        text = (old + "\n" + line).strip()
        if len(text) > MEMORY_LIMIT:  # keep the newest lessons
            text = "\n".join(text.splitlines()[-40:])
        file.write_text(text + "\n", "utf-8")

    def build_prompt(self, agent_key, title, context=""):
        person = self.data["agents"][agent_key]
        suffix = "_en" if self.data["lang"] == "en" else ""
        parts = [self._ops()["rules"]]
        intro = "\n".join(filter(None, (
            "Sen " + person["name"] + ". Rolün: " + (person.get("role" + suffix) or person.get("role", "")),
            person.get("duty" + suffix) or person.get("duty", ""),
            person.get("description" + suffix) or person.get("description", ""))))
        parts.append(intro)
        if person.get("instructions"):
            parts.append("Rol talimatların:\n" + person["instructions"][:20000])
        if person.get("memoryPath"):
            parts.append("Kalıcı hafızan projede şu dosyada: " + person["memoryPath"] +
                         ". İşe başlamadan oku. İş bitince öğrendiğin kalıcı dersi bu dosyaya kısa bir madde olarak ekle.")
        memory = self._memory_file(agent_key)
        if memory.is_file():
            parts.append("Önceki işlerinden notların:\n" + memory.read_text("utf-8")[-MEMORY_LIMIT:])
        if person.get("reviewer"):
            parts.append(REVIEW)
        parts.append(HANDOVER)
        if context:
            parts.append("Önceki adımlardan gelenler:\n" + context)
        parts.append("Görev:\n" + title)
        return "\n\n".join(p for p in parts if p)

    def importTeam(self, folder="agents"):
        """Turn every role file in <project>/<folder>/*.md into an Agora agent."""
        with self.lock:
            project = self.data["project"]
            if not project:
                raise StudioError("pickProject")
            root = Path(project)
            source = (root / folder).resolve()
            if root.resolve() not in source.parents and source != root.resolve() or not source.is_dir():
                raise StudioError("noAgentsFolder")
            files = sorted(p for p in source.glob("*.md") if p.is_file() and p.stat().st_size < 200000)
            if not files:
                raise StudioError("noAgentsFolder")
            imported = []
            for i, file in enumerate(files):
                text = file.read_text("utf-8", errors="replace")
                meta, body = frontmatter(text)
                slug = re.sub(r"[^a-z0-9_-]", "-", file.stem.lower())
                heading = re.search(r"^#\s+(.+)$", body, flags=re.M)
                name = (re.sub(r"\s*\(.*?\)", "", heading.group(1)) if heading else
                        NAMES.get(slug) or (meta.get("name") or file.stem).replace("-", " ").title()).strip()[:60]
                role = (meta.get("description") or "").strip()
                short = ROLES.get(slug) or (role.split(". ")[0][:140] if role else name)
                model = (meta.get("model") or "").lower()
                key = "team-" + slug
                existing = self.data["agents"].get(key, {})
                memory = ".claude/agent-memory/" + slug + "/MEMORY.md"
                entry = dict(existing, id=key, name=name, avatar=existing.get("avatar", (i + 6) % 18),
                             role=short, role_en=short, duty=role, duty_en=role,
                             description=existing.get("description", ""), description_en=existing.get("description_en", ""),
                             engine=existing.get("engine", "claude" if model in ("opus", "sonnet", "haiku") else "codex"),
                             instructions=body, source=str(file.relative_to(root)), project=project,
                             memoryPath=memory if (root / memory).is_file() else "",
                             reviewer=existing.get("reviewer", slug in ("kontrolcu", "kontrolcü", "reviewer")),
                             department=existing.get("department", self._department(slug)))
                self.data["agents"][key] = entry
                imported.append(key)
            self.data.setdefault("teamProjects", {})[project] = True
            self.save()
            return imported

    @staticmethod
    def _department(slug):
        return {"research": "research", "strategy": "research", "product": "design", "tasarimci": "design",
                "engineer": "engineering", "marketing": "growth", "dilci": "growth", "okur": "quality",
                "kontrolcu": "quality", "finance": "quality", "chief-of-staff": "coordination"}.get(slug, "unassigned")

    # ----- parallel limit and queue ----------------------------------------
    def _queue_or_start(self, task, text, prompt):
        ops = self._ops()
        if len(self.sessions) >= ops["maxParallel"]:
            ops["queue"].append(dict(id=task["id"], text=text, prompt=prompt))
            task.update(status="queued", activity="")
            task["messages"].append(dict(role="user", text=text, time=time.time()))
            self.save()
            return False
        return True

    def _pump(self):
        with self.lock:
            ops = self._ops()
            while ops["queue"] and len(self.sessions) < ops["maxParallel"]:
                item = ops["queue"].pop(0)
                task = self.data["tasks"].get(item["id"])
                if not task or task["status"] != "queued":
                    continue
                self.save()
                self._launch(task, item["text"], item["prompt"], logged=True)

    def dequeue(self, key):
        with self.lock:
            ops = self._ops()
            task = self.data["tasks"].get(key)
            if not task or task["status"] != "queued":
                raise StudioError("missing")
            ops["queue"] = [q for q in ops["queue"] if q["id"] != key]
            task["status"] = "stopped"
            self.save()

    # ----- usage -------------------------------------------------------------
    def _check_limit(self, engine):
        limit = self._ops()["dailyLimit"].get(engine, 0)
        if limit and self._runs_today(engine) >= limit:
            raise StudioError("dailyLimit", engine + " · " + str(limit))

    def _runs_today(self, engine):
        today = datetime.date.today().isoformat()
        return sum(1 for u in self._ops()["usage"] if u["engine"] == engine and u["day"] == today)

    def _record(self, task, started, usage):
        ops = self._ops()
        ops["usage"].append(dict(task=task["id"], engine=task.get("engine", "codex"), agent=task.get("agent"),
                                 day=datetime.date.fromtimestamp(started).isoformat(),
                                 seconds=round(time.time() - started), status=task["status"],
                                 input=usage.get("input", 0), output=usage.get("output", 0),
                                 cost=round(usage.get("cost", 0.0), 4)))
        if len(ops["usage"]) > 3000:
            del ops["usage"][:-3000]

    def usageSummary(self):
        ops = self._ops()
        today = datetime.date.today()
        week = {(today - datetime.timedelta(days=i)).isoformat() for i in range(7)}
        out = {}
        for span, days in (("today", {today.isoformat()}), ("week", week)):
            rows = [u for u in ops["usage"] if u["day"] in days]
            out[span] = {engine: dict(runs=sum(1 for u in rows if u["engine"] == engine),
                                      minutes=round(sum(u["seconds"] for u in rows if u["engine"] == engine) / 60, 1),
                                      tokens=sum(u["input"] + u["output"] for u in rows if u["engine"] == engine),
                                      cost=round(sum(u["cost"] for u in rows if u["engine"] == engine), 2))
                         for engine in ("codex", "claude")}
        agents = {}
        for u in ops["usage"]:
            if u["day"] in week and u.get("agent"):
                agents[u["agent"]] = agents.get(u["agent"], 0) + 1
        out["agents"] = agents
        return out

    # ----- schedules ---------------------------------------------------------
    def schedule(self, title, agent, at, days, engine=None, key=None, active=True):
        with self.lock:
            project = self.data["project"]
            if not project:
                raise StudioError("pickProject")
            if not title.strip() or agent not in self.data["agents"] or not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", at or "") \
                    or not isinstance(days, list) or not days or any(type(d) is not int or not 0 <= d <= 6 for d in days):
                raise StudioError("invalidSchedule")
            engine = engine or self.data["agents"][agent]["engine"]
            if engine not in ("codex", "claude"):
                raise StudioError("invalidSchedule")
            schedules = self._ops()["schedules"]
            key = key or uuid.uuid4().hex
            old = schedules.get(key, {})
            schedules[key] = dict(id=key, title=title.strip(), agent=agent, at=at, days=sorted(set(days)), engine=engine,
                                  project=old.get("project", project), active=bool(active), last=old.get("last", ""),
                                  lastResult=old.get("lastResult", ""))
            self.save()
            return key

    def unschedule(self, key):
        with self.lock:
            if self._ops()["schedules"].pop(key, None) is None:
                raise StudioError("missing")
            self.save()

    def due_schedules(self, now=None):
        now = now or datetime.datetime.now()
        today = now.date().isoformat()
        due = []
        for s in self._ops()["schedules"].values():
            if s["active"] and now.weekday() in s["days"] and s["last"] != today and now.strftime("%H:%M") >= s["at"]:
                due.append(s)
        return due

    def run_schedules(self, now=None):
        """Start every schedule that is due today and has not run yet (catches up after sleep)."""
        with self.lock:
            today = (now or datetime.datetime.now()).date().isoformat()
            for s in self.due_schedules(now):
                s["last"] = today
                try:
                    if not Path(s["project"]).is_dir():
                        raise StudioError("missing", s["project"])
                    key = self._create(s["title"], s["engine"], None, s["agent"], project=s["project"])
                    s["lastResult"] = key
                except StudioError as err:
                    s["lastResult"] = "error:" + err.code + (" " + err.detail if err.detail else "")
                self.save()

    def start_scheduler(self, interval=30):
        def loop():
            while not getattr(self, "closing", False):
                try:
                    self.run_schedules()
                except Exception:
                    pass
                time.sleep(interval)
        threading.Thread(target=loop, daemon=True).start()
