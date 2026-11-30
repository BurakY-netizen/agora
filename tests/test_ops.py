"""End-to-end checks for the operations layer, using fake Codex and Claude CLIs.

Run: python3 -m unittest discover -s projects/agora/app/tests -v
"""
import datetime
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
import unittest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "studio"))
os.environ["PATH"] = str(HERE / "fakebin") + os.pathsep + os.environ["PATH"]

import publishing  # noqa: E402
from studio import Studio  # noqa: E402
from workspace import StudioError  # noqa: E402
import ops  # noqa: E402


def wait(studio, keys, states=("ready", "rejected", "failed"), timeout=20):
    end = time.time() + timeout
    while time.time() < end:
        with studio.lock:
            if all(studio.data["tasks"][k]["status"] in states for k in keys):
                return
        time.sleep(0.05)
    raise AssertionError({k: studio.data["tasks"][k]["status"] for k in keys})


class OpsTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.log = self.tmp / "prompts.jsonl"
        os.environ.update(FAKE_LOG=str(self.log), FAKE_DELAY="0.3", FAKE_FAIL=str(self.tmp / "fail"))
        self.project = self.tmp / "project"
        (self.project / "agents").mkdir(parents=True)
        (self.project / "agents" / "kontrolcu.md").write_text(
            "---\nname: kontrolcu\ndescription: Independent reviewer. Never fixes.\nmodel: sonnet\n---\n# Kontrolcü\nKanıtla raporla.\n", "utf-8")
        (self.project / "agents" / "marketing.md").write_text("---\nname: marketing\ndescription: Growth lead.\n---\n# Marketing\nTaslak yaz.\n", "utf-8")
        mem = self.project / ".claude" / "agent-memory" / "marketing"
        mem.mkdir(parents=True)
        (mem / "MEMORY.md").write_text("* önceki ders\n", "utf-8")
        subprocess.run(["git", "init", "-q", str(self.project)], check=True)
        subprocess.run(["git", "-C", str(self.project), "add", "."], check=True)
        subprocess.run(["git", "-C", str(self.project), "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "init"], check=True)
        self.studio = Studio(self.tmp / "home")
        self.studio.select(str(self.project))

    def tearDown(self):
        self.studio.shutdown()
        self.studio.guard.close()
        shutil.rmtree(self.tmp, ignore_errors=True)

    def prompts(self):
        return [json.loads(x) for x in self.log.read_text().splitlines()] if self.log.exists() else []

    def test_import_team_prompt_memory_and_handover(self):
        os.environ["FAKE_STATUS"] = "Kısmen"
        self.addCleanup(os.environ.pop, "FAKE_STATUS", None)
        keys = self.studio.importTeam()
        self.assertEqual(sorted(keys), ["team-kontrolcu", "team-marketing"])
        agents = self.studio.data["agents"]
        self.assertTrue(agents["team-kontrolcu"]["reviewer"])
        self.assertEqual(agents["team-kontrolcu"]["engine"], "claude")
        self.assertEqual(agents["team-kontrolcu"]["model"], "sonnet")
        self.assertEqual(agents["team-marketing"]["model"], "")
        self.assertEqual(agents["team-marketing"]["memoryPath"], ".claude/agent-memory/marketing/MEMORY.md")
        key = self.studio.create("Instagram metni yaz", "codex", agent="team-marketing")
        wait(self.studio, [key])
        prompt = self.prompts()[-1]["prompt"]
        for part in ("Ofis kuralları", "Rol talimatların", "Taslak yaz.", "MEMORY.md", "## Teslim", "Instagram metni yaz"):
            self.assertIn(part, prompt)
        task = self.studio.data["tasks"][key]
        self.assertEqual(task["handover"]["status"], "partial")
        self.assertEqual(task["handover"]["questions"], "başlık?")
        # "-" lesson is not stored; a real lesson from Claude is
        self.assertEqual(self.studio.agentMemory("team-marketing"), "")
        key2 = self.studio.create("Kısa kontrol", "claude", agent="team-marketing")
        wait(self.studio, [key2])
        self.assertIn("Kısa başlık daha iyi okunuyor", self.studio.agentMemory("team-marketing"))
        key3 = self.studio.create("Bir iş daha", "codex", agent="team-marketing")
        wait(self.studio, [key3])
        self.assertIn("Önceki işlerinden notların", self.prompts()[-1]["prompt"])

    def test_queue_respects_parallel_limit(self):
        self.studio.operations(maxParallel=1)
        os.environ["FAKE_DELAY"] = "0.8"
        a = self.studio.create("Birinci", "codex")
        b = self.studio.create("İkinci", "codex")
        self.assertEqual(self.studio.data["tasks"][b]["status"], "queued")
        self.assertEqual(len(self.studio.sessions), 1)
        wait(self.studio, [a, b])
        self.assertEqual(self.studio.data["tasks"][b]["status"], "ready")
        self.assertEqual(self.studio._ops()["queue"], [])

    def test_usage_and_daily_limit(self):
        a = self.studio.create("Bir", "codex")
        c = self.studio.create("İki", "claude")
        wait(self.studio, [a, c])
        u = self.studio.usageSummary()["today"]
        self.assertEqual(u["codex"]["runs"], 1)
        self.assertEqual(u["codex"]["tokens"], 280)
        self.assertEqual(u["claude"]["tokens"], 160)
        self.assertAlmostEqual(u["claude"]["cost"], 0.01, places=2)
        self.studio.operations(dailyLimit={"codex": 1})
        with self.assertRaises(StudioError) as err:
            self.studio.create("Üç", "codex")
        self.assertEqual(err.exception.code, "dailyLimit")

    def test_reviewer_gates_the_next_step(self):
        self.studio.importTeam()
        flow = self.studio.plan("Gönderi", [dict(title="Taslak yaz", agent="team-marketing"),
                                            dict(title="Kontrol et", agent="team-kontrolcu", deps=[0]),
                                            dict(title="Son metin", agent="team-marketing", deps=[1])], brief="Kısa gönderi")
        first = self.studio.advance(flow, 0)
        wait(self.studio, [first])
        (self.tmp / "fail").write_text("x")
        review = self.studio.advance(flow, 1)
        wait(self.studio, [review])
        self.assertEqual(self.studio.data["tasks"][review]["status"], "rejected")
        with self.assertRaises(StudioError) as err:
            self.studio.advance(flow, 2)
        self.assertEqual(err.exception.code, "reviewFailed")
        # producer fixes the work, reviewer is asked again and passes
        (self.tmp / "fail").unlink()
        self.studio.message(first, "Düzelt")
        wait(self.studio, [first])
        self.studio.message(review, "Yeniden kontrol et")
        wait(self.studio, [review])
        self.assertEqual(self.studio.data["tasks"][review]["verdict"], "pass")
        last = self.studio.advance(flow, 2)
        wait(self.studio, [last])
        prompt = self.prompts()[-1]["prompt"]
        self.assertIn("Önceki adımlardan gelenler", prompt)
        self.assertIn("değiştirdiği dosyalar", prompt)
        self.assertIn("KARAR: GEÇTİ", prompt)

    def test_stale_review_blocks(self):
        self.studio.importTeam()
        flow = self.studio.plan("Akış", [dict(title="Yaz", agent="team-marketing"),
                                         dict(title="Kontrol", agent="team-kontrolcu", deps=[0]),
                                         dict(title="Son", agent="team-marketing", deps=[1])])
        first = self.studio.advance(flow, 0); wait(self.studio, [first])
        review = self.studio.advance(flow, 1); wait(self.studio, [review])
        self.studio.message(first, "Bir şey daha ekle"); wait(self.studio, [first])
        with self.assertRaises(StudioError) as err:
            self.studio.advance(flow, 2)
        self.assertEqual(err.exception.code, "reviewStale")

    def test_schedules_run_once_per_day_and_catch_up(self):
        self.studio.importTeam()
        key = self.studio.schedule("Sabah raporu", "team-marketing", "09:00", [0, 1, 2, 3, 4, 5, 6])
        monday_early = datetime.datetime(2026, 11, 30, 8, 0)
        self.assertEqual(self.studio.due_schedules(monday_early), [])
        later = datetime.datetime.now().replace(hour=23, minute=0)
        self.studio.run_schedules(later)
        self.studio.run_schedules(later)  # same day: no second run
        tasks = [t for t in self.studio.data["tasks"].values() if t["title"] == "Sabah raporu"]
        self.assertEqual(len(tasks), 1)
        wait(self.studio, [tasks[0]["id"]])
        self.assertEqual(self.studio._ops()["schedules"][key]["lastResult"], tasks[0]["id"])

    def test_buffer_draft_mode(self):
        sent = []
        def fake_query(token, document, variables=None):
            if "createPost" in document:
                sent.append(variables["input"])
                return {"createPost": {"post": {"id": "p1"}}}
            if "organizations" in document:
                return {"account": {"organizations": [{"id": "o", "name": "Org"}]}}
            return {"channels": [{"id": "c1", "displayName": "kampany.official", "service": "instagram"}]}
        publishing.query = fake_query
        self.studio.importTeam()
        flow = self.studio.plan("Yayın", [dict(title="Yaz", agent="team-marketing"),
                                          dict(title="Buffer", agent="team-marketing", deps=[0], kind="approval", action="buffer")])
        first = self.studio.advance(flow, 0); wait(self.studio, [first])
        self.studio.bufferConnect("token")
        review = self.studio.bufferReview(flow, 1, "c1", "Metin", "", media="https://kampany.com.tr/x.jpg", kind="image")
        self.assertTrue(review["payload"]["saveToDraft"])
        self.assertNotIn("dueAt", review["payload"])
        self.studio.bufferSend(review["ticket"])
        self.assertEqual(self.studio.data["flows"][flow]["deliveries"]["1"]["status"], "draft")
        self.assertTrue(sent[0]["saveToDraft"])

    def test_restart_keeps_queue(self):
        self.studio.operations(maxParallel=1)
        os.environ["FAKE_DELAY"] = "1.5"
        a = self.studio.create("Birinci", "codex")
        b = self.studio.create("İkinci", "codex")
        self.studio.shutdown(); self.studio.guard.close()
        time.sleep(0.5)
        self.studio = Studio(self.tmp / "home")
        self.studio.select(str(self.project))
        wait(self.studio, [b])
        self.assertEqual(self.studio.data["tasks"][a]["status"], "stopped")


class CompanyTest(OpsTest):
    def test_company_setup(self):
        out = self.studio.addCompany()
        self.assertEqual(sorted(out), ["full", "guide", "reels"])
        self.assertEqual(self.studio.addCompany(), out)  # no duplicates
        agents = self.studio.data["agents"]
        self.assertEqual(agents["marketing-9"]["engine"], "claude")
        self.assertEqual(agents["marketing-14"]["engine"], "codex")
        self.assertTrue(agents["marketing-11"]["reviewer"] and agents["marketing-12"]["reviewer"])
        full = self.studio.data["flows"][out["full"]]
        self.assertEqual(len(full["stages"]), 18)
        self.assertEqual(full["stages"][-1]["action"], "buffer")


class OverviewTest(unittest.TestCase):
    setUp = OpsTest.setUp
    tearDown = OpsTest.tearDown
    prompts = OpsTest.prompts

    def test_partial_delivery_waits_for_owner(self):
        os.environ["FAKE_STATUS"] = "Kısmen"
        self.addCleanup(os.environ.pop, "FAKE_STATUS", None)
        self.studio.importTeam()
        flow = self.studio.plan("Kısmi", [dict(title="Yaz", agent="team-marketing"),
                                          dict(title="Kontrol", agent="team-kontrolcu", deps=[0])])
        self.studio.flowAuto(flow, True)
        end = time.time() + 20
        while time.time() < end and self.studio.flowStatus(flow)[0]["state"] != "partial":
            time.sleep(0.1)
        time.sleep(0.5)
        st = self.studio.flowStatus(flow)
        self.assertEqual([s["state"] for s in st], ["partial", "waiting"])
        decision = [d for d in self.studio.decisions({flow: st}) if d["kind"] == "partial"]
        self.assertEqual(len(decision), 1)
        self.assertEqual(decision[0]["detail"], "başlık?")
        self.studio.acceptPartial(st[0]["task"])
        end = time.time() + 20
        while time.time() < end and self.studio.flowStatus(flow)[1]["state"] != "done":
            time.sleep(0.1)
        self.assertEqual([s["state"] for s in self.studio.flowStatus(flow)], ["done", "done"])

    def test_expected_files_and_deliverables(self):
        self.studio.importTeam()
        flow = self.studio.plan("Video", [dict(title="Video yap", agent="team-marketing", expects="*.mp4, codex-output.md"),
                                          dict(title="Kontrol", agent="team-kontrolcu", deps=[0])])
        self.assertEqual(self.studio.data["flows"][flow]["stages"][0]["expects"], "*.mp4, codex-output.md")
        self.studio.flowAuto(flow, True)
        end = time.time() + 20
        while time.time() < end and self.studio.flowStatus(flow)[0]["state"] != "partial":
            time.sleep(0.1)
        st = self.studio.flowStatus(flow)
        self.assertEqual([s["state"] for s in st], ["partial", "waiting"])
        task = self.studio.data["tasks"][st[0]["task"]]
        self.assertEqual(task["missing"], ["*.mp4"])
        kinds = [d for d in self.studio.decisions({flow: st}) if d["kind"] == "partial"]
        self.assertEqual(kinds[0]["missing"], ["*.mp4"])
        files = self.studio.deliverables(task["id"])
        self.assertEqual([(f["path"], f["kind"]) for f in files], [("codex-output.md", "text")])
        self.assertIn("taslak", files[0]["excerpt"])
        self.assertIsNone(self.studio.media_file(task["id"], "codex-output.md"))
        self.assertIsNone(self.studio.media_file(task["id"], "../../etc/passwd"))
        (Path(task["folder"]) / "kapak.png").write_bytes(b"\x89PNG")
        self.assertIsNotNone(self.studio.media_file(task["id"], "kapak.png"))
        self.studio.settings(theme="light")
        self.assertEqual(self.studio.state()["theme"], "light")

    def test_library_and_model_per_agent(self):
        names = [t["id"] for t in self.studio.library()]
        for wanted in ("office-hours", "plan-review", "code-review", "security", "qa", "release", "retro"):
            self.assertIn(wanted, names)
        key = self.studio.hire("qa")
        agent = self.studio.data["agents"][key]
        self.assertEqual((agent["engine"], agent["model"], agent["reviewer"]), ("claude", "sonnet", True))
        self.assertIn("Playwright", agent["instructions"])
        with self.assertRaises(StudioError):
            self.studio.profile("X", "r", "d", engine="claude", model="opus; rm -rf /")
        task = self.studio.create("Siteyi dene", "claude", agent=key)
        wait(self.studio, [task])
        self.assertEqual(self.studio.data["tasks"][task]["model"], "sonnet")
        argv = self.prompts()[-1]["argv"]
        self.assertEqual(argv[argv.index("--model") + 1], "sonnet")
        self.studio.profile(agent["name"], agent["role"], agent["duty"], engine="claude", key=key, model="")
        task = self.studio.create("Bir daha dene", "claude", agent=key)
        wait(self.studio, [task])
        self.assertNotIn("--model", self.prompts()[-1]["argv"])

    def test_auto_flow_runs_until_approval(self):
        self.studio.importTeam()
        flow = self.studio.plan("Oto", [dict(title="Yaz", agent="team-marketing"),
                                        dict(title="Kontrol", agent="team-kontrolcu", deps=[0]),
                                        dict(title="Onayla", agent="team-marketing", deps=[1], kind="approval")])
        self.studio.flowAuto(flow, True)
        end = time.time() + 20
        while time.time() < end and self.studio.flowStatus(flow)[2]["state"] != "approve":
            time.sleep(0.1)
        self.assertEqual([s["state"] for s in self.studio.flowStatus(flow)], ["done", "done", "approve"])
        kinds = [d["kind"] for d in self.studio.decisions({flow: self.studio.flowStatus(flow)})]
        self.assertEqual(kinds[0], "approve")

    def test_rejected_review_becomes_a_decision(self):
        self.studio.importTeam()
        (self.tmp / "fail").write_text("x")
        self.studio.FIX_ROUNDS = 0  # no automatic fix rounds: the failure goes straight to the owner
        flow = self.studio.plan("Red", [dict(title="Yaz", agent="team-marketing"),
                                        dict(title="Kontrol", agent="team-kontrolcu", deps=[0]),
                                        dict(title="Son", agent="team-marketing", deps=[1])])
        self.studio.flowAuto(flow, True)
        end = time.time() + 20
        while time.time() < end and self.studio.flowStatus(flow)[1]["state"] != "rejected":
            time.sleep(0.1)
        st = self.studio.flowStatus(flow)
        self.assertEqual(st[1]["state"], "rejected")
        self.assertEqual(st[2]["state"], "blocked")
        d = [x for x in self.studio.decisions({flow: st}) if x["kind"] == "rejected"][0]
        self.assertEqual(d["sources"], [st[0]["task"]])

    def _until(self, fn, timeout=30):
        end = time.time() + timeout
        while time.time() < end:
            if fn():
                return True
            time.sleep(0.1)
        return False

    def test_auto_fix_round_then_pass(self):
        self.studio.importTeam()
        (self.tmp / "fail").write_text("x")
        flow = self.studio.plan("Fix", [dict(title="Yaz", agent="team-marketing"),
                                        dict(title="Kontrol", agent="team-kontrolcu", deps=[0]),
                                        dict(title="Onayla", agent="team-marketing", deps=[1], kind="approval")])
        self.studio.flowAuto(flow, True)
        review = lambda: self.studio.data["tasks"].get(self.studio.flowStatus(flow)[1]["task"] or "", {})
        self.assertTrue(self._until(lambda: review().get("fixRounds") == 1))
        (self.tmp / "fail").unlink()
        self.assertTrue(self._until(lambda: self.studio.flowStatus(flow)[2]["state"] == "approve"), self.studio.flowStatus(flow))
        notes = [p["prompt"] for p in self.prompts() if "Kontrolcünün notları" in p["prompt"]]
        self.assertEqual(len(notes), 1)
        self.assertEqual(review()["verdict"], "pass")
        # the recheck ran on a fresh copy that holds the producer's fixed file (two runs = two lines)
        fixed = (Path(review()["folder"]) / "codex-output.md").read_text().splitlines()
        self.assertEqual(fixed, ["taslak", "taslak"])
        self.assertTrue(review().get("previousReview"))
        self.assertEqual([d for d in self.studio.decisions({flow: self.studio.flowStatus(flow)}) if d["kind"] == "rejected"], [])

    def test_auto_fix_stops_after_two_rounds(self):
        self.studio.importTeam()
        (self.tmp / "fail").write_text("x")
        flow = self.studio.plan("Fix2", [dict(title="Yaz", agent="team-marketing"),
                                         dict(title="Kontrol", agent="team-kontrolcu", deps=[0])])
        self.studio.flowAuto(flow, True)
        def settled():
            st = self.studio.flowStatus(flow)
            t = self.studio.data["tasks"].get(st[1]["task"] or "", {})
            return t.get("fixRounds") == 2 and st[1]["state"] == "rejected"
        self.assertTrue(self._until(settled, 45))
        time.sleep(1.5)
        kinds = [d["kind"] for d in self.studio.decisions({flow: self.studio.flowStatus(flow)})]
        self.assertIn("rejected", kinds)
        self.assertEqual(self.studio.data["tasks"][self.studio.flowStatus(flow)[1]["task"]]["fixRounds"], 2)

    def test_chief_chat_gets_team_and_flow_help(self):
        self.studio.addCompany()
        key = self.studio.askChief("3 Reels hazırlat")
        wait(self.studio, [key])
        task = self.studio.data["tasks"][key]
        self.assertTrue(task["chat"])
        prompt = self.prompts()[-1]["prompt"]
        self.assertIn("agora-flow", prompt)
        self.assertIn("marketing-6", prompt)
        self.assertNotIn("## Teslim", prompt)
        self.assertIn("agora-flow", task["messages"][-1]["text"])
        self.assertNotIn(key, [d.get("task") for d in self.studio.decisions({})])


class ParseTest(unittest.TestCase):
    def test_handover_and_verdict(self):
        text = "x\n## Teslim\n**Durum:** Takıldı\n* Dosyalar: a.md, b.md\nÖğrendiklerim: ders\nKARAR: KALDI"
        h = ops.parse_handover(text)
        self.assertEqual(h["status"], "blocked")
        self.assertEqual(h["files"], "a.md, b.md")
        self.assertEqual(ops.parse_verdict(text), "fail")
        self.assertEqual(ops.parse_verdict("KARAR: geçti"), "pass")
        self.assertIsNone(ops.parse_handover("teslim bloğu yok"))


if __name__ == "__main__":
    unittest.main()
