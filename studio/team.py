"""Persistent agent profiles and ordered, user-controlled project workflows."""
import uuid
import re

import workspace


def unaccepted_partial(task):
    """The agent said its delivery is partial or stuck and the owner has not accepted this revision."""
    short = (task.get("handover") or {}).get("status") in ("partial", "blocked") or bool(task.get("missing"))
    return short and task.get("accepted") != task.get("revision")

from workspace import StudioError


def default_team():
    people = [
        ("Ada", "Araştırmacı", "Researcher", "Soruyu araştırır ve kaynakları bulur.", "Finds sources and investigates the question."),
        ("Atlas", "Veri okuyucu", "Data reader", "Kaynaklardan istenen veriyi çıkarır.", "Extracts the requested data from sources."),
        ("Selin", "Analist", "Analyst", "Verinin ne anlama geldiğini ve sınırlarını açıklar.", "Interprets findings and explains their limitations."),
        ("Eren", "İçerik editörü", "Content editor", "Okuyucuya sunulacak içeriği hazırlar.", "Edits the content for its intended audience."),
        ("Mina", "Geliştirici", "Developer", "Onaylanan içeriği veya özelliği projeye ekler.", "Integrates the approved content or feature into the project."),
        ("Cem", "Ekip sorumlusu", "Team lead", "İşin geldiği aşamayı, bekleyen kararları ve sıradaki kişiyi bildirir.", "Reports the current stage, pending decisions and next owner."),
    ]
    descriptions = [
        ("Bir soruya nereden başlayacağını bulmana yardım eder.", "Helps you find a starting point for a question."),
        ("Tablo, belge ve diğer kaynaklardaki ayrıntılarla çalışır.", "Works with the details in tables, documents and other sources."),
        ("Bulgular arasındaki bağlantıları inceler.", "Examines the relationships between findings."),
        ("İçeriğe okuyucunun gözünden bakar.", "Looks at the content from the reader’s perspective."),
        ("Fikirlerini çalışan bir uygulamaya dönüştürür.", "Turns ideas into working software."),
        ("Ekibin ilerleyişini tek yerde takip etmene yardım eder.", "Helps you follow the team’s work in one place."),
    ]
    return {name.lower(): dict(id=name.lower(), name=name, avatar=i, role=role, role_en=role_en,
                               duty=duty, duty_en=duty_en, description=descriptions[i][0], description_en=descriptions[i][1], engine="codex")
            for i, (name, role, role_en, duty, duty_en) in enumerate(people)}


