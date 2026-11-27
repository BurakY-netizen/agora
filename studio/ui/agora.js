"use strict";
/* Agora 0.6 arayüzü: Bugün (yönetici + kararlar), Süreçler (aşamalar, çizgisiz), Ekip, Ayarlar. */
const $=id=>document.getElementById(id);
Object.assign(words,{
 queued:["Sırada","Queued"],rejected:["Kontrolden geçmedi","Failed review"],
 reviewFailed:["Kontrolcü bu teslimi geçirmedi. Düzeltmeye gönder, sonra yeniden kontrol ettir.","The reviewer did not pass this. Send it back for fixes, then ask for a new check."],
 reviewStale:["Kontrol edilen teslim değişti. Kontrolcüye yeniden baktır.","The reviewed delivery changed. Ask the reviewer to check again."],
 dailyLimit:["Bugünkü görev sınırına ulaşıldı. Ayarlar'dan değiştirebilirsin.","Today's task limit is reached. Change it in Settings."],
 invalidSetting:["Ayar değeri geçerli değil.","That setting is not valid."],
 invalidSchedule:["Başlık, ajan, saat ve en az bir gün seç.","Choose a title, agent, time and at least one day."],
 noAgentsFolder:["Bu projede agents klasöründe rol dosyası (.md) yok.","No role files (.md) in this project's agents folder."],
 busy:["Bu iş hâlâ çalışıyor. Bitince tekrar dene.","This is still running. Try again when it finishes."],
 empty:["Önce bir şey yaz.","Write something first."]
});
let state={lang:"tr",tasks:[],agents:{},flows:[],decisions:[],flowStatus:{},ops:null};
const store={get:k=>{try{return sessionStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{sessionStorage.setItem(k,v)}catch{}},del:k=>{try{sessionStorage.removeItem(k)}catch{}}};
const onPhone=location.hostname!=="127.0.0.1";
let key=onPhone?store.get("agoraPhone"):location.hash.slice(1)||store.get("imeceKey");
if(key&&!onPhone)store.set("imeceKey",key);
let page=store.get("agoraPage")||"today",flowOpen=store.get("agoraFlow")||null,drawer=null,drawerTab="result",sig="",polling=false;
const t=k=>(words[k]||[k,k])[state.lang==="en"?1:0];
const T=(tr,en)=>state.lang==="en"?en:tr;
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined&&txt!==null)n.textContent=txt;return n};
const busy=s=>["starting","running","waiting","applying"].includes(s);
const stripHandover=x=>(x||"").replace(/\n#{1,4}\s*Teslim\s*\n[\s\S]*$/i,"").trim();
const stripInsight=x=>(x||"").replace(/`?★ Insight[^\n]*\n[\s\S]*?\n`?─{8,}`?/g,"").replace(/\n{3,}/g,"\n\n").trim();
const readable=x=>(x||"").replace(/\[([^\]]+)\]\(<?[^)]+>?\)/g,"$1").replaceAll(String.fromCharCode(96),"");
let noticeTimer;
function notice(text){$("notice").textContent=text;$("notice").hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$("notice").hidden=true,6000)}
function errorText(e){return (words[e?.code]?t(e.code):T("İşlem tamamlanamadı.","Something went wrong."))+(e?.detail?"\n"+e.detail:"")}
function report(e){if($("dialog").open){let n=$("formError");if(!n){n=el("p","err");n.id="formError";$("modalBody").append(n)}n.textContent=errorText(e)}else notice(errorText(e))}
async function api(method,args={}){
  const r=await fetch("/action",{method:"POST",headers:{"Content-Type":"application/json","X-Studio-Key":key},body:JSON.stringify({method,args,project:state.project})});
  if(r.status===401&&onPhone){store.del("agoraPhone");key=null;phonePair();throw {code:"pairRequired"}}
  if(!r.ok)throw {code:"localProblem"};
  const b=await r.json();if(b.error)throw {code:b.error,detail:b.detail};return b.result;
}
function button(label,fn,cls=""){const b=el("button",cls,label);b.type="button";b.onclick=async e=>{e.stopPropagation();b.disabled=true;try{await fn()}catch(err){report(err)}finally{b.disabled=false}};return b}
function field(label,control,hint){const l=el("label","field");l.append(el("span","",label),control);if(hint)l.append(el("span","hint",hint));return l}
function modal(title,children,buttons,wide=false){$("modalTitle").textContent=title;$("modalBody").replaceChildren(...children);$("modalActions").replaceChildren(...buttons);$("dialog").classList.toggle("wide",wide);if(!$("dialog").open)$("dialog").showModal()}
const close=()=>$("dialog").close();
function input(value="",ph="",area=false){const n=el(area?"textarea":"input");n.value=value||"";if(ph)n.placeholder=ph;if(area)n.rows=3;return n}
function select(options,value){const s=el("select");for(const [v,l,dis] of options){const o=new Option(l,v);o.disabled=!!dis;s.add(o)}if(value!==undefined&&value!==null)s.value=value;return s}

/* ---------- people helpers ---------- */
const DEFAULTS=["ada","atlas","selin","eren","mina","cem"];
function roster(){
  const p=state.project;
  return Object.values(state.agents||{}).filter(a=>{
    if(a.project&&a.project!==p)return false;
    if(a.id.startsWith("marketing-"))return p===state.marketingProject||!!state.marketingTeams?.[p];
    if(DEFAULTS.includes(a.id))return !(state.teamProjects?.[p])&&p!==state.marketingProject&&!state.marketingTeams?.[p];
    return true;
  });
}
const agent=id=>state.agents?.[id];
function av(a,size=""){const s=el("span","av "+size);if(!a){s.classList.add("gate");return s}const i=a.avatar||0;s.style.backgroundPosition=(i%6)*20+"% "+Math.floor(i/6)*50+"%";s.title=a.name;return s}
function gateAv(size,txt){const s=el("span","av gate "+size,txt);return s}
const engineName=e=>e==="claude"?"Claude":"Codex";
const DEPTS=[["coordination",["Yönetim","Leadership"]],["research",["Araştırma ve strateji","Research and strategy"]],["growth",["Pazarlama ve içerik","Marketing and content"]],["design",["Ürün ve tasarım","Product and design"]],["engineering",["Geliştirme","Engineering"]],["quality",["Kontrol","Review"]],["unassigned",["Diğer","Other"]]];
function deptOf(a){
  if(a.department)return a.department;
  const g={coordination:["cem","marketing-16"],research:["ada","atlas","marketing-0","marketing-1"],design:["marketing-10","marketing-8"],engineering:["mina","marketing-9","marketing-14","marketing-15"],growth:["eren","marketing-2","marketing-3","marketing-4","marketing-5","marketing-6","marketing-7","marketing-13","marketing-17"],quality:["selin","marketing-11","marketing-12"]};
  return Object.keys(g).find(k=>g[k].includes(a.id))||"unassigned";
}

/* ---------- states ---------- */
const LABEL={running:["Çalışıyor","Working"],starting:["Başlıyor","Starting"],applying:["Projeye alınıyor","Applying"],queued:["Sırada","Queued"],needsYou:["Seni bekliyor","Needs you"],waiting:["Önceki adımı bekliyor","Waiting"],
  done:["Bitti","Done"],ready:["Başlayabilir","Ready"],applied:["Projeye alındı","Applied"],rejected:["Kontrolden geçmedi","Failed review"],problem:["Sorun var","Problem"],failed:["Sorun var","Problem"],
  interrupted:["Yarıda kaldı","Interrupted"],stopped:["Durduruldu","Stopped"],stale:["Yeniden kontrol gerek","Needs recheck"],blocked:["Kontrol bekliyor","Blocked by review"],
  approve:["Onayını bekliyor","Awaiting approval"],approved:["Onaylandı","Approved"],delivered:["Buffer'da taslak","Buffer draft"]};
const lab=s=>(LABEL[s]||[s,s])[state.lang==="en"?1:0];
function taskState(x){if(!x)return "waiting";if(x.status==="waiting")return "needsYou";if(["starting","running","applying"].includes(x.status))return "running";if(x.status==="ready")return "done";if(["failed","interrupted"].includes(x.status))return "problem";return x.status}
function st(s,text){const n=el("span","st "+s);n.append(el("i"),document.createTextNode(text||lab(s)));return n}
const workTasks=()=>state.tasks.filter(x=>!x.chat);

/* ---------- shell ---------- */
function shell(){
  const nav=$("nav");const dec=(state.decisions||[]).length;
  const items=[["today",T("Bugün","Today"),dec],["flows",T("Süreçler","Workflows")],["team",T("Ekip","Team")],["settings",T("Ayarlar","Settings")]];
  nav.replaceChildren(...items.map(([id,label,n])=>{const b=el("button",page===id?"on":"");b.type="button";b.append(el("span","",label));if(n)b.append(el("span","count",String(n)));b.onclick=()=>go(id);return b}));
  $("projectName").textContent=state.project?state.project.split(/[\\/]/).pop():T("Proje seç","Choose project");
  $("projectLabel").textContent=T("Proje","Project");
  $("newTaskBtn").textContent=T("+ Görev ver","+ New task");$("newTaskBtn").hidden=!state.project;
  $("workHead").textContent=T("İşler","Work");
  const list=workTasks().slice(0,40).map(x=>{const b=el("button","workItem"+(drawer===x.id?" on":""));b.type="button";const s=el("span");s.append(el("strong","",x.title),st(taskState(x)));b.append(av(agent(x.agent),"s"),s);b.onclick=()=>openDrawer(x.id);return b});
  $("work").replaceChildren(...(list.length?list:[el("p","faint",T("Henüz iş yok.","No work yet."))]));
  const acc=(name,s)=>{const ok=s==="connected"||s==="claude_connected";const r=el("div","row");r.append(st(ok?"done":"problem",name+" · "+(ok?T("bağlı","connected"):T("bağlı değil","not connected"))));return r};
  $("foot").replaceChildren(acc("ChatGPT",state.account),acc("Claude",state.claude));
}
function go(p){page=p;store.set("agoraPage",p);if(p!=="flow")flowOpen=null;sig="";render();window.scrollTo(0,0)}

async function sync(force=false){
  const next=await api("state");state=next;
  if(drawer&&!state.tasks.some(x=>x.id===drawer)&&!String(drawer).startsWith("agent:"))drawer=null;
  const s=JSON.stringify([state,page,flowOpen,drawer,drawerTab]);
  if(force||s!==sig){sig=s;render()}
}
function render(){
  document.documentElement.lang=state.lang;document.body.classList.toggle("reduce",!!state.reduce);
  shell();
  const keep=document.activeElement&&document.activeElement.id?{id:document.activeElement.id,v:document.activeElement.value,s:document.activeElement.selectionStart}:null;
  const m=$("main");
  if(!state.project&&page!=="settings")m.replaceChildren(...welcome());
  else if(page==="flows")m.replaceChildren(...flowsPage());
  else if(page==="flow"&&flowOpen&&state.flows.some(f=>f.id===flowOpen))m.replaceChildren(...flowPage(state.flows.find(f=>f.id===flowOpen)));
  else if(page==="team")m.replaceChildren(...teamPage());
  else if(page==="settings")m.replaceChildren(...settingsPage());
  else m.replaceChildren(...todayPage());
  if(keep){const n=$(keep.id);if(n&&n!==document.activeElement){if(typeof keep.v==="string")n.value=keep.v;n.focus();try{n.setSelectionRange(keep.s,keep.s)}catch{}}}
  renderDrawer();
}
function head(title,sub,...actions){const h=el("div","head"),l=el("div");l.append(el("h1","",title));if(sub)l.append(el("p","sub",sub));const r=el("div","row");r.append(...actions);h.append(l,r);return h}

/* ---------- welcome ---------- */
function welcome(){
  const c=el("div","card stack");
  c.append(el("h2","",T("Mini şirketine hoş geldin","Welcome to your mini company")),el("p","muted",T("Agora, yapay zekâ ajanlarından bir ekip kurup işleri onlara verdiğin yer. Başlamak için bir proje aç. Proje, ekibin çalışacağı klasördür.","Agora is where you build a team of AI agents and hand them work. Open a project to start. A project is the folder your team works in.")));
  const r=el("div","row");r.append(button(T("Proje aç veya oluştur","Open or create a project"),projectMenu,"primary"),button(T("Örnek pazarlama ofisini gez","Explore the sample marketing studio"),async()=>{await api("marketing");go("today")}));
  c.append(r);return [head(T("Agora","Agora")),c];
}

/* ---------- today ---------- */
function todayPage(){
  const decs=state.decisions||[];const running=workTasks().filter(x=>busy(x.status)||x.status==="queued");
  const sub=[decs.length?decs.length+" "+T("karar bekliyor","decisions waiting"):T("Senden bekleyen karar yok","Nothing needs you"),running.length?running.length+" "+T("iş çalışıyor","running"):null].filter(Boolean).join(" · ");
  const out=[head(T("Bugün","Today"),sub)];
  out.push(chiefCard());
  const s1=el("section");const h1=el("div","sectionHead");h1.append(el("h2","",T("Kararın gereken işler","Needs your decision")));s1.append(h1);
  const list=el("div","stack");list.append(...(decs.length?groupDecisions(decs):[el("p","empty",T("Şu an senden bir karar beklenmiyor. Yöneticine yeni bir iş anlatabilirsin.","Nothing needs you right now. Tell your lead what to do next."))]));s1.append(list);out.push(s1);
  if(running.length){const s2=sec(T("Şu an çalışanlar","Working now"));const l=el("div","list");l.append(...running.map(taskLine));s2.append(l);out.push(s2)}
  const done=workTasks().filter(x=>["ready","applied"].includes(x.status)).slice(0,6);
  if(done.length){const s3=sec(T("Son bitenler","Recently finished"));const l=el("div","list");l.append(...done.map(taskLine));s3.append(l);out.push(s3)}
  return out;
}
function sec(title){const s=el("section"),h=el("div","sectionHead");h.append(el("h2","",title));s.append(h);return s}
function taskLine(x){const b=el("button","line");b.type="button";const mid=el("span");mid.append(el("strong","",x.title),el("small","faint",(agent(x.agent)?.name||engineName(x.engine))+(x.flow?" · "+(state.flows.find(f=>f.id===x.flow)?.title||""):"")));b.append(av(agent(x.agent),"s"),mid,st(taskState(x)));b.onclick=()=>openDrawer(x.id);return b}

/* chief chat */
const FLOW_RE=/```agora-flow\s*([\s\S]*?)```/;
function chiefCard(){
  const c=el("section","card chief"),boss=agent(state.chief),x=state.tasks.find(t=>t.id===state.chiefTask);
  const top=el("div","chiefTop"),info=el("div");info.append(el("h2","",T("Yöneticine yaz","Talk to your lead")),el("p","muted",boss?boss.name+" · "+T("ne yapmak istediğini anlat, ekibi ve süreci o kursun.","describe what you want, it sets up the team and workflow."):T("Ekipte yönetici yok.","No lead in the team.")));
  top.append(av(boss,"l"),info);if(x)top.append(button(T("Yeni konuşma","New chat"),async()=>{await api("newChiefChat");await sync(true)},"ghost"));c.append(top);
  if(x){
    const chat=el("div","chat");let proposal=null;
    for(const m of x.messages.slice(-10)){
      if(m.role==="agent"){
        const match=m.text.match(FLOW_RE);const text=readable(stripInsight(m.text.replace(FLOW_RE,"")));
        if(text)chat.append(el("div","msg agent",text));
        if(match){try{proposal=proposalCard(JSON.parse(match[1]))}catch{proposal=el("div","msg error",T("Önerilen süreç okunamadı.","Could not read the proposed workflow."))}}else proposal=null;
      }else chat.append(el("div","msg "+(m.role==="user"?"user":"error"),m.role==="error"?(words[m.text]?t(m.text):m.text):m.text));
    }
    if(busy(x.status)||x.status==="queued")chat.append(el("p","typing",T("Yazıyor…","Writing…")));
    c.append(chat);if(proposal)c.append(proposal);requestAnimationFrame(()=>chat.scrollTop=chat.scrollHeight);
  }
  const comp=el("div","composer"),ta=el("textarea");ta.id="chiefInput";ta.rows=2;ta.placeholder=T("Örn. Bu hafta kampany için 3 Reels hazırlat, dil kontrolünden geçsin, onaylayınca Buffer'a eklensin.","E.g. Make 3 Reels this week, check the language, add to Buffer after I approve.");
  const send=button(T("Gönder","Send"),async()=>{if(!ta.value.trim())throw {code:"empty"};await api("askChief",{text:ta.value});ta.value="";await sync(true)},"primary");
  ta.onkeydown=e=>{if(e.key==="Enter"&&(e.metaKey||e.ctrlKey)){e.preventDefault();send.click()}};
  comp.append(ta,send);if(boss)c.append(comp);return c;
}
function proposalToStages(p){
  const team=roster().map(a=>a.id);const gate=state.chief||team[0];
  const steps=(p.steps||[]).map((s,i)=>{const kind=s.kind==="buffer"?"approval":s.kind==="approval"?"approval":"agent";
    return {title:String(s.title||"").trim(),agent:kind==="agent"?s.agent:gate,deps:(s.after||[]).filter(j=>Number.isInteger(j)&&j>=0&&j<i),kind,action:s.kind==="buffer"?"buffer":""}});
  const bad=steps.filter(s=>s.kind==="agent"&&!team.includes(s.agent));
  return {steps,bad};
}
function proposalCard(p){
  const c=el("div","proposal");const {steps,bad}=proposalToStages(p);
  c.append(el("strong","",T("Önerilen süreç: ","Proposed workflow: ")+(p.title||"")));if(p.brief)c.append(el("p","muted",p.brief));
  const ol=el("ol");steps.forEach(s=>ol.append(el("li","",(s.kind==="approval"?(s.action?T("Buffer'a taslak · ","Buffer draft · "):T("Senin onayın · ","Your approval · ")):(agent(s.agent)?.name||s.agent)+" · ")+s.title)));c.append(ol);
  if(bad.length)c.append(el("p","err",T("Ekipte olmayan kişiler var: ","Unknown people: ")+bad.map(s=>s.agent).join(", ")));
  const r=el("div","row");const made=state.flows.find(f=>f.title===(p.title||""));
  if(made){r.append(el("span","chip accent",T("Kuruldu","Created")),button(T("Süreci aç","Open workflow"),()=>{flowOpen=made.id;store.set("agoraFlow",made.id);go("flow")},"ghost"));c.append(r);return c}
  r.append(button(T("Kur ve başlat","Create and start"),async()=>{if(bad.length)throw {code:"invalidPlan"};const id=await api("plan",{title:p.title||T("Yeni süreç","New workflow"),stages:steps,brief:p.brief||"",chief:state.chief});await api("flowAuto",{flow:id,on:true});flowOpen=id;store.set("agoraFlow",id);go("flow");notice(T("Süreç kuruldu ve başladı.","Workflow created and started."))},"primary"),
    button(T("Düzenleyerek kur","Edit first"),()=>builder({title:p.title,brief:p.brief,stages:steps})));
  c.append(r);return c;
}

/* decisions */
function groupDecisions(decs){
  const out=[],seen=new Set();
  for(const d of decs){
    if(seen.has(d.kind))continue;
    const same=decs.filter(x=>x.kind===d.kind);
    if(same.length<3||!["question","start","review","recheck","problem"].includes(d.kind)){out.push(decisionCard(d));continue}
    seen.add(d.kind);const box=el("details","decision calm");box.style.display="block";
    const sum=el("summary");sum.style.cursor="pointer";const title={question:T(" ajan soru soruyor"," agents have questions"),start:T(" adım başlamaya hazır"," steps are ready"),review:T(" teslim incelemeni bekliyor"," deliveries to review"),recheck:T(" kontrol yenilenmeli"," checks need a rerun"),problem:T(" işte sorun var"," tasks have problems")}[d.kind];
    sum.append(el("strong","",same.length+title),el("span","faint",T("  · aç","  · open")));box.append(sum);
    const inner=el("div","stack");inner.style.marginTop="10px";inner.append(...same.map(decisionCard));
    if(d.kind==="question")inner.prepend(button(T("Hepsini gerek yok say","Dismiss all"),async()=>{for(const x of same)await api("answered",{key:x.task});await sync(true)},"ghost"));
    if(d.kind==="start")inner.prepend(button(T("Hepsini başlat","Start all"),async()=>{for(const x of same)await api("advance",{flow:x.flow,index:x.step}).catch(()=>{});await sync(true)},"primary"));
    box.append(inner);out.push(box);
  }
  return out;
}
const DK={permission:["İzin istiyor","Asks permission"],approve:["Onayın bekleniyor","Waiting for your approval"],buffer:["Yayına hazır","Ready to publish"],rejected:["Kontrolden geçmedi","Failed review"],
  question:["Soru soruyor","Has a question"],problem:["Bir sorun oldu","Something went wrong"],review:["Teslim hazır","Delivery ready"],recheck:["Yeniden kontrol gerek","Needs a new check"],start:["Başlamaya hazır","Ready to start"]};
function decisionCard(d){
  const a=agent(d.agent),c=el("article","decision"+(["rejected","problem"].includes(d.kind)?" bad":["review","start"].includes(d.kind)?" calm":""));
  const mid=el("div");mid.append(el("div","kind",(DK[d.kind]||[d.kind])[state.lang==="en"?1:0]+(a?" · "+a.name:"")),el("div","title",d.title));
  const x=d.task&&state.tasks.find(t=>t.id===d.task);
  let detail=d.detail||"";
  if(d.kind==="permission"){const p=x?.requests?.[0]?.params;detail=p?.questions?.[0]?.question||p?.reason||p?.command||""}
  if(d.kind==="rejected"&&x){const last=[...x.messages].reverse().find(m=>m.role==="agent");detail=readable(stripHandover(last?.text||"")).split("\n").filter(Boolean).slice(-4).join(" ")}
  if(detail)mid.append(el("div","detail",readable(detail)));
  const r=el("div","row");const open=()=>openDrawer(d.task);
  if(d.kind==="permission")r.append(button(T("Aç ve yanıtla","Open"),open,"primary"));
  if(d.kind==="approve")r.append(button(T("İncele ve onayla","Review and approve"),()=>approveFlow(d.flow,d.step),"primary"));
  if(d.kind==="buffer")r.append(button(T("Gönderiyi hazırla","Prepare post"),()=>bufferForm(d.flow,d.step),"primary"));
  if(d.kind==="rejected"){r.append(button(T("Düzeltmeye gönder","Send back for fixes"),()=>sendBack(d),"primary"),button(T("Aç","Open"),open))}
  if(d.kind==="question")r.append(button(T("Yanıtla","Reply"),()=>{drawerTab="chat";openDrawer(d.task)},"primary"),button(T("Gerek yok","Dismiss"),async()=>{await api("answered",{key:d.task});await sync(true)},"ghost"));
  if(d.kind==="problem")r.append(button(T("Tekrar dene","Retry"),async()=>{await api("message",{key:d.task,text:T("Kaldığın yerden devam et.","Continue where you left off.")});await sync(true)},"primary"),button(T("Aç","Open"),open));
  if(d.kind==="review")r.append(button(T("İncele","Review"),()=>{drawerTab="files";openDrawer(d.task)},"primary"));
  if(d.kind==="recheck")r.append(button(T("Yeniden kontrol ettir","Ask for a new check"),async()=>{await api("message",{key:d.task,text:T("Kontrol ettiğin teslim güncellendi. Yeniden kontrol et.","The delivery changed. Check again.")});await sync(true)},"primary"));
  if(d.kind==="start")r.append(button(T("Başlat","Start"),async()=>{await api("advance",{flow:d.flow,index:d.step});await sync(true)},"primary"));
  c.append(d.kind==="approve"||d.kind==="buffer"?gateAv("","✓"):av(a),mid,r);return c;
}
async function sendBack(d){
  const x=state.tasks.find(t=>t.id===d.task);const last=[...(x?.messages||[])].reverse().find(m=>m.role==="agent");
  const notes=T("Kontrolcünün notları:\n","Reviewer notes:\n")+(last?.text||"")+T("\n\nBu notlara göre teslimini düzelt.","\n\nFix your delivery based on these notes.");
  const targets=(d.sources||[]).filter(k=>state.tasks.some(t=>t.id===k&&!busy(t.status)));
  if(!targets.length)throw {code:"previousStage"};
  for(const k of targets)await api("message",{key:k,text:notes});
  notice(T("Notlar ","Notes sent to ")+targets.length+T(" kişiye gönderildi. Düzeltince kontrol yeniden yapılacak."," people. The check reruns after the fixes."));await sync(true);
}
async function approveFlow(flow,index){
  const items=await api("reviewStage",{flow,index});const f=state.flows.find(x=>x.id===flow);
  const body=items.map(p=>{const box=el("div","card stack");box.append(el("strong","",p.title));const d=el("details");d.append(el("summary","",T("Teslimi oku","Read delivery")),el("div","result",readable(p.summary)));box.append(d);return box});
  modal(T("Onayla: ","Approve: ")+f.stages[index].title,[el("p","muted",T("Bu adımın girdileri aşağıda. Onaylarsan süreç devam eder.","These are the inputs. Approving lets the workflow continue.")),...body],
    [button(T("Vazgeç","Cancel"),close),button(T("Onayla","Approve"),async()=>{await api("approveStage",{flow,index,sources:items.map(p=>[p.id,p.revision])});close();await sync(true);notice(T("Onaylandı.","Approved."))},"primary")]);
}

/* ---------- drawer: task and person ---------- */
function openDrawer(id){drawer=id;if(!String(id).startsWith("agent:")&&drawerTab==="person")drawerTab="result";sig="";render()}
function closeDrawer(){drawer=null;sig="";render()}
function renderDrawer(){
  const d=$("drawer"),scrim=$("scrim");
  if(!drawer){d.hidden=true;scrim.hidden=true;return}
  d.hidden=false;scrim.hidden=false;
  if(String(drawer).startsWith("agent:"))return personDrawer(drawer.slice(6));
  const x=state.tasks.find(t=>t.id===drawer);if(!x){d.hidden=true;scrim.hidden=true;return}
  const a=agent(x.agent),hd=el("div","drawerHead"),info=el("div");
  info.append(el("h2","",x.title),el("small","muted",(a?a.name+" · "+(a.role||""):"")+" · "+engineName(x.engine)));
  hd.append(av(a),info,button("×",closeDrawer,"ghost"));
  const body=el("div","drawerBody");body.append(st(taskState(x)));
  for(const r of x.requests||[])body.append(requestBox(x,r));
  if(x.handover){const h=el("dl","handover");const rows=[["status",T("Durum","Status")],["files",T("Dosyalar","Files")],["checked",T("Nasıl kontrol etti","How checked")],["questions",T("Açık sorular","Open questions")]];
    for(const [k,l] of rows)if(x.handover[k]){h.append(el("dt","",l),el("dd","",k==="status"?({done:T("Tamam","Done"),partial:T("Kısmen","Partial"),blocked:T("Takıldı","Blocked")}[x.handover[k]]||x.handover[k]):x.handover[k]))}
    if(x.verdict)h.append(el("dt","",T("Kontrol","Review")),el("dd","",x.verdict==="pass"?T("Geçti","Passed"):T("Kaldı","Failed")));
    body.append(h)}
  const tabs=el("div","tabs");for(const [id,l] of [["result",T("Sonuç","Result")],["chat",T("Konuşma","Conversation")],["files",T("Değişiklikler","Changes")],["preview",T("Önizleme","Preview")]]){const b=el("button",drawerTab===id?"on":"",l);b.type="button";b.onclick=()=>{drawerTab=id;sig="";render()};tabs.append(b)}
  body.append(tabs);const view=el("div","stack");body.append(view);
  if(drawerTab==="result"){const last=[...x.messages].reverse().find(m=>m.role==="agent");view.append(last?el("div","result",readable(x.handover?stripHandover(last.text):last.text)):el("p","faint",busy(x.status)?T("Çalışıyor, sonuç burada görünecek.","Working. The result will appear here."):T("Henüz sonuç yok.","No result yet.")))}
  else if(drawerTab==="chat"){
    const chat=el("div","chat");chat.style.maxHeight="none";for(const m of x.messages)chat.append(el("div","msg "+m.role,m.role==="error"?(words[m.text]?t(m.text):m.text):readable(m.text)));view.append(chat);
    if(x.status!=="applied"){const c=el("div","composer"),ta=el("textarea");ta.id="taskInput";ta.rows=2;ta.placeholder=T("Ek talimat ya da yanıt yaz","Write a follow up or answer");c.append(ta,button(T("Gönder","Send"),async()=>{await api("message",{key:x.id,text:ta.value});ta.value="";if(x.handover?.questions)await api("answered",{key:x.id}).catch(()=>{});await sync(true)},"primary"));view.append(c)}
  }else if(drawerTab==="files"){view.append(el("p","faint",T("Yükleniyor…","Loading…")));api("diff",{key:x.id}).then(r=>{const out=[];out.push(el("p","muted",r.files.length?r.files.length+T(" dosya değişti"," files changed"):T("Dosya değişmedi.","No file changes.")));if(r.files.length){const ul=el("ul");r.files.forEach(f=>ul.append(el("li","",f)));out.push(ul,el("pre","",r.patch||""))}view.replaceChildren(...out)}).catch(e=>view.replaceChildren(el("p","err",errorText(e))))}
  else{view.append(el("p","faint",T("Yükleniyor…","Loading…")));api("preview",{key:x.id}).then(url=>{if(url){const f=el("iframe");f.sandbox="allow-scripts";f.src=url;view.replaceChildren(f)}else view.replaceChildren(el("p","faint",T("Bu iş için web önizlemesi yok. Sonuç sekmesine bak.","No web preview for this task. See Result.")))}).catch(e=>view.replaceChildren(el("p","err",errorText(e))))}
  const foot=el("div","drawerFoot");
  if(busy(x.status))foot.append(button(T("Durdur","Stop"),async()=>{await api("stop",{key:x.id});await sync(true)},"danger"));
  else if(x.status==="queued")foot.append(button(T("Sıradan çıkar","Remove from queue"),async()=>{await api("dequeue",{key:x.id});await sync(true)}));
  else if(x.status!=="applied"){foot.append(button(T("Başka ajana ver","Hand off"),()=>newTask(x.id)),button(T("Projeye al","Apply to project"),()=>confirmApply(x),"primary"))}
  d.replaceChildren(hd,body,foot);
}
function requestBox(x,r){
  const n=el("div","request"),p=r.params,inputs={};
  n.append(el("strong","",r.kind.includes("UserInput")?T("Ajan soruyor","The agent asks"):T("Ajan izin istiyor","The agent asks permission")));
  if(r.kind.includes("UserInput")){for(const q of p.questions){const i=el("input");i.type=q.isSecret?"password":"text";n.append(field(q.question,i));inputs[q.id]=i}}
  else{n.append(el("p","",p.reason||p.command||""));const det=el("details");det.append(el("summary","",T("Teknik ayrıntı","Technical detail")),el("pre","",JSON.stringify(p,null,2)));n.append(det)}
  const row=el("div","row"),answer=async allow=>{await api("answer",{key:x.id,request:r.key,allow,answers:Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,i.value]))});await sync(true)};
  row.append(button(r.kind.includes("UserInput")?T("Yanıtla","Reply"):T("İzin ver","Allow"),()=>answer(true),"primary"));if(!r.kind.includes("UserInput"))row.append(button(T("Reddet","Deny"),()=>answer(false)));n.append(row);return n;
}
async function confirmApply(x){
  const d=await api("diff",{key:x.id});if(!d.files.length){notice(T("Projeye alınacak dosya değişikliği yok.","No file changes to apply."));return}
  modal(T("Projeye al","Apply to project"),[el("p","",d.files.length+T(" dosya projene kopyalanacak:"," files will be copied into your project:")),el("pre","",d.files.join("\n")),el("p","faint",x.project)],
    [button(T("Vazgeç","Cancel"),close),button(T("Projeye al","Apply"),async()=>{await api("apply",{key:x.id,expected:d.digest});close();await sync(true);notice(T("Projeye alındı.","Applied."))},"primary")]);
}
function personDrawer(id){
  const a=agent(id),d=$("drawer");if(!a){drawer=null;return}
  const hd=el("div","drawerHead"),info=el("div");info.append(el("h2","",a.name),el("small","muted",a.role||""));hd.append(av(a,"l"),info,button("×",closeDrawer,"ghost"));
  const body=el("div","drawerBody"),chips=el("div","row");chips.append(el("span","chip",engineName(a.engine)));if(a.reviewer)chips.append(el("span","chip accent",T("Kontrolcü","Reviewer")));if(state.chief===id)chips.append(el("span","chip accent",T("Yönetici","Lead")));body.append(chips);
  const text=a.duty||a.description;if(text)body.append(el("p","",text));
  if(a.reviewer)body.append(el("p","muted",T("Bağımsız kontrolcü: KARAR: GEÇTİ demediği teslim bir sonraki adıma geçmez.","Independent reviewer: work it does not pass cannot move on.")));
  const mine=workTasks().filter(x=>x.agent===id).slice(0,8);
  if(mine.length){const l=el("div","list");l.append(...mine.map(taskLine));body.append(el("h3","",T("Son işleri","Recent work")),l)}
  const notes=el("details");notes.append(el("summary","",T("Ajanın notları","Agent notes")));notes.ontoggle=async()=>{if(!notes.open||notes.dataset.ok)return;notes.dataset.ok=1;const m=await api("agentMemory",{agent:id});notes.append(el("pre","",m||T("Henüz not yok. Her işin sonunda öğrendiğini buraya ekler.","No notes yet. It adds what it learns after each task.")))};body.append(notes);
  if(a.instructions){const ins=el("details");ins.append(el("summary","",T("Talimatları","Instructions")),el("pre","",a.instructions));body.append(ins)}
  const foot=el("div","drawerFoot");foot.append(button(T("Düzenle","Edit"),()=>editAgent(a)),button(T("Görev ver","Give a task"),()=>newTask(null,id),"primary"));
  d.replaceChildren(hd,body,foot);
}

/* ---------- new task ---------- */
function newTask(parent=null,personId=null){
  if(state.account!=="connected"&&state.claude!=="connected"){go("settings");notice(T("Önce ChatGPT ya da Claude hesabını bağla.","Connect ChatGPT or Claude first."));return}
  const people=roster();const who=select(people.map(a=>[a.id,a.name+" · "+(a.role||"")]),personId||people[0]?.id);
  const what=input("",T("Ne yapılsın? Ne kadar açık yazarsan o kadar iyi.","What should be done? Be specific."),true);what.rows=4;
  const eng=select([["codex","Codex",state.account!=="connected"],["claude","Claude",state.claude!=="connected"]]);
  const sync2=()=>{const a=agent(who.value);if(a){const want=a.engine==="claude"&&state.claude==="connected"?"claude":a.engine==="codex"&&state.account==="connected"?"codex":state.claude==="connected"?"claude":"codex";eng.value=want}};who.onchange=sync2;sync2();
  const parentTask=parent&&state.tasks.find(t=>t.id===parent);
  modal(parentTask?T("Başka ajana ver","Hand off"):T("Görev ver","New task"),[...(parentTask?[el("p","muted",T("Bu işin sonucu da verilecek: ","This result goes along: ")+parentTask.title)]:[]),field(T("Kime","To"),who),field(T("Görev","Task"),what),field(T("Hangi araçla","Tool"),eng,T("Ajanın varsayılan aracı seçili.","The agent's default tool is selected."))],
    [button(T("Vazgeç","Cancel"),close),button(T("Başlat","Start"),async()=>{const id=await api("create",{text:what.value,engine:eng.value,parent,agent:who.value});close();drawerTab="result";drawer=id;await sync(true)},"primary")]);
}

/* ---------- projects ---------- */
function projectMenu(){
  const items=[];
  for(const p of (state.recent||[]).filter(p=>p!==state.project).slice(0,6))items.push(button(p.split(/[\\/]/).pop(),async()=>{await api("reopen",{path:p});close();go("today")},"line"));
  const name=input("",T("Yeni projenin adı","New project name"));
  modal(T("Proje","Project"),[...(items.length?[el("h3","",T("Son projeler","Recent")),el("div","list")]:[]),field(T("Yeni proje","New project"),name,T("Agora boş bir klasör açar, ekibin orada çalışır.","Agora creates an empty folder for your team.")),
    el("div","row")],[button(T("Bilgisayardan klasör seç","Choose a folder"),async()=>{await api("pick");close();go("today")}),button(T("Oluştur","Create"),async()=>{await api("newProject",{name:name.value});close();go("today")},"primary")]);
  if(items.length)$("modalBody").querySelector(".list").append(...items);
  const ex=$("modalBody").querySelector(".row:last-child");ex.append(button(T("Örnek pazarlama ofisi","Sample marketing studio"),async()=>{await api("marketing");close();go("today")},"ghost"),button(T("Kıyı web örneği","Kıyı web sample"),async()=>{await api("example");close();go("today")},"ghost"));
}

/* ---------- flows ---------- */
function levels(f){const d=[];f.stages.forEach((s,i)=>{d[i]=s.deps.length?1+Math.max(...s.deps.map(j=>d[j]??0)):0});return d}
function flowProgress(f){const s=state.flowStatus?.[f.id]||[];const done=s.filter(x=>["done","approved","delivered"].includes(x.state)).length;return [done,f.stages.length,s]}
function flowsPage(){
  const out=[head(T("Süreçler","Workflows"),T("Bir süreç, işin kimden kime geçeceğini anlatır. Her aşamadaki işler aynı anda çalışır.","A workflow is who passes work to whom. Work in the same stage runs in parallel."),
    button(T("+ Yeni süreç","+ New workflow"),()=>builder(),"primary"))];
  if(!state.flows.length){
    const c=el("div","card stack");c.append(el("h2","",T("İlk sürecini kur","Set up your first workflow")));
    const r=el("div","stack");
    r.append(optionRow(T("Yöneticine anlat","Tell your lead"),T("Ne istediğini düz yazıyla anlat, süreci yönetici önersin.","Describe it in plain words, the lead proposes a workflow."),()=>{go("today");setTimeout(()=>$("chiefInput")?.focus(),50)}),
      optionRow(T("Hazır şablondan kur","Use a template"),T("18 kişilik pazarlama ekibi ve 3 süreç: Kampanya, Reels, Rehber.","An 18 person marketing team and 3 workflows."),async()=>{await api("addCompany");await sync(true)}),
      optionRow(T("Kendin kur","Build it yourself"),T("Adım adım: kim, ne yapacak, ne zaman.","Step by step: who, what, when."),()=>builder()));
    c.append(r);out.push(c);return out;
  }
  const g=el("div","flows");
  for(const f of [...state.flows].reverse()){
    const [done,total,s]=flowProgress(f);const b=el("button","flowCard");b.type="button";
    const top=el("div","row");top.style.justifyContent="space-between";top.append(el("h3","",f.title),el("span","faint",done+"/"+total));
    const bar=el("div","bar"),fill=el("b");fill.style.width=(total?done/total*100:0)+"%";bar.append(fill);
    const counts=el("div","row");for(const k of ["running","approve","needsYou","rejected","ready"]){const n=s.filter(x=>x.state===k).length;if(n)counts.append(st(k,lab(k)+" "+n))}
    if(f.auto)counts.append(el("span","chip accent",T("Otomatik","Auto")));
    b.append(top);if(f.brief)b.append(el("p","",f.brief));b.append(bar,counts);b.onclick=()=>{flowOpen=f.id;store.set("agoraFlow",f.id);go("flow")};g.append(b);
  }
  out.push(g);return out;
}
function optionRow(title,text,fn){const b=el("button","line");b.type="button";const m=el("span");m.append(el("strong","",title),el("small","muted",text));b.append(el("span","chip accent","→"),m,el("span"));b.onclick=async()=>{try{await fn()}catch(e){report(e)}};return b}
function flowPage(f){
  const [done,total,s]=flowProgress(f);const lv=levels(f),max=Math.max(0,...lv);
  const started=state.tasks.some(x=>x.flow===f.id)||Object.keys(f.deliveries||{}).length>0;
  const auto=el("label","toggle"),cb=el("input");cb.type="checkbox";cb.checked=!!f.auto;cb.onchange=async()=>{try{await api("flowAuto",{flow:f.id,on:cb.checked});await sync(true);notice(cb.checked?T("Otomatik: hazır olan adımlar kendiliğinden başlar, onay adımlarında durur.","Auto: ready steps start by themselves and stop at approvals."):T("Otomatik kapandı.","Auto is off."))}catch(e){report(e)}};auto.append(cb,document.createTextNode(T("Otomatik yürüt","Run automatically")));
  const ready=s.filter(x=>x.state==="ready").length;
  const acts=[auto];if(ready&&!f.auto)acts.push(button(T("Hazır olanları başlat","Start ready steps")+" ("+ready+")",async()=>{await api("startReady",{flow:f.id});await sync(true)},"primary"));
  acts.push(button(started?T("Kopyasını düzenle","Edit a copy"):T("Düzenle","Edit"),()=>builder(f,started)));
  const back=button("← "+T("Süreçler","Workflows"),()=>go("flows"),"link");
  const out=[back,head(f.title,done+"/"+total+" "+T("adım bitti","steps done"),...acts)];
  if(f.brief){const b=el("p","muted clamp",f.brief);b.title=f.brief;b.style.marginBottom="18px";out.push(b)}
  const wrap=el("div","stages");
  for(let L=0;L<=max;L++){
    const row=el("div","stage"),label=el("div","stageLabel",(L+1)+". "+T("aşama","stage")),steps=el("div","steps");
    f.stages.forEach((step,i)=>{if(lv[i]!==L)return;steps.append(stepCard(f,step,i,s[i]||{state:"waiting"}))});
    row.append(label,steps);wrap.append(row);
  }
  out.push(wrap);return out;
}
function stepCard(f,step,i,info){
  const a=agent(step.agent),gate=step.kind==="approval",b=el("button","step "+info.state+(gate?" gate":""));b.type="button";
  const who=el("div","who");
  if(gate){who.append(gateAv("s","✓"),el("span","",step.action==="buffer"?T("Senin onayın · Buffer","Your approval · Buffer"):T("Senin onayın","Your approval")))}
  else{who.append(av(a,"s"),el("span","",(a?.name||step.agent)+(a?.reviewer?" · "+T("kontrol","review"):"")))}
  b.append(who,el("div","what",step.title),st(info.state));
  if(step.deps.length){const names=step.deps.map(j=>{const s=f.stages[j];return s.kind==="approval"?T("onay","approval"):agent(s.agent)?.name||s.agent});b.append(el("div","from","← "+[...new Set(names)].join(", ")))}
  b.onclick=async()=>{try{
    if(info.task)return openDrawer(info.task);
    if(info.state==="approve")return step.action==="buffer"?bufferForm(f.id,i):approveFlow(f.id,i);
    if(info.state==="ready"){await api("advance",{flow:f.id,index:i});await sync(true);return}
    notice(info.state==="blocked"?t("reviewFailed"):T("Bu adım, önceki adımlar bitince başlar.","This step starts when the earlier steps finish."));
  }catch(e){report(e)}};
  return b;
}

/* builder: simple rows. when = after (önceki aşamadan sonra) | with (öncekiyle aynı anda) | custom */
function rowsFromFlow(f){
  const rows=[];let group=[];
  f.stages.forEach((s,i)=>{
    const deps=[...s.deps].sort((a,b)=>a-b);const sameAsGroup=JSON.stringify(deps)===JSON.stringify([...group].sort((a,b)=>a-b));
    const withPrev=i>0&&group.length&&JSON.stringify(deps)===JSON.stringify([...f.stages[group[0]].deps].sort((a,b)=>a-b));
    let when=i===0?"after":sameAsGroup?"after":withPrev?"with":"custom";
    if(when==="with")group.push(i);else group=[i];
    rows.push({who:s.kind==="approval"?(s.action==="buffer"?"#buffer":"#approve"):s.agent,title:s.title,when,deps:deps});
  });return rows;
}
function stagesFromRows(rows){
  const out=[];let group=[],groupDeps=[];
  rows.forEach((r,i)=>{
    let deps;
    if(i===0){deps=[];group=[0];groupDeps=[]}
    else if(r.when==="with"){deps=[...groupDeps];group.push(i)}
    else if(r.when==="custom"){deps=r.deps.filter(j=>j<i);group=[i];groupDeps=deps}
    else{deps=[...group];groupDeps=deps;group=[i]}
    const gate=r.who==="#approve"||r.who==="#buffer";
    out.push({title:r.title.trim(),agent:gate?(state.chief||roster()[0]?.id):r.who,deps,kind:gate?"approval":"agent",action:r.who==="#buffer"?"buffer":""});
  });return out;
}
function builder(f=null,copy=false){
  const people=roster();if(!people.length){go("team");notice(T("Önce ekibe en az bir kişi ekle.","Add someone to the team first."));return}
  const name=input(copy?(f.title+T(" (kopya)"," (copy)")):(f?.title||""),T("Örn. Haftalık Reels","E.g. Weekly Reels"));
  const brief=input(f?.brief||"",T("Amaç ve kurallar: kime, ne için, nelere dikkat edilecek","Goal and rules"),true);
  let rows=f?rowsFromFlow(f):[{who:people[0].id,title:"",when:"after",deps:[]}];
  const auto=el("input");auto.type="checkbox";auto.checked=f?!!f.auto:true;const autoL=el("label","toggle");autoL.append(auto,document.createTextNode(T("Otomatik yürüt: hazır olan adımlar kendiliğinden başlasın, onay adımlarında dursun","Run automatically: start ready steps, stop at approvals")));
  const list=el("div","builder");
  const whoOptions=[...people.map(a=>[a.id,a.name+" · "+(a.role||"")+(a.reviewer?" (kontrol)":"")]),["#approve",T("✓ Senin onayın","✓ Your approval")],["#buffer",T("✓ Onayın ve Buffer'a taslak","✓ Your approval and Buffer draft")]];
  const draw=()=>{list.replaceChildren(...rows.map((r,i)=>{
    const box=el("div","bstep");const who=select(whoOptions,r.who);who.onchange=()=>{r.who=who.value;if(r.who.startsWith("#")&&!r.title)r.title=r.who==="#buffer"?T("Onayla ve Buffer'a taslak ekle","Approve and add Buffer draft"):T("Onayla","Approve");draw()};
    const what=input(r.title,T("Ne yapacak?","What will they do?"));what.oninput=()=>r.title=what.value;
    const when=select(i===0?[["after",T("İlk adım","First step")]]:[["after",T("Öncekinden sonra","After the previous")],["with",T("Öncekiyle aynı anda","Same time as previous")],["custom",T("Seçtiklerimden sonra…","After the ones I pick…")]],i===0?"after":r.when);
    when.disabled=i===0;when.onchange=()=>{r.when=when.value;if(r.when==="custom"&&!r.deps.length)r.deps=[i-1];draw()};
    const del=button("×",()=>{rows.splice(i,1);rows.forEach(x=>x.deps=x.deps.filter(j=>j!==i).map(j=>j>i?j-1:j));draw()},"ghost");del.title=T("Adımı sil","Delete step");
    box.append(el("span","n",String(i+1)),who,what,when,del);
    if(r.when==="custom"&&i>0){const deps=el("div","deps");deps.append(el("span","faint",T("Şunlar bitince:","After:")));for(let j=0;j<i;j++){const l=el("label"),c=el("input");c.type="checkbox";c.checked=r.deps.includes(j);c.onchange=()=>{r.deps=c.checked?[...r.deps,j]:r.deps.filter(k=>k!==j)};const rr=rows[j];l.append(c,document.createTextNode((j+1)+". "+(rr.who.startsWith("#")?T("onay","approval"):agent(rr.who)?.name||"")));deps.append(l)}box.append(deps)}
    return box;
  }))};draw();
  const firstReviewer=people.find(a=>a.reviewer);
  const quick=el("div","quick");
  quick.append(button(T("+ Adım","+ Step"),()=>{rows.push({who:people[0].id,title:"",when:"after",deps:[]});draw()}),
    ...(firstReviewer?[button(T("+ Kontrol adımı","+ Review step"),()=>{rows.push({who:firstReviewer.id,title:T("Önceki teslimleri kontrol et","Check the previous deliveries"),when:"after",deps:[]});draw()})]:[]),
    button(T("+ Benim onayım","+ My approval"),()=>{rows.push({who:"#approve",title:T("Onayla","Approve"),when:"after",deps:[]});draw()}),
    button(T("+ Buffer'a taslak","+ Buffer draft"),()=>{rows.push({who:"#buffer",title:T("Onayla ve Buffer'a taslak ekle","Approve and add Buffer draft"),when:"after",deps:[]});draw()}));
  const preview=el("p","hint",T("Aynı anda çalışan adımlar aynı aşamada görünür. Kontrol adımı KALDI derse sonraki adım başlamaz.","Steps that run together share a stage. If a review step fails, the next step waits."));
  modal(f&&!copy?T("Süreci düzenle","Edit workflow"):T("Yeni süreç","New workflow"),[field(T("Süreç adı","Name"),name),field(T("Amaç","Goal"),brief),el("h3","",T("Adımlar","Steps")),list,quick,preview,autoL],
    [button(T("Vazgeç","Cancel"),close),button(T("Kaydet","Save"),async()=>{
      if(rows.some(r=>!r.title.trim()))throw {code:"invalidPlan"};
      const stages=stagesFromRows(rows);if(stages.some((s,i)=>s.action==="buffer"&&i!==stages.length-1)&&stages.some((s,i)=>s.deps.some(j=>stages[j].action==="buffer")))throw {code:"bufferLast"};
      const id=await api("plan",{title:name.value,stages,brief:brief.value,chief:state.chief,key:f&&!copy?f.id:null,revision:f&&!copy?f.revision:null});
      if(auto.checked)await api("flowAuto",{flow:id,on:true});
      close();flowOpen=id;store.set("agoraFlow",id);go("flow");
    },"primary")],true);
}

/* buffer */
async function bufferForm(flow,index){
  const linked=await api("bufferChannels");if(linked.length)return composeBuffer(flow,index,linked);
  if(onPhone)throw {code:"connectBufferDesktop"};
  const tok=el("input");tok.type="password";tok.autocomplete="off";
  modal(T("Buffer'ı bağla","Connect Buffer"),[el("p","muted",T("Buffer ayarlarından kişisel API anahtarını alıp yapıştır. Anahtar sadece bu oturumda tutulur.","Paste your personal Buffer API key. It is kept for this session only.")),field(T("Buffer API anahtarı","Buffer API key"),tok)],
    [button(T("Vazgeç","Cancel"),close),button(T("Kanallarımı getir","Load channels"),async()=>{const c=await api("bufferConnect",{token:tok.value});tok.value="";await composeBuffer(flow,index,c)},"primary")]);
}
async function composeBuffer(flow,index,channels){
  const draft=state.ops?.bufferMode!=="scheduled";
  const channel=select(channels.map(c=>[c.id,c.organization+" · "+c.displayName+" ("+c.service+")"])),body=input(await api("publicationText",{flow,index}),"",true);body.rows=8;
  const kind=select([["text",T("Sadece metin","Text only")],["image",T("Görsel","Image")],["video",T("Video / Reels","Video / Reel")]]),media=input("","https://…");
  const date=el("input");date.type="datetime-local";const mediaF=field(T("Herkese açık medya bağlantısı","Public media URL"),media);kind.onchange=()=>mediaF.hidden=kind.value==="text";kind.onchange();
  const fields=[field(T("Kanal","Channel"),channel),field(T("Metin","Text"),body),field(T("Biçim","Format"),kind),mediaF];
  if(!draft)fields.push(field(T("Tarih ve saat","Date and time"),date));
  fields.push(el("p","hint",draft?T("Gönderi Buffer'da Taslaklar'a eklenir. Sıraya almayı sen yaparsın.","The post is added to Buffer Drafts."):T("Gönderi seçtiğin saatte otomatik yayınlanır.","The post publishes automatically at that time.")));
  modal(T("Gönderiyi hazırla","Prepare post"),fields,[button(T("Vazgeç","Cancel"),close),button(T("Gözden geçir","Review"),async()=>{
    if(!draft&&!date.value)throw {code:"futureDate"};
    const r=await api("bufferReview",{flow,index,channel:channel.value,text:body.value,due:date.value?new Date(date.value).toISOString():"",media:media.value,kind:kind.value,delivery:"automatic"});
    modal(draft?T("Buffer'a taslak olarak eklensin mi?","Add as a Buffer draft?"):T("Zamanlansın mı?","Schedule it?"),[el("strong","",r.channel.displayName+" · "+r.channel.service),el("pre","",r.payload.text)],
      [button(T("Geri","Back"),()=>composeBuffer(flow,index,channels)),button(T("Onayla","Confirm"),async()=>{await api("bufferSend",{ticket:r.ticket});close();await sync(true);notice(draft?T("Buffer'a taslak eklendi.","Added to Buffer drafts."):T("Buffer'da zamanlandı.","Scheduled in Buffer."))},"primary")]);
  },"primary")]);
}

/* ---------- team ---------- */
const ROLE_TEMPLATES=[["Araştırmacı","Pazarı, rakipleri ve kaynakları araştırır.","codex",false,"research"],["Rehber yazarı","İnsanların uygulayabileceği rehberler ve metinler yazar.","claude",false,"growth"],
  ["Sosyal medya üreticisi","Post, Reels ve kısa metin fikirleri üretir.","claude",false,"growth"],["Dil editörü","Metinleri dil ve marka sesi açısından kontrol eder.","claude",true,"quality"],
  ["Tasarım denetçisi","Görselleri okunabilirlik ve tutarlılık açısından kontrol eder.","claude",true,"quality"],["Kalite kontrol","Teslimleri brief ile karşılaştırır.","claude",true,"quality"],
  ["Geliştirici","Web ve mobil kodu yazar ve test eder.","codex",false,"engineering"],["Ekip yöneticisi","İşi planlar, süreç önerir, durumu raporlar.","claude",false,"coordination"]];
function teamPage(){
  const people=roster();
  const out=[head(T("Ekip","Team"),people.length+" "+T("kişi","people")+(state.chief?" · "+T("yönetici: ","lead: ")+(agent(state.chief)?.name||""):""),
    button(T("Klasörden aktar","Import from folder"),async()=>{const k=await api("importTeam",{});notice(k.length+T(" ajan aktarıldı."," agents imported."));await sync(true)},"ghost"),
    button(T("+ Ajan ekle","+ Add agent"),()=>editAgent(null),"primary"))];
  if(!people.length){out.push(el("p","empty",T("Ekip boş. Ajan ekle ya da Süreçler'den hazır şablonu kur.","The team is empty. Add an agent or use a template in Workflows.")));return out}
  for(const [id,[tr,en]] of DEPTS){
    const members=people.filter(a=>deptOf(a)===id);if(!members.length)continue;
    const d=el("section","dept");d.append(el("h2","",state.lang==="en"?en:tr));const g=el("div","people");
    for(const a of members){const b=el("button","person");b.type="button";const m=el("span");m.append(el("strong","",a.name),el("small","",a.role||""));const r=el("div","row");r.append(el("span","chip",engineName(a.engine)));if(a.reviewer)r.append(el("span","chip accent",T("Kontrolcü","Reviewer")));if(state.chief===a.id)r.append(el("span","chip accent",T("Yönetici","Lead")));
      const busyN=workTasks().filter(x=>x.agent===a.id&&busy(x.status)).length;if(busyN)r.append(st("running",T("çalışıyor","working")));m.append(r);b.append(av(a,"l"),m);b.onclick=()=>openDrawer("agent:"+a.id);g.append(b)}
    d.append(g);out.push(d);
  }
  return out;
}
function editAgent(a){
  let avatar=a?.avatar??Math.floor(Math.random()*18);
  const name=input(a?.name||""),role=input(a?.role||"",T("Örn. Dil editörü","E.g. Editor")),duty=input(a?.duty||"",T("Ne yapar? Bir iki cümle.","What does it do?"),true);
  const eng=select([["claude","Claude"],["codex","Codex"]],a?.engine||"claude"),dept=select(DEPTS.map(([id,[tr,en]])=>[id,state.lang==="en"?en:tr]),a?deptOf(a):"unassigned");
  const rev=el("input");rev.type="checkbox";rev.checked=!!a?.reviewer;const revL=el("label","toggle");revL.append(rev,document.createTextNode(T("Kontrolcü: sadece kontrol eder, GEÇTİ ya da KALDI der","Reviewer: only checks, passes or fails")));
  const lead=el("input");lead.type="checkbox";lead.checked=!!a&&state.chief===a.id;const leadL=el("label","toggle");leadL.append(lead,document.createTextNode(T("Yöneticim bu olsun (Bugün sayfasında konuştuğun kişi)","Make this my lead")));
  const ins=input(a?.instructions||"",T("İstersen uzun talimat: üslup, kurallar, örnekler","Optional long instructions"),true);ins.rows=5;const insBox=el("details");insBox.append(el("summary","",T("Ayrıntılı talimat (isteğe bağlı)","Detailed instructions (optional)")),ins);if(a?.instructions)insBox.open=true;
  const face=el("div","avPick"),pic=()=>{const s=av({avatar,name:""},"xl");return s};let cur=pic();
  const shift=n=>{avatar=(avatar+n+18)%18;const nn=pic();cur.replaceWith(nn);cur=nn};face.append(button("‹",()=>shift(-1),"ghost"),cur,button("›",()=>shift(1),"ghost"));
  const tpl=el("div","templates");if(!a)for(const [r,d,e,rv,dp] of ROLE_TEMPLATES)tpl.append(button(r,()=>{role.value=r;duty.value=d;eng.value=e;rev.checked=rv;dept.value=dp;if(!name.value)name.focus()},"ghost"));
  modal(a?T("Ajanı düzenle","Edit agent"):T("Ajan ekle","Add agent"),[...(a?[]:[el("p","hint",T("Hazır rollerden birini seç ya da kendin yaz:","Pick a ready role or write your own:")),tpl]),face,field(T("Adı","Name"),name),field(T("Rolü","Role"),role),field(T("Ne yapar","What it does"),duty),field(T("Araç","Tool"),eng,T("Yazı, strateji ve kontrol için Claude. Kod, araştırma ve tablolar için Codex.","Claude for writing, strategy and review. Codex for code, research and sheets.")),field(T("Birim","Group"),dept),revL,leadL,insBox],
    [button(T("Vazgeç","Cancel"),close),button(T("Kaydet","Save"),async()=>{
      const id=await api("profile",{key:a?.id||null,name:name.value,role:role.value,duty:duty.value,description:a?.description||"",engine:eng.value,department:dept.value,avatar,instructions:ins.value,reviewer:rev.checked});
      const k=id||a?.id;if(lead.checked&&k)await api("operations",{chief:k});close();await sync(true);
    },"primary")]);
}

/* ---------- settings ---------- */
function settingsPage(){
  const o=state.ops;const out=[head(T("Ayarlar","Settings"))];const g=el("div","opsGrid");
  const acc=el("div","card");acc.append(el("h2","",T("Hesaplar","Accounts")));
  for(const [id,name,s] of [["codex","ChatGPT (Codex)",state.account],["claude","Claude",state.claude]]){
    const ok=s==="connected";const r=el("div","row");r.style.justifyContent="space-between";r.append(st(ok?"done":"problem",name+" · "+(ok?T("bağlı","connected"):T("bağlı değil","not connected"))));
    if(!ok&&!onPhone&&!["unavailable","claude_unavailable"].includes(s))r.append(button(T("Giriş yap","Sign in"),async()=>{await api("login",{engine:id});notice(T("Girişi tarayıcıda tamamla, sonra Kontrol et'e bas.","Finish in the browser, then press Check."))}));acc.append(r);
    if(s==="unavailable"||s==="claude_unavailable")acc.append(el("p","hint",id==="claude"?T("Claude Code kurulu değil. Terminal'de: curl -fsSL https://claude.ai/install.sh | bash","Claude Code is not installed."):T("Codex kurulu değil. Terminal'de: npm i -g @openai/codex","Codex is not installed.")))
  }
  acc.append(button(T("Kontrol et","Check"),async()=>{await api("renew");await sync(true)}));g.append(acc);
  const gen=el("div","card");gen.append(el("h2","",T("Genel","General")));const lang=select([["tr","Türkçe"],["en","English"]],state.lang);lang.onchange=async()=>{await api("settings",{lang:lang.value});await sync(true)};
  const red=el("input");red.type="checkbox";red.checked=!!state.reduce;red.onchange=async()=>{await api("settings",{reduce:red.checked});await sync(true)};const redL=el("label","toggle");redL.append(red,document.createTextNode(T("Hareketi azalt","Reduce motion")));
  gen.append(field(T("Dil","Language"),lang),redL);if(!onPhone)gen.append(button(T("Telefondan erişim","Phone access"),()=>phoneAccess()));g.append(gen);
  if(o){
    const par=select([1,2,3,4,5,6].map(n=>[String(n),String(n)]),String(o.maxParallel));par.onchange=async()=>{await api("operations",{maxParallel:Number(par.value)});notice(T("Kaydedildi.","Saved."))};
    const lim=el("div","card");lim.append(el("h2","",T("Çalışma sınırları","Limits")),field(T("Aynı anda en fazla kaç iş","Tasks at once"),par,T("Fazlası sıraya girer, biri bitince başlar.","Extra tasks wait in a queue.")));
    for(const [k,n] of [["codex","Codex"],["claude","Claude"]]){const i=el("input");i.type="number";i.min="0";i.max="500";i.value=String(o.dailyLimit[k]||0);i.onchange=async()=>{await api("operations",{dailyLimit:{[k]:Number(i.value)||0}});notice(T("Kaydedildi.","Saved."))};lim.append(field(n+T(" günlük görev sınırı (0 = yok)"," daily cap (0 = none)"),i))}
    g.append(lim);
    const use=el("div","card");use.append(el("h2","",T("Kullanım","Usage")));const tb=el("table"),h=el("tr");for(const x of ["",T("İş","Runs"),T("Dk","Min"),"Token"])h.append(el("th",x?"n":"",x));tb.append(h);
    for(const [span,l] of [["today",T("Bugün","Today")],["week",T("7 gün","7 days")]])for(const e of ["codex","claude"]){const r=o.usage[span][e],tr=el("tr");tr.append(el("td","",l+" · "+engineName(e)),el("td","n",String(r.runs)),el("td","n",String(r.minutes)),el("td","n",r.tokens?r.tokens.toLocaleString():"—"));tb.append(tr)}
    use.append(tb);g.append(use);
    const sch=el("div","card");sch.append(el("h2","",T("Zamanlanmış işler","Scheduled work")),el("p","hint",T("Agora açık ve Mac uyanıkken çalışır.","Runs while Agora is open and the Mac is awake.")));
    for(const s of o.schedules.filter(s=>s.project===state.project)){const r=el("div","row");r.style.justifyContent="space-between";r.append(el("span","",s.at+" · "+(agent(s.agent)?.name||"")+" · "+s.title),button(T("Sil","Delete"),async()=>{await api("unschedule",{key:s.id});await sync(true)},"ghost"));sch.append(r)}
    if(state.project)sch.append(button(T("+ Zamanlanmış iş","+ Scheduled work"),scheduleEditor));g.append(sch);
    const buf=el("div","card");const mode=select([["draft",T("Sadece taslak (önerilen)","Drafts only")],["scheduled",T("Zamanlanmış gönderi","Scheduled post")]],o.bufferMode);mode.onchange=async()=>{await api("operations",{bufferMode:mode.value});notice(T("Kaydedildi.","Saved."))};
    buf.append(el("h2","","Buffer"),field(T("Yayın adımı","Publishing"),mode));g.append(buf);
    const rules=el("div","card");const ta=input(o.rules,"",true);ta.rows=7;rules.append(el("h2","",T("Ofis kuralları","Office rules")),el("p","hint",T("Her işin başına eklenir.","Added to every task.")),ta,button(T("Kaydet","Save"),async()=>{await api("operations",{rules:ta.value});notice(T("Kaydedildi.","Saved."))},"primary"));g.append(rules);
  }
  out.push(g);return out;
}
function scheduleEditor(){
  const what=input("",T("Örn. Dünkü işleri özetle","E.g. Summarise yesterday"),true),who=select(roster().map(a=>[a.id,a.name]),state.chief),at=el("input");at.type="time";at.value="09:30";
  const DAYS=[["Pzt","Mon"],["Sal","Tue"],["Çar","Wed"],["Per","Thu"],["Cum","Fri"],["Cmt","Sat"],["Paz","Sun"]];const days=el("div","days");const checks=DAYS.map(([tr,en],i)=>{const l=el("label"),c=el("input");c.type="checkbox";c.checked=i<5;l.append(c,document.createTextNode(state.lang==="en"?en:tr));days.append(l);return c});
  modal(T("Zamanlanmış iş","Scheduled work"),[field(T("İş","Task"),what),field(T("Kim","Who"),who),field(T("Saat","Time"),at),field(T("Günler","Days"),days)],[button(T("Vazgeç","Cancel"),close),button(T("Kaydet","Save"),async()=>{await api("schedule",{title:what.value,agent:who.value,at:at.value,days:checks.map((c,i)=>c.checked?i:-1).filter(i=>i>=0)});close();await sync(true)},"primary")]);
}
function phonePair(){
  if($("dialog").open&&$("pairCode"))return;const code=el("input");code.id="pairCode";code.inputMode="numeric";code.maxLength=8;code.placeholder="00000000";
  modal(T("Agora'ya bağlan","Connect to Agora"),[el("p","muted",T("Bilgisayardaki Agora'da Ayarlar → Telefondan erişim'i aç, oradaki 8 rakamı gir.","On your computer open Settings → Phone access and enter the 8 digits.")),field(T("Kod","Code"),code)],[button(T("Bağlan","Connect"),async()=>{const tok=await api("pair",{code:code.value.trim()});key=tok;store.set("agoraPhone",tok);close();await sync(true)},"primary")]);
}
async function phoneAccess(info){
  info=info||await api("phoneStatus");
  if(!info.url){const ifs=select((info.interfaces||[]).map(i=>[i,i]));
    modal(T("Telefondan erişim","Phone access"),[el("p","muted",T("Telefon aynı Wi-Fi'da olmalı. Dışarıdan bağlanmak için iki cihaza Tailscale kur, onun adresini seç.","Your phone must be on the same Wi-Fi. For outside access install Tailscale on both and pick its address.")),...(info.interfaces?.length?[field(T("Ağ adresi","Network address"),ifs)]:[el("p","err",t("noNetwork"))])],
      [button(T("Kapat","Close"),close),...(info.interfaces?.length?[button(T("Bağlantı oluştur","Create link"),async()=>phoneAccess(await api("phoneStart",{address:ifs.value})),"primary")]:[])]);return}
  const url=input(info.url);url.readOnly=true;
  modal(T("Telefondan erişim","Phone access"),[field(T("Telefonda aç","Open on your phone"),url),...(info.code?[el("p","hint",T("Tek kullanımlık kod · 10 dakika","One-time code · 10 minutes")),el("strong","pairDigits",info.code)]:[]),el("p","hint",T("Eşleşen cihaz: ","Paired devices: ")+info.devices)],
    [button(T("Erişimi kapat","Stop sharing"),async()=>{await api("phoneStop");close()}),button(T("Yeni kod","New code"),async()=>phoneAccess(await api("phoneCode"))),button(T("Tamam","Done"),close,"primary")]);
}

/* ---------- boot ---------- */
$("modalForm").onsubmit=e=>e.preventDefault();$("projectBtn").onclick=projectMenu;$("newTaskBtn").onclick=()=>newTask();$("closeModal").onclick=close;$("scrim").onclick=closeDrawer;
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&drawer&&!$("dialog").open)closeDrawer()});
async function tick(){if(onPhone&&!key){phonePair();return}if(polling)return;polling=true;try{await sync()}catch(e){if(e?.code!=="pairRequired")report(e)}finally{polling=false}}
tick();setInterval(tick,1200);
if(!onPhone)window.addEventListener("pagehide",()=>{fetch("/action",{method:"POST",keepalive:true,headers:{"Content-Type":"application/json","X-Studio-Key":key},body:JSON.stringify({method:"windowClosed"})}).catch(()=>{})});