class Team:
    def profile(self, name, role, duty, description="", engine="codex", avatar=0, key=None, department=None,
                instructions=None, reviewer=None, model=None):
        if not name.strip() or engine not in ("codex", "claude") or not 0 <= int(avatar) < 18:
            raise StudioError("invalidProfile")
        with self.lock:
            roster = self.data["agents"]
            if key is not None and key not in roster:
                raise StudioError("missing")
            key = key or uuid.uuid4().hex
            existing = roster.get(key, {})
            entry = dict(existing, id=key, name=name.strip(),
                         avatar=int(avatar), engine=engine)
            for field, value in (("role", role), ("duty", duty), ("description", description)):
                local = field + "_en" if self.data["lang"] == "en" else field
                if not existing or value.strip() != existing.get(local, existing.get(field)):
                    entry[field] = entry[field + "_en"] = value.strip()
            if instructions is not None:
                if not isinstance(instructions, str) or len(instructions) > 60000:
                    raise StudioError("invalidProfile")
                entry["instructions"] = instructions.strip()
            if reviewer is not None:
                entry["reviewer"] = reviewer is True
            if model is not None:
                if not isinstance(model, str) or not re.fullmatch(r"[A-Za-z0-9._:\-]{0,60}", model.strip()):
                    raise StudioError("invalidProfile")
                entry["model"] = model.strip()
            if department is not None:
                if department not in ("research","design","engineering","growth","quality","coordination","unassigned"):
                    raise StudioError("invalidProfile")
                entry["department"]=department
            roster[key] = entry
            self.save()
            return key

    def plan(self, title, stages, chief=None, key=None, brief="", revision=None):
        with self.lock:
            project = self.data["project"]
            if not project:
                raise StudioError("pickProject")
            team = self.data["agents"]
            if not title.strip() or not stages or len(stages)>200 or (chief and chief not in team):
                raise StudioError("invalidPlan")
            if key:
                previous = self.data["flows"].get(key)
                if not previous or previous["project"] != project:
                    raise StudioError("missing")
                if revision is not None and revision!=previous.get("revision",0):
                    raise StudioError("staleFlow")
                if previous.get("deliveries") or any(t.get("flow")==key for t in self.data["tasks"].values()):
                    raise StudioError("startedPlan")
            steps = []
            for i, step in enumerate(stages):
                deps = step.get("deps", [i-1] if i else [])
                kind = step.get("kind","agent")
                action = step.get("action","")
                if kind=="buffer":
                    kind,action="approval","buffer"
                if (step.get("agent") not in team or not step.get("title","").strip()
                        or kind not in ("agent","approval") or action not in ("","buffer") or (action and kind!="approval") or not isinstance(deps,list)
                        or any(type(j) is not int or not 0<=j<len(stages) or j==i for j in deps)
                        or len(set(deps)) != len(deps)):
                    raise StudioError("invalidPlan")
                expects=step.get("expects") or ""
                if not isinstance(expects,str) or len(expects)>200:
                    raise StudioError("invalidPlan")
                entry=dict(title=step["title"].strip(),agent=step["agent"],deps=deps,kind=kind,action=action)
                if expects.strip() and kind=="agent":
                    entry["expects"]=", ".join(p.strip() for p in expects.split(",") if p.strip())
                steps.append(entry)
            if any(steps[j]["action"]=="buffer" for step in steps for j in step["deps"]):
                raise StudioError("bufferLast")
            done = set()
            while len(done)<len(steps):
                layer = {i for i,s in enumerate(steps) if i not in done and done.issuperset(s["deps"])}
                if not layer:
                    raise StudioError("cycle")
                done.update(layer)
            key = key or uuid.uuid4().hex
            self.data["flows"][key] = dict(id=key,project=project,title=title.strip(),revision=self.data["flows"].get(key,{}).get("revision",0)+1,stages=steps,chief=chief,brief=brief.strip())
            self.save()
            return key

    def inputs(self, flow, index):
        plan = self.data["flows"].get(flow)
        if not plan or plan["project"]!=self.data["project"] or type(index) is not int or not 0<=index<len(plan["stages"]):
            raise StudioError("missing")
        step = plan["stages"][index]
        tasks = {t["step"]:t for t in self.data["tasks"].values() if t.get("flow")==flow}
        parents={}
        for j in step.get("deps",[index-1] if index else []):
            if plan["stages"][j].get("kind")=="approval":
                receipt=plan.get("deliveries",{}).get(str(j),{})
                if receipt.get("status")!="approved":
                    raise StudioError("previousStage")
                for key,rev in receipt["sources"]:
                    task=self.find(key)
                    if task["revision"]!=rev or task["status"] not in ("ready","applied") or key in self.sessions:
                        raise StudioError("approvalChanged")
                    parents[key]=task
            else:
                task=tasks.get(j)
                if task and task["status"]=="rejected":
                    raise StudioError("reviewFailed",task["title"])
                if not task or task["status"] not in ("ready","applied") or task["id"] in self.sessions:
                    raise StudioError("previousStage")
                if unaccepted_partial(task):
                    raise StudioError("partial",task["title"])
                if task.get("sources") is not None:
                    if task.get("verdict")!="pass":
                        raise StudioError("reviewFailed",task["title"])
                    for key,rev in task["sources"]:
                        source=self.data["tasks"].get(key)
                        if not source or source["revision"]!=rev:
                            raise StudioError("reviewStale",task["title"])
                parents[task["id"]]=task
        return plan,step,list(parents.values())

    def approveStage(self,flow,index,sources):
        with self.lock:
            plan,step,parents=self.inputs(flow,index)
            if step.get("kind")!="approval" or step.get("action"):
                raise StudioError("missing")
            versions=[[p["id"],p["revision"]] for p in parents]
            if versions!=sources:
                raise StudioError("approvalChanged")
            plan.setdefault("deliveries",{})[str(index)]=dict(status="approved",sources=versions)
            self.save()

    def reviewStage(self,flow,index):
        with self.lock:
            _,step,parents=self.inputs(flow,index)
            if step.get("kind")!="approval" or step.get("action"):
                raise StudioError("missing")
            return [dict(id=p["id"],revision=p["revision"],title=p["title"],
                         summary=next((m["text"] for m in reversed(p["messages"]) if m["role"]=="agent"),""))
                    for p in parents]

    def connection(self,flow,source,target,connect,revision):
        with self.lock:
            plan=self.data["flows"].get(flow)
            if not plan or plan["project"]!=self.data["project"]:
                raise StudioError("missing")
            if revision!=plan.get("revision",0):
                raise StudioError("staleFlow")
            stages=plan["stages"]
            if type(connect) is not bool or any(type(i) is not int or not 0<=i<len(stages) for i in (source,target)) or source==target:
                raise StudioError("invalidPlan")
            if str(target) in plan.get("deliveries",{}) or any(t.get("flow")==flow and t.get("step")==target for t in self.data["tasks"].values()):
                raise StudioError("startedStage")
            deps=list(stages[target].get("deps",[target-1] if target else []))
            if connect and source not in deps:
                if stages[source].get("action")=="buffer":
                    raise StudioError("bufferLast")
                queue=[source]
                seen=set()
                while queue:
                    i=queue.pop()
                    if i==target:
                        raise StudioError("cycle")
                    if i not in seen:
                        seen.add(i)
                        queue.extend(stages[i].get("deps",[i-1] if i else []))
                deps.append(source)
            elif not connect and source in deps:
                deps.remove(source)
            else:
                return
            stages[target]["deps"]=deps
            plan["revision"]=revision+1
            self.save()

    def advance(self, flow, index):
        with self.lock:
            plan,step,parents=self.inputs(flow,index)
            if step.get("kind")=="approval":
                raise StudioError("approvalNeeded")
            for t in self.data["tasks"].values():
                if t.get("flow")==flow and t["step"]==index:
                    return t["id"]
            context=["Süreç: "+plan["title"],"Brief: "+plan.get("brief","")]
            budget=12000//max(1,len(parents))
            for p in parents:
                person=self.data["agents"].get(p.get("agent") or "",{}).get("name","")
                summary=next((m["text"] for m in reversed(p["messages"]) if m["role"]=="agent"),"")
                try:
                    files,_=workspace.changes(p)
                except StudioError:
                    files=[]
                block=["### "+(person+" · " if person else "")+p["title"]]
                if files:
                    block.append("Bu adımın değiştirdiği dosyalar (çalışma klasöründe hazır): "+", ".join(files[:60]))
                if len(summary)>budget:
                    summary=summary[:budget//3]+"\n[…]\n"+summary[-(budget*2//3):]
                block.append(summary)
                context.append("\n".join(block))
            return self._create(step["title"],self.data["agents"][step["agent"]]["engine"],
                                parents[0]["id"] if parents else None,step["agent"],flow,index,
                                "\n".join(context),parents[1:])
