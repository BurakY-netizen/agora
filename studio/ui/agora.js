"use strict";
/* Agora 0.7: Projeler solda. Her projede Pano (ne istiyorsun, senden bekleyenler, süreçlerin durumu), Süreçler (aşama aşama), Ekip, Çıktılar. */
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
let page=store.get("agoraPage")||"board",flowOpen=store.get("agoraFlow")||null,drawer=null,drawerTab="result",sig="",polling=false;
const t=k=>(words[k]||[k,k])[state.lang==="en"?1:0];
const T=(tr,en)=>state.lang==="en"?en:tr;
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined&&txt!==null)n.textContent=txt;return n};
const busy=s=>["starting","running","waiting","applying"].includes(s);
const stripHandover=x=>(x||"").replace(/\n#{1,4}\s*Teslim\s*\n[\s\S]*$/i,"").trim();
const stripInsight=x=>(x||"").replace(/`?★ Insight[^\n]*\n[\s\S]*?\n`?─{8,}`?/g,"").replace(/\n{3,}/g,"\n\n").trim();
const readable=x=>(x||"").replace(/\[([^\]]+)\]\(<?[^)]+>?\)/g,"$1").replaceAll(String.fromCharCode(96),"");
let noticeTimer;
function notice(text,undo){const n=$("notice");n.replaceChildren(el("span","",text));if(undo){n.append(button(T("Geri al","Undo"),async()=>{n.hidden=true;await undo()},"link"))}n.hidden=false;n.classList.remove("enter");void n.offsetWidth;n.classList.add("enter");clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>n.hidden=true,undo?9000:6000)}
/* small feel-good motion: only on real changes, short, never blocks, off with reduced motion */
const motion={seen:new Set(),prev:new Map(),ready:false,stagger:0};
const calmMotion=()=>!!state.reduce||matchMedia("(prefers-reduced-motion: reduce)").matches;
function enter(node,key){if(!motion.seen.has(key)){motion.seen.add(key);if(motion.ready&&!calmMotion()){node.classList.add("enter");node.style.setProperty("--i",String(Math.min(motion.stagger++,6)))}}return node}
function was(key,value){const before=motion.prev.get(key);motion.prev.set(key,value);return motion.ready?before:value}
function burst(node){if(calmMotion()||!node)return;const b=el("span","burst");for(let i=0;i<12;i++){const d=el("i");d.style.setProperty("--a",(i*30)+"deg");d.style.setProperty("--c","var(--hue"+(i%6)+")");b.append(d)}node.append(b);setTimeout(()=>b.remove(),900)}
const DONE_STATES=["done","approved","delivered"];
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
const MODEL_NAME={opus:"Opus",sonnet:"Sonnet",haiku:"Haiku"};
const engineModel=a=>engineName(a.engine)+(a.model?" · "+(MODEL_NAME[a.model]||a.model):"");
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
  partial:["Kısmen teslim","Partial"],approve:["Onayını bekliyor","Awaiting approval"],approved:["Onaylandı","Approved"],delivered:["Buffer'a gitti","Sent to Buffer"]};
const lab=s=>(LABEL[s]||[s,s])[state.lang==="en"?1:0];
function taskState(x){if(!x)return "waiting";if(x.status==="waiting")return "needsYou";if(["starting","running","applying"].includes(x.status))return "running";if(x.status==="ready")return "done";if(["failed","interrupted"].includes(x.status))return "problem";return x.status}
function st(s,text){const n=el("span","st "+s);n.append(el("i"));if(text!=="")n.append(document.createTextNode(text===undefined?lab(s):text));return n}
const workTasks=()=>state.tasks.filter(x=>!x.chat);

/* ---------- words for people ---------- */
const NEEDS_LABEL={waiting:["Bekliyor","Waiting"],ready:["Başlamaya hazır","Ready to start"],running:["Çalışıyor","Working"],queued:["Sırada","Queued"],needsYou:["Senden izin bekliyor","Needs your OK"],
  done:["Bitti","Done"],approved:["Onaylandı","Approved"],delivered:["Buffer'a eklendi","Added to Buffer"],approve:["Onayını bekliyor","Needs your approval"],rejected:["Kontrolden geçmedi","Failed review"],
  blocked:["Kontrol bekliyor","Waiting on review"],stale:["Yeniden kontrol edilecek","Will be rechecked"],problem:["Durdu","Stopped"],partial:["Kısmen teslim, kararını bekliyor","Partial, needs your call"]};
const say=s=>(NEEDS_LABEL[s]||LABEL[s]||[s,s])[state.lang==="en"?1:0];
const who=id=>agent(id)?.name||T("Biri","Someone");
function stepWho(f,j){const s=f.stages[j];return s.kind==="approval"?T("senin onayın","your approval"):who(s.agent)}
/* one plain sentence explaining why a step is in its state */
function stepReason(f,i,info){
  const step=f.stages[i],x=info.task&&state.tasks.find(t=>t.id===info.task),st=state.flowStatus?.[f.id]||[];
  const open=step.deps.filter(j=>!["done","approved","delivered"].includes(st[j]?.state));
  switch(info.state){
    case "waiting":return open.length?T("Önce bitmesi gereken: ","First needs: ")+[...new Set(open.map(j=>stepWho(f,j)))].join(", "):T("Önceki adımları bekliyor.","Waiting for earlier steps.");
    case "ready":return f.auto?T("Birazdan kendiliğinden başlar.","Starts by itself shortly."):T("Önceki adımlar bitti, başlatabilirsin.","Earlier steps are done. You can start it.");
    case "queued":return T("Sırada. Aynı anda en fazla ","Queued. At most ")+(state.ops?.maxParallel||2)+T(" iş çalışıyor."," tasks run at once.");
    case "running":return x?.activity?T("Çalışıyor: ","Working: ")+x.activity:T("Çalışıyor.","Working.");
    case "needsYou":return T("Devam etmek için senden izin istiyor.","Needs your OK to continue.");
    case "done":return x?.handover?.status==="partial"?T("Bitti, ama kısmen tamamladığını söylüyor.","Done, but says it is partial."):x?.handover?.status==="blocked"?T("Bitti, ama takıldığını söylüyor.","Done, but says it got stuck."):T("Bitti. Çıktısı hazır.","Done. Output is ready.");
    case "partial":{const q=(x?.handover?.questions||"").trim();if(x?.missing?.length&&!["partial","blocked"].includes(x?.handover?.status))return T("Beklenen dosya çıkmadı: ","Expected file is missing: ")+x.missing.join(", ")+T(". Eksikle devam edersen ona bağlı adımlar başlar.",". If you continue as is, the steps after it start.");return (x?.handover?.status==="blocked"?T("Takıldığını söylüyor. ","Says it got stuck. "):T("Bir kısmını bitirdiğini söylüyor. ","Says only part is done. "))+(q&&!/^(yok|none|-)\.?$/i.test(q)?T("Eksik: ","Missing: ")+q+" ":"")+T("Eksikle devam edersen ona bağlı adımlar başlar.","If you continue as is, the steps after it start.")}
    case "approve":return T("Önceki adımlar bitti. Devam etmesi için onayın gerekiyor.","Earlier steps are done. Needs your approval.");
    case "approved":return T("Onayladın.","You approved it.");
    case "delivered":return info.delivery==="scheduled"?T("Buffer'da zamanlandı","Scheduled in Buffer")+(info.due?": "+new Date(info.due).toLocaleString(state.lang==="en"?"en-GB":"tr-TR",{day:"numeric",month:"long",hour:"2-digit",minute:"2-digit"}):"")+T(". Paylaşım o saatte çıkar.",". It goes out then."):T("Buffer'a taslak olarak eklendi. Paylaşılması için Buffer'dan sıraya alman gerekiyor.","Added to Buffer as a draft. Queue it in Buffer to publish.");
    case "rejected":{const r=x?.fixRounds||0;const fixing=(x?.sources||[]).some(([k])=>{const z=state.tasks.find(t=>t.id===k);return z&&(busy(z.status)||z.status==="queued")});
      if(fixing)return T("Geçirmedi. ","Did not pass. ")+[...new Set((x.sources||[]).map(([k])=>who(state.tasks.find(t=>t.id===k)?.agent)))].join(", ")+T(" notlara göre düzeltiyor, bitince yeni dosyalarla yeniden kontrol edilecek (tur "," is fixing it. It is rechecked with the new files after (round ")+r+"/2).";
      if(f.auto&&r<2)return T("Geçirmedi. Notlar düzeltme için geri gönderildi, düzelince yeniden kontrol edecek (","Did not pass. Notes went back for fixes, it rechecks after (")+(r||1)+"/2).";
      return f.auto?T("İki düzeltme turundan sonra da geçirmedi. Karar senin: notları oku, düzeltmeye gönder ya da süreci düzenle.","Still failing after two rounds. Your call: read the notes, send back or edit the workflow."):T("Kontrolcü bu işi geçirmedi. Notları okuyup düzeltmeye gönderebilirsin.","The reviewer did not pass this. Read the notes and send it back.")}
    case "blocked":return T("Önceki iş kontrolden geçmedi. Düzeltilince devam eder.","An earlier step failed review. Continues after the fix.");
    case "stale":return T("Kontrol ettiği iş değişti, yeniden kontrol edecek.","The work changed. It will check again.");
    case "problem":return x?.status==="stopped"?T("Durduruldu. Yeniden başlatabilirsin.","Stopped. You can restart it."):x?.status==="interrupted"?T("Agora kapanınca yarıda kaldı. Yeniden başlatabilirsin.","Interrupted when Agora closed. Restart it."):T("Bir hata oldu. Yeniden başlatabilirsin.","Something went wrong. Restart it.");
  }
  return "";
}
function permissionText(x,r){
  const p=r?.params||{},tool=p.tool||"",cmd=p.input?.command||p.command||"";
  if(r?.kind?.includes("UserInput"))return [T("sana bir soru soruyor","has a question for you"),p.questions?.[0]?.question||""];
  if(/WebFetch|WebSearch/.test(tool))return [T("bir web sayfasına bakmak istiyor","wants to open a web page"),p.input?.url||p.input?.query||""];
  if(/Write|Edit/.test(tool)||r?.kind?.includes("fileChange"))return [T("bir dosyayı değiştirmek istiyor","wants to change a file"),p.input?.file_path||p.reason||""];
  if(cmd||/Bash/.test(tool)||r?.kind?.includes("command"))return [T("bilgisayarda bir komut çalıştırmak istiyor","wants to run a command"),cmd||p.reason||""];
  return [T("bir şey yapmak için izin istiyor","asks permission"),p.reason||tool];
}

/* ---------- shell ---------- */
function shell(){
  const pl=$("projects"),cur=state.project;
  const items=(state.projects||[]).filter(p=>p.exists).map(p=>{
    const b=el("button","proj"+(p.path===cur?" on":""));b.type="button";b.title=p.path;
    b.append(el("span","pname",p.name));const meta=el("span","pmeta");const w=p.path===cur?mustDecide().length:p.waiting;if(w){const c=el("span","count",String(w));if(p.path===cur){const b4=was("count:"+cur,w);if(b4!==w&&w>b4)c.classList.add("bump")}meta.append(c)}else if(p.working)meta.append(st("running",""));b.append(meta);
    b.onclick=async()=>{if(p.path===cur)return;try{await api("reopen",{path:p.path});page="board";store.set("agoraPage","board");drawer=null;await sync(true)}catch(e){report(e)}};
    const wrap=el("div","projWrap");wrap.append(b);
    if(p.path===cur){const nav=el("nav","sub");const dec=mustDecide().length;
      for(const [id,label,n] of [["board",T("Pano","Board"),dec],["flows",T("Süreçler","Workflows")],["team",T("Ekip","Team")],["outputs",T("Çıktılar","Outputs")]]){const n2=el("button",(page===id||(id==="flows"&&page==="flow"))?"on":"");n2.type="button";n2.append(el("span","",label));if(n)n2.append(el("span","count",String(n)));n2.onclick=()=>go(id);nav.append(n2)}
      wrap.append(nav)}
    return wrap;
  });
  pl.replaceChildren(...items,button(T("+ Yeni proje","+ New project"),projectMenu,"ghost newProj"));
  $("projHead").textContent=T("Projeler","Projects");
  const help=$("helpBtn");help.textContent=T("Agora nasıl çalışır?","How Agora works");help.onclick=showHelp;
  const set=$("settingsBtn");set.textContent=T("Ayarlar","Settings");set.classList.toggle("on",page==="settings");set.onclick=()=>go("settings");
  const acc=(name,s)=>st(s==="connected"?"done":"problem",name+" "+(s==="connected"?T("bağlı","connected"):T("bağlı değil","not connected")));
  $("foot").replaceChildren(acc("ChatGPT",state.account),acc("Claude",state.claude),el("span","faint","Agora "+(state.version||"")));
}
function go(p){page=p;store.set("agoraPage",p);sig="";render();window.scrollTo(0,0)}

async function sync(force=false){
  const next=await api("state");state=next;
  if(drawer&&!String(drawer).includes(":")&&!state.tasks.some(x=>x.id===drawer))drawer=null;
  if(!["board","flows","flow","team","outputs","settings"].includes(page))page="board";
  const s=JSON.stringify([state,page,flowOpen,drawer,drawerTab]);
  if(force||s!==sig){sig=s;render()}
}
function render(){
  document.documentElement.lang=state.lang;document.body.classList.toggle("reduce",!!state.reduce);
  const th=state.theme||"dark";document.documentElement.dataset.theme=th==="system"?(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):th;
  motion.stagger=0;
  shell();
  const a=document.activeElement,keep=a&&a.id?{id:a.id,v:a.value,s:a.selectionStart}:null;
  const m=$("main");
  if(!state.project&&page!=="settings")m.replaceChildren(...welcome());
  else if(page==="flows")m.replaceChildren(...flowsPage());
  else if(page==="flow"&&state.flows.some(f=>f.id===flowOpen))m.replaceChildren(...flowPage(state.flows.find(f=>f.id===flowOpen)));
  else if(page==="team")m.replaceChildren(...teamPage());
  else if(page==="outputs")m.replaceChildren(...outputsPage());
  else if(page==="settings")m.replaceChildren(...settingsPage());
  else m.replaceChildren(...boardPage());
  if(keep){const n=$(keep.id);if(n&&n!==document.activeElement){if(typeof keep.v==="string")n.value=keep.v;n.focus();try{n.setSelectionRange(keep.s,keep.s)}catch{}}}
  renderDrawer();
  if(state.project)motion.ready=true;
}
function head(title,sub,...actions){const h=el("div","head"),l=el("div");l.append(el("h1","",title));if(sub)l.append(el("p","sub",sub));const r=el("div","row");r.append(...actions);h.append(l,r);return h}
function sec(title,hint){const s=el("section"),h=el("div","sectionHead");h.append(el("h2","",title));if(hint)h.append(el("span","faint",hint));s.append(h);return s}
const projectName=()=>(state.project||"").split(/[\\/]/).pop();

/* ---------- welcome ---------- */
function welcome(){
  const c=el("div","card stack");
  c.append(el("h2","",T("Mini şirketine hoş geldin","Welcome to your mini company")),el("p","muted",T("Agora'da yapay zekâ ajanlarından bir ekip kurar, işleri onlara verirsin. Her proje ayrı bir iştir ve kendi klasöründe çalışır.","Build a team of AI agents and hand them work. Each project is separate and has its own folder.")));
  const r=el("div","row");r.append(button(T("Proje oluştur","Create a project"),projectMenu,"primary"));c.append(r);return [head("Agora"),c];
}

/* ---------- help ---------- */
function showHelp(){
  const items=[
    [T("Proje","Project"),T("Bir iş alanı. Kendi ekibi, süreçleri ve Mac'inde bir klasörü olur. Yeni projeler Belgeler › Agora içinde açılır. Panodaki \"Proje klasörünü aç\" klasörü Finder'da gösterir.","A work area with its own team, workflows and a folder on your Mac. New projects live in Documents › Agora.")],
    [T("Ajan","Agent"),T("Ekibindeki bir kişi. Bir rolü ve talimatı var. İşi Claude ya da Codex yapar, senin hesabınla.","A team member with a role and instructions. Claude or Codex does the work with your account.")],
    [T("Süreç","Workflow"),T("İşin kimden kime geçtiği. Aşama aşama ilerler, aynı aşamadaki işler aynı anda yapılır. Otomatik yürüt açıksa hazır olan adım kendiliğinden başlar.","How work passes between people, stage by stage. With auto on, ready steps start by themselves.")],
    [T("Dosyalar nerede?","Where are the files?"),T("Her iş, projenin ayrı bir kopyasında çalışır. Böylece bir ajan projeni bozamaz. Bir işin dosyalarını görmek için işi aç, \"Dosyaları göster\"e bas. Beğendiysen \"Proje klasörüne kaydet\" ile asıl klasöre kopyalanır.","Each task works in its own copy of the project so it cannot break it. Open a task and press Show files. Save to project folder copies them into the real folder.")],
    [T("Sonraki adım ne görür?","What does the next step see?"),T("Önceki adımın yazdığı dosyaları ve son mesajını. Bu yüzden süreçteki herkes aynı dosyalar üzerinde ilerler.","The files and last message of the earlier steps.")],
    [T("Kontrol","Review"),T("Kontrolcü bir işi geçirmezse, otomatik modda notlar işi yapan kişiye gider ve düzeltir, sonra yeniden kontrol edilir. İki turda da geçmezse karar sana gelir.","If a reviewer fails a step, in auto mode the notes go back for fixes and it is checked again. After two rounds you decide.")],
    [T("Senden bekleyenler","Waiting for you"),T("Sadece senin yapabileceğin şeyler: izin, onay, soru, yarıda kalan iş. Her birinin yanında tek düğme var.","Only things you must do: permissions, approvals, questions, stopped work.")],
    [T("Güvenlik","Safety"),T("Ajanlar para harcamaz, hiçbir şey yayınlamaz. Buffer'a sadece taslak eklenir, onu da sen onaylarsın.","Agents never spend money or publish. Buffer gets drafts only, after your approval.")]];
  const list=el("dl","handover");for(const [k,v] of items)list.append(el("dt","",k),el("dd","",v));
  modal(T("Agora nasıl çalışır?","How Agora works"),[list],[button(T("Anladım","Got it"),close,"primary")]);
}

/* ---------- board ---------- */
const mustDecide=()=>(state.decisions||[]).filter(d=>d.kind!=="start");
function flowNow(f){
  const st=state.flowStatus?.[f.id]||[];const done=st.filter(x=>["done","approved","delivered"].includes(x.state)).length;
  const order=["needsYou","approve","rejected","problem","running","queued","stale","ready","blocked"];
  let now=null;for(const k of order){const i=st.findIndex(x=>x.state===k);if(i>=0){now=[i,k];break}}
  const next=st.findIndex(x=>x.state==="waiting");
  return {done,total:f.stages.length,now,next,finished:done===f.stages.length};
}
function boardPage(){
  const decs=state.decisions||[],flows=[...state.flows].reverse();
  const working=state.tasks.filter(x=>!x.chat&&(busy(x.status)||x.status==="queued")).length;
  const must=mustDecide(),starts=decs.filter(d=>d.kind==="start");
  const parts=[must.length?must.length+T(" iş senden karar bekliyor"," things need you"):T("Senden bekleyen bir şey yok","Nothing needs you"),working?working+T(" iş çalışıyor"," working"):T("şu an çalışan iş yok","nothing running")];
  const out=[head(projectName(),parts.join(" · "),...(onPhone?[]:[button(T("Proje klasörünü aç","Open project folder"),async()=>{await api("reveal",{})},"ghost")]),button(T("Tek görev ver","Single task"),()=>newTask(),"ghost"))];
  out.push(askBar());
  const s1=sec(T("Senden bekleyenler","Waiting for you"));const list=el("div","stack");
  list.append(...(must.length?groupedDecisions(must):[el("p","calm good",T("Şu an senin yapman gereken bir şey yok. Ekip çalışıyor.","Nothing needs you right now. The team is working."))]));s1.append(list);out.push(s1);
  if(starts.length){const s1b=sec(T("Başlatabileceklerin","Ready to start"),T("isteğe bağlı","optional"));const l2=el("div","stack");l2.append(...groupedDecisions(starts));s1b.append(l2);out.push(s1b)}
  const s2=sec(T("Süreçler","Workflows"),flows.length?"":T("henüz yok","none yet"));
  if(flows.length){const l=el("div","list");for(const f of flows)l.append(flowRow(f));s2.append(l)}
  else s2.append(el("p","calm",T("Yukarıya ne yaptırmak istediğini yaz, yönetici bir süreç önersin. Ya da Süreçler sayfasından hazır şablon kur.","Write what you want above and the lead proposes a workflow, or use a template on the Workflows page.")));
  out.push(s2);
  const singles=state.tasks.filter(x=>!x.chat&&!x.flow).slice(0,5);
  if(singles.length){const s3=sec(T("Tek görevler","Single tasks"));const l=el("div","list");singles.forEach(x=>l.append(taskRow(x)));s3.append(l);out.push(s3)}
  return out;
}
function flowRow(f){
  const n=flowNow(f),b=el("button","frow");b.type="button";
  const left=el("div");const t=el("div","ftitle");t.append(el("strong","",f.title));if(f.auto)t.append(el("span","chip auto",T("otomatik","auto")));left.append(t);
  const lines=el("div","fnow");
  if(n.finished)lines.append(el("span","",T("Tamamlandı.","Finished.")));
  else if(n.now){const [i,k]=n.now,s=f.stages[i];const line=el("span");line.append(st(k,""),document.createTextNode((s.kind==="approval"?T("Senin onayın","Your approval"):who(s.agent))+": "+s.title+" · "+say(k)));lines.append(line)}
  else lines.append(el("span","faint",T("Henüz başlamadı.","Not started yet.")));
  if(!n.finished&&n.next>=0){const s=f.stages[n.next];lines.append(el("span","faint",T("Sırada: ","Next: ")+(s.kind==="approval"?T("senin onayın","your approval"):who(s.agent))+" · "+s.title))}
  const pct=n.total?n.done/n.total*100:0,before=was("bar:"+f.id,pct);
  const bar=el("div","bar"),fill=el("b");bar.append(fill);const lab=el("span","barNum",n.done+"/"+n.total);
  if(before!==pct&&before!==undefined&&!calmMotion()){fill.style.width=before+"%";requestAnimationFrame(()=>requestAnimationFrame(()=>{fill.style.width=pct+"%";fill.classList.add("grow")}))}else fill.style.width=pct+"%";
  if(n.finished)b.classList.add("finished");
  const right=el("div","barBox");right.append(bar,lab);left.append(lines);
  b.append(left,right);if(n.finished&&before!==undefined&&before<100)setTimeout(()=>burst(right),300);b.onclick=()=>{flowOpen=f.id;store.set("agoraFlow",f.id);go("flow")};return b;
}
function taskRow(x){
  const b=el("button","trow");b.type="button";const mid=el("span");mid.append(el("strong","",x.title),el("small","faint",who(x.agent)+" · "+say(taskState(x))));
  b.append(av(agent(x.agent),"s"),mid,st(taskState(x),""));b.onclick=()=>openDrawer(x.id);return b;
}

/* ask bar + chief drawer */
const FLOW_RE=/```agora-flow\s*([\s\S]*?)```/;
const dismissed=()=>{try{return JSON.parse(store.get("agoraDismissed")||"[]")}catch{return []}};
function lastProposal(){
  const x=state.tasks.find(t=>t.id===state.chiefTask);if(!x)return null;
  const m=[...x.messages].reverse().find(m=>m.role==="agent");const match=m?.text.match(FLOW_RE);if(!match)return null;
  try{const p=JSON.parse(match[1]);if(state.flows.some(f=>f.title===p.title)||dismissed().includes(p.title))return null;return p}catch{return null}
}
function askBar(){
  const c=el("div","ask"),boss=agent(state.chief),x=state.tasks.find(t=>t.id===state.chiefTask);
  const ta=el("input");ta.id="askInput";ta.placeholder=T("Ekibine ne yaptırmak istiyorsun? Örn. bu hafta 2 Reels hazırlansın","What should your team do? E.g. prepare 2 Reels this week");
  const send=button(T("Yöneticiye anlat","Tell the lead"),async()=>{if(!ta.value.trim())throw {code:"empty"};await api("askChief",{text:ta.value});ta.value="";drawer="chief:";await sync(true)},"primary");
  ta.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();send.click()}};
  const row=el("div","askRow");row.append(av(boss,"s"),ta,send);c.append(row);
  const p=lastProposal();
  if(p){const n=el("div","askNote");n.append(el("span","",(boss?.name||T("Yönetici","The lead"))+T(" bir süreç önerdi: "," proposed a workflow: ")),el("strong","",(p.title||"")+" ("+(p.steps||[]).length+T(" adım)"," steps)")),button(T("İncele","Review"),()=>{drawer="chief:";sig="";render()},"link"));c.append(n)}
  else if(x&&(busy(x.status)||x.status==="queued")){const n=el("div","askNote");n.append(el("span","",(boss?.name||"")+T(" düşünüyor…"," is thinking…")),button(T("Aç","Open"),()=>{drawer="chief:";sig="";render()},"link"));c.append(n)}
  else if(x){const n=el("div","askNote faint");n.append(button(T("Yöneticiyle konuşmayı aç","Open the chat with the lead"),()=>{drawer="chief:";sig="";render()},"link"));c.append(n)}
  return c;
}
function chiefDrawer(){
  const d=$("drawer"),boss=agent(state.chief),x=state.tasks.find(t=>t.id===state.chiefTask);
  const hd=el("div","drawerHead"),info=el("div");info.append(el("h2","",boss?.name||T("Yönetici","Lead")),el("small","muted",T("Ne istediğini anlat, ekipten kişileri seçip süreci kursun.","Describe the goal. It picks people and sets up the workflow.")));
  hd.append(av(boss),info,button("×",closeDrawer,"ghost"));
  const body=el("div","drawerBody"),chat=el("div","chat");chat.style.maxHeight="none";let proposal=null;
  for(const m of x?.messages||[]){
    if(m.role==="agent"){const match=m.text.match(FLOW_RE);const text=readable(stripInsight(m.text.replace(FLOW_RE,"")));if(text)chat.append(el("div","msg agent",text));
      if(match){try{proposal=JSON.parse(match[1])}catch{proposal=null}}else proposal=null}
    else chat.append(el("div","msg "+(m.role==="user"?"user":"error"),m.role==="error"?(words[m.text]?t(m.text):m.text):m.text));
  }
  if(x&&(busy(x.status)||x.status==="queued"))chat.append(el("p","typing",T("Yazıyor…","Writing…")));
  if(!x)chat.append(el("p","faint",T("Henüz konuşma yok. Aşağıya yaz.","No messages yet. Write below.")));
  body.append(chat);if(proposal)body.append(proposalCard(proposal));
  const foot=el("div","drawerFoot composer"),ta=el("textarea");ta.id="chiefInput";ta.rows=2;ta.placeholder=T("Yaz…","Write…");
  const send=button(T("Gönder","Send"),async()=>{if(!ta.value.trim())throw {code:"empty"};await api("askChief",{text:ta.value});ta.value="";await sync(true)},"primary");
  ta.onkeydown=e=>{if(e.key==="Enter"&&(e.metaKey||e.ctrlKey)){e.preventDefault();send.click()}};
  foot.append(button(T("Yeni konuşma","New chat"),async()=>{await api("newChiefChat");await sync(true)},"ghost"),ta,send);
  d.replaceChildren(hd,body,foot);requestAnimationFrame(()=>body.scrollTop=body.scrollHeight);
}
function proposalToStages(p){
  const team=roster().map(a=>a.id),gate=state.chief||team[0];
  const steps=(p.steps||[]).map((s,i)=>{const kind=s.kind==="buffer"||s.kind==="approval"?"approval":"agent";
    return {title:String(s.title||"").trim(),agent:kind==="agent"?s.agent:gate,deps:(s.after||[]).filter(j=>Number.isInteger(j)&&j>=0&&j<i),kind,action:s.kind==="buffer"?"buffer":""}});
  return {steps,bad:steps.filter(s=>s.kind==="agent"&&!team.includes(s.agent))};
}
function proposalCard(p){
  const c=el("div","proposal"),{steps,bad}=proposalToStages(p);
  c.append(el("strong","",T("Önerilen süreç: ","Proposed workflow: ")+(p.title||"")));if(p.brief)c.append(el("p","muted",p.brief));
  const ol=el("ol");steps.forEach(s=>ol.append(el("li","",(s.kind==="approval"?(s.action?T("Sen onaylarsın, Buffer'a taslak eklenir","You approve, then a Buffer draft"):T("Sen onaylarsın","You approve")):who(s.agent)+": "+s.title))));c.append(ol);
  if(bad.length)c.append(el("p","err",T("Ekipte olmayan kişi var: ","Not in the team: ")+bad.map(s=>s.agent).join(", ")));
  const made=state.flows.find(f=>f.title===(p.title||""));const r=el("div","row");
  if(made){r.append(el("span","chip accent",T("Kuruldu","Created")),button(T("Süreci aç","Open"),()=>{flowOpen=made.id;store.set("agoraFlow",made.id);drawer=null;go("flow")},"link"))}
  else r.append(button(T("Kur ve başlat","Create and start"),async()=>{if(bad.length)throw {code:"invalidPlan"};const id=await api("plan",{title:p.title||T("Yeni süreç","New workflow"),stages:steps,brief:p.brief||"",chief:state.chief});await api("flowAuto",{flow:id,on:true});flowOpen=id;store.set("agoraFlow",id);drawer=null;go("flow");notice(T("Süreç kuruldu ve başladı.","Workflow created and started."))},"primary"),
    button(T("Düzenleyerek kur","Edit first"),()=>builder({title:p.title,brief:p.brief,stages:steps})),
    button(T("Gerek yok","Dismiss"),()=>{store.set("agoraDismissed",JSON.stringify([...dismissed(),p.title]));sig="";render()},"ghost"));
  c.append(r);return c;
}

/* decisions: one human sentence + one main button */
function groupedDecisions(decs){
  const out=[],starts=decs.filter(d=>d.kind==="start");const byFlow={};
  for(const d of starts)(byFlow[d.flow]=byFlow[d.flow]||[]).push(d);
  for(const d of decs){if(d.kind!=="start")out.push(enter(decisionCard(d),"d:"+d.kind+":"+(d.task||"")+":"+(d.flow||"")+":"+(d.step??"")))}
  for(const [fid,items] of Object.entries(byFlow)){const f=state.flows.find(x=>x.id===fid);if(!f)continue;
    out.push(dcard("calm start",gateAv("","▶"),T("Başlamaya hazır","Ready to start"),f.title+T(" süreci başlatılabilir."," can be started."),items.map(d=>who(d.agent)+": "+d.title).join(" · "),
      [button(T("Başlat","Start"),async()=>{await api("startReady",{flow:fid});await sync(true)},"primary"),button(T("Otomatik yürüt","Run automatically"),async()=>{await api("flowAuto",{flow:fid,on:true});await sync(true)},"ghost")]))}
  return out;
}
function dcard(tone,icon,kind,title,detail,actions,code){
  const c=el("article","decision "+tone),mid=el("div");mid.append(el("div","kind",kind),el("div","title",title));
  if(detail)mid.append(el("div","detail",detail));if(code)mid.append(el("code","cmd",code));const r=el("div","row");r.append(...actions);c.append(icon,mid,r);return c;
}
function decisionCard(d){
  const a=agent(d.agent),x=d.task&&state.tasks.find(t=>t.id===d.task),f=d.flow&&state.flows.find(z=>z.id===d.flow);
  const where=f?f.title:T("Tek görev","Single task"),open=()=>openDrawer(d.task);
  if(d.kind==="permission"){const r=x?.requests?.[0],[verb,detail]=permissionText(x,r);
    if(r?.kind?.includes("UserInput"))return dcard("you",av(a),T("Soru","Question"),who(d.agent)+" "+verb,detail,[button(T("Yanıtla","Reply"),open,"primary")]);
    const ans=async allow=>{await api("answer",{key:x.id,request:r.key,allow,answers:{}});await sync(true)};
    return dcard("you",av(a),T("İzin","Permission")+" · "+where,who(d.agent)+" "+verb,d.title,[button(T("İzin ver","Allow"),()=>ans(true),"primary"),button(T("Reddet","Deny"),()=>ans(false))],detail)}
  if(d.kind==="approve")return dcard("you",gateAv("","✓"),T("Onay","Approval")+" · "+(d.detail||where),T("Onayın gerekiyor: ","Needs your approval: ")+d.title,T("Önceki adımlar bitti. Onaylarsan süreç devam eder.","Earlier steps are done. Approve to continue."),[button(T("İncele ve onayla","Review and approve"),()=>approveFlow(d.flow,d.step),"primary")]);
  if(d.kind==="buffer")return dcard("you",gateAv("","✓"),T("Yayın","Publishing")+" · "+(d.detail||where),T("Gönderi hazır, Buffer'a eklemek için onayın gerekiyor","The post is ready. Approve to add it to Buffer"),d.title,[button(T("Gönderiyi hazırla","Prepare post"),()=>bufferForm(d.flow,d.step),"primary")]);
  if(d.kind==="rejected"){const last=[...(x?.messages||[])].reverse().find(m=>m.role==="agent");const notes=readable(stripHandover(last?.text||"")).split("\n").filter(Boolean).slice(-3).join(" ");
    const owners=(d.sources||[]).map(k=>who(state.tasks.find(t=>t.id===k)?.agent)).join(", ");
    return dcard("bad",av(a),T("Kontrol","Review")+" · "+where,who(d.agent)+T(", "," did not pass ")+(owners||T("önceki adımın","the earlier"))+T(" işini geçirmedi"," work"),notes,[button(T("Düzeltmeye gönder","Send back for fixes"),()=>sendBack(d),"primary"),button(T("Notları oku","Read notes"),open,"ghost")])}
  if(d.kind==="partial"&&d.missing?.length&&!d.stuck&&!d.detail)return dcard("you",av(a),T("Eksik teslim","Missing delivery")+" · "+where,who(d.agent)+T(" beklenen dosyayı çıkarmadı"," did not produce the expected file"),T("Beklenen: ","Expected: ")+d.missing.join(", ")+" · "+d.title,[...partialButtons(d.task),button(T("Çıktıyı gör","See output"),()=>{drawerTab="result";open()},"ghost")]);
  if(d.kind==="partial")return dcard("you",av(a),T("Kısmi teslim","Partial delivery")+" · "+where,who(d.agent)+(d.stuck?T(" takıldığını söylüyor"," says it got stuck"):T(" işin bir kısmını bitirdi"," finished only part of the work")),(d.detail&&!/^(yok|none|-)\.?$/i.test(d.detail.trim())?T("Eksik: ","Missing: ")+d.detail+" · ":"")+d.title,[...partialButtons(d.task),button(T("Çıktıyı gör","See output"),()=>{drawerTab="result";open()},"ghost")]);
  if(d.kind==="question")return dcard("you",av(a),T("Soru","Question")+" · "+where,who(d.agent)+T(" bir soru sordu"," asked a question"),d.detail,[button(T("Yanıtla","Reply"),()=>{drawerTab="chat";open()},"primary"),button(T("Gerek yok","Dismiss"),async()=>{await api("answered",{key:d.task});await sync(true)},"ghost")]);
  if(d.kind==="problem"){const why=x?.status==="stopped"?T("Durduruldu.","It was stopped."):x?.status==="interrupted"?T("Agora kapanınca yarıda kaldı.","Interrupted when Agora closed."):T("Bir hata oldu.","An error occurred.");
    return dcard("bad",av(a),T("Durdu","Stopped")+" · "+where,who(d.agent)+T(" işini bitiremedi"," could not finish"),d.title+" · "+why,[button(T("Yeniden başlat","Restart"),async()=>{await api("message",{key:d.task,text:T("Kaldığın yerden devam et.","Continue where you left off.")});await sync(true)},"primary"),button(T("Aç","Open"),open,"ghost")])}
  if(d.kind==="review")return dcard("calm",av(a),T("Teslim","Delivery")+" · "+where,who(d.agent)+T(" işini bitirdi"," finished"),d.title,[button(T("Sonucu gör","See result"),open,"primary")]);
  if(d.kind==="recheck")return dcard("you",av(a),T("Kontrol","Review")+" · "+where,who(d.agent)+T(" yeniden kontrol etmeli"," should check again"),d.title,[button(T("Yeniden kontrol ettir","Ask for a new check"),async()=>{await api("recheck",{flow:d.flow,index:d.step});await sync(true)},"primary")]);
  return dcard("calm",av(a),d.kind,d.title,"",[]);
}
function partialButtons(key){return [button(T("Tamamlamasını iste","Ask to finish"),async()=>{await api("message",{key,text:T("Eksik kalan kısmı tamamla. Bitince Teslim bölümünde Durum: Tamam yaz.","Finish the missing part. When done, write Durum: Tamam in the handover.")});notice(T("İstendi. Bitince yeniden görürsün.","Asked. You will see it again when done."));await sync(true)},"primary"),
  button(T("Eksikle devam et","Continue as is"),async()=>{await api("acceptPartial",{key});notice(T("Kabul edildi. Sonraki adımlar başlayabilir.","Accepted. The next steps can start."));await sync(true)})]}
async function sendBack(d){
  const x=state.tasks.find(t=>t.id===d.task);const last=[...(x?.messages||[])].reverse().find(m=>m.role==="agent");
  const notes=T("Kontrolcünün notları:\n","Reviewer notes:\n")+(last?.text||"")+T("\n\nBu notlara göre işini düzelt.","\n\nFix your work based on these notes.");
  const targets=(d.sources||[]).filter(k=>state.tasks.some(t=>t.id===k&&!busy(t.status)));
  if(!targets.length)throw {code:"previousStage"};
  for(const k of targets)await api("message",{key:k,text:notes});
  notice(T("Notlar iletildi. Düzeltme bitince kontrol yeniden yapılacak.","Notes sent. The check reruns after the fix."));await sync(true);
}
async function approveFlow(flow,index){
  const items=await api("reviewStage",{flow,index});const f=state.flows.find(x=>x.id===flow);
  const body=items.map(p=>{const box=el("div","card stack");box.append(el("strong","",p.title));const dd=el("details");dd.append(el("summary","",T("Çıktıyı oku","Read output")),el("div","result",readable(stripHandover(p.summary))));box.append(dd);return box});
  modal(T("Onayla: ","Approve: ")+f.stages[index].title,[el("p","muted",T("Önceki adımların çıktıları aşağıda. Onaylarsan süreç devam eder.","Outputs of the earlier steps are below. Approving continues the workflow.")),...body],
    [button(T("Vazgeç","Cancel"),close),button(T("Onayla","Approve"),async()=>{await api("approveStage",{flow,index,sources:items.map(p=>[p.id,p.revision])});close();await sync(true);notice(T("Onaylandı.","Approved."))},"primary")]);
}

/* ---------- drawer ---------- */
function openDrawer(id){drawer=id;if(drawerTab==="person")drawerTab="result";sig="";render()}
function closeDrawer(){drawer=null;sig="";render()}
function renderDrawer(){
  const d=$("drawer"),scrim=$("scrim");
  if(!drawer){d.hidden=true;scrim.hidden=true;return}
  d.hidden=false;scrim.hidden=false;
  if(drawer==="chief:")return chiefDrawer();
  if(String(drawer).startsWith("agent:"))return personDrawer(drawer.slice(6));
  const x=state.tasks.find(t=>t.id===drawer);if(!x){d.hidden=true;scrim.hidden=true;return}
  const a=agent(x.agent),f=x.flow&&state.flows.find(z=>z.id===x.flow),hd=el("div","drawerHead"),info=el("div");
  info.append(el("h2","",x.title),el("small","muted",who(x.agent)+(a?.role?" · "+a.role:"")+(f?" · "+f.title:"")));
  hd.append(av(a),info,button("×",closeDrawer,"ghost"));
  const body=el("div","drawerBody");
  const s=taskState(x);const line=el("p","stateLine");line.append(st(s,say(s)));body.append(line);
  for(const r of x.requests||[])body.append(requestBox(x,r));
  if(x.handover){const h=el("dl","handover");for(const [k,l] of [["status",T("Durum","Status")],["files",T("Dosyalar","Files")],["checked",T("Nasıl kontrol etti","How checked")],["questions",T("Açık sorular","Open questions")]])
    if(x.handover[k])h.append(el("dt","",l),el("dd","",k==="status"?({done:T("Tamam","Done"),partial:T("Kısmen","Partial"),blocked:T("Takıldı","Blocked")}[x.handover[k]]||x.handover[k]):x.handover[k]));
    if(x.verdict)h.append(el("dt","",T("Kontrol","Review")),el("dd","",x.verdict==="pass"?T("Geçti","Passed"):T("Kaldı","Failed")));body.append(h)}
  const tabs=el("div","tabs");for(const [id,l] of [["result",T("Çıktı","Output")],["chat",T("Konuşma","Conversation")],["files",T("Değişen dosyalar","Changed files")]]){const b=el("button",drawerTab===id?"on":"",l);b.type="button";b.onclick=()=>{drawerTab=id;sig="";render()};tabs.append(b)}
  body.append(tabs);const view=el("div","stack");body.append(view);
  if(drawerTab==="result"){const last=[...x.messages].reverse().find(m=>m.role==="agent");view.append(last?el("div","result",readable(stripInsight(x.handover?stripHandover(last.text):last.text))):el("p","faint",busy(x.status)?T("Çalışıyor. Çıktı burada görünecek.","Working. The output will appear here."):T("Henüz çıktı yok.","No output yet.")))}
  else if(drawerTab==="chat"){const chat=el("div","chat");chat.style.maxHeight="none";for(const m of x.messages)chat.append(el("div","msg "+m.role,m.role==="error"?(words[m.text]?t(m.text):m.text):readable(stripInsight(m.text))));view.append(chat);
    if(x.status!=="applied"){const c=el("div","composer"),ta=el("textarea");ta.id="taskInput";ta.rows=2;ta.placeholder=T("Ek talimat ya da yanıt yaz","Write a follow up or an answer");c.append(ta,button(T("Gönder","Send"),async()=>{await api("message",{key:x.id,text:ta.value});ta.value="";if(x.handover?.questions)await api("answered",{key:x.id}).catch(()=>{});await sync(true)},"primary"));view.append(c)}}
  else{view.append(el("p","faint",T("Yükleniyor…","Loading…")));api("diff",{key:x.id}).then(r=>{const out=[el("p","muted",r.files.length?r.files.length+T(" dosya değişti."," files changed."):T("Dosya değişmedi.","No file changes."))];if(r.files.length){const ul=el("ul");r.files.forEach(n=>ul.append(el("li","",n)));const det=el("details");det.append(el("summary","",T("Teknik ayrıntı (fark)","Technical diff")),el("pre","",r.patch||""));out.push(ul,det)}view.replaceChildren(...out)}).catch(e=>view.replaceChildren(el("p","err",errorText(e))))}
  const foot=el("div","drawerFoot");
  if(busy(x.status))foot.append(button(T("Durdur","Stop"),async()=>{await api("stop",{key:x.id});await sync(true)},"danger"));
  else if(x.status==="queued")foot.append(button(T("Sıradan çıkar","Remove from queue"),async()=>{await api("dequeue",{key:x.id});await sync(true)}));
  else if(x.status!=="applied"){foot.append(...(onPhone?[]:[button(T("Dosyaları göster","Show files"),async()=>{await api("reveal",{key:x.id})},"ghost")]),button(T("Önizle","Preview"),async()=>{const url=await api("preview",{key:x.id});if(!url){notice(T("Bu iş için web önizlemesi yok.","No web preview for this task."));return}const fr=el("iframe");fr.sandbox="allow-scripts";fr.src=url;modal(T("Önizleme","Preview"),[fr],[button(T("Kapat","Close"),close,"primary")],true)},"ghost"),button(T("Başka ajana ver","Hand off"),()=>newTask(x.id)),button(T("Proje klasörüne kaydet","Save to project folder"),()=>confirmApply(x),"primary"))}
  d.replaceChildren(hd,body,foot);
}
function requestBox(x,r){
  const n=el("div","request"),p=r.params,inputs={},[verb,detail]=permissionText(x,r);
  n.append(el("strong","",who(x.agent)+" "+verb));
  if(r.kind.includes("UserInput")){for(const q of p.questions){const i=el("input");i.type=q.isSecret?"password":"text";n.append(field(q.question,i));inputs[q.id]=i}}
  else{if(detail)n.append(el("code","cmd",detail));if(p.reason&&p.reason!==detail)n.append(el("p","faint",p.reason))}
  const row=el("div","row"),answer=async allow=>{await api("answer",{key:x.id,request:r.key,allow,answers:Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,i.value]))});await sync(true)};
  row.append(button(r.kind.includes("UserInput")?T("Yanıtla","Reply"):T("İzin ver","Allow"),()=>answer(true),"primary"));if(!r.kind.includes("UserInput"))row.append(button(T("Reddet","Deny"),()=>answer(false)));n.append(row);return n;
}
async function confirmApply(x){
  const d=await api("diff",{key:x.id});if(!d.files.length){notice(T("Kaydedilecek dosya yok. Çıktı sadece metin.","No files to save. The output is text only."));return}
  modal(T("Proje klasörüne kaydet","Save to project folder"),[el("p","",d.files.length+T(" dosya proje klasörüne kopyalanacak:"," files will be copied to the project folder:")),el("pre","",d.files.join("\n")),el("p","faint",x.project)],
    [button(T("Vazgeç","Cancel"),close),button(T("Kaydet","Save"),async()=>{await api("apply",{key:x.id,expected:d.digest});close();await sync(true);notice(T("Proje klasörüne kaydedildi.","Saved to the project folder."))},"primary")]);
}
function personDrawer(id){
  const a=agent(id),d=$("drawer");if(!a){drawer=null;return}
  const hd=el("div","drawerHead"),info=el("div");info.append(el("h2","",a.name),el("small","muted",a.role||""));hd.append(av(a,"l"),info,button("×",closeDrawer,"ghost"));
  const body=el("div","drawerBody"),chips=el("div","row");chips.append(el("span","chip",engineModel(a)));if(a.reviewer)chips.append(el("span","chip accent",T("Kontrolcü","Reviewer")));if(state.chief===id)chips.append(el("span","chip accent",T("Yönetici","Lead")));body.append(chips);
  const text=a.duty||a.description;if(text)body.append(el("p","",text));
  if(a.reviewer)body.append(el("p","muted",T("Kontrolcü: geçirmediği iş bir sonraki adıma geçmez.","Reviewer: work it does not pass cannot move on.")));
  const mine=state.tasks.filter(x=>!x.chat&&x.agent===id).slice(0,8);
  if(mine.length){const l=el("div","list");mine.forEach(x=>l.append(taskRow(x)));body.append(el("h3","",T("Son işleri","Recent work")),l)}
  const notes=el("details");notes.append(el("summary","",T("Öğrendikleri (hafıza)","What it learned (memory)")));notes.ontoggle=async()=>{if(!notes.open||notes.dataset.ok)return;notes.dataset.ok=1;const m=await api("agentMemory",{agent:id});notes.append(el("pre","",m||T("Henüz yok. Her işin sonunda öğrendiğini buraya ekler.","Nothing yet.")))};body.append(notes);
  if(a.instructions){const ins=el("details");ins.append(el("summary","",T("Talimatları","Instructions")),el("pre","",a.instructions));body.append(ins)}
  const foot=el("div","drawerFoot");foot.append(button(T("Düzenle","Edit"),()=>editAgent(a)),button(T("Görev ver","Give a task"),()=>newTask(null,id),"primary"));
  d.replaceChildren(hd,body,foot);
}

/* ---------- new task ---------- */
function newTask(parent=null,personId=null){
  if(state.account!=="connected"&&state.claude!=="connected"){go("settings");notice(T("Önce ChatGPT ya da Claude hesabını bağla.","Connect ChatGPT or Claude first."));return}
  const people=roster();const whoSel=select(people.map(a=>[a.id,a.name+" · "+(a.role||"")]),personId||people[0]?.id);
  const what=input("",T("Ne yapılsın? Ne kadar açık yazarsan o kadar iyi.","What should be done? Be specific."),true);what.rows=4;
  const eng=select([["codex","Codex",state.account!=="connected"],["claude","Claude",state.claude!=="connected"]]);
  const pick=()=>{const a=agent(whoSel.value);if(a)eng.value=a.engine==="claude"&&state.claude==="connected"?"claude":a.engine==="codex"&&state.account==="connected"?"codex":state.claude==="connected"?"claude":"codex"};whoSel.onchange=pick;pick();
  const pt=parent&&state.tasks.find(t=>t.id===parent);
  modal(pt?T("Başka ajana ver","Hand off"):T("Tek görev ver","Give a single task"),[...(pt?[el("p","muted",T("Bu işin çıktısı da verilecek: ","This output goes along: ")+pt.title)]:[el("p","hint",T("Birden fazla kişinin sırayla çalışacağı işler için Pano'daki kutuya yaz, yönetici süreç kursun.","For work that passes between people, write in the box on the Board and the lead sets up a workflow."))]),field(T("Kime","To"),whoSel),field(T("Görev","Task"),what),field(T("Hangi araçla","Tool"),eng)],
    [button(T("Vazgeç","Cancel"),close),button(T("Başlat","Start"),async()=>{const id=await api("create",{text:what.value,engine:eng.value,parent,agent:whoSel.value});close();drawerTab="result";drawer=id;await sync(true)},"primary")]);
}

/* ---------- projects ---------- */
function projectMenu(){
  const name=input("",T("Örn. kampany Instagram","E.g. Instagram"));name.id="newProjName";
  modal(T("Yeni proje","New project"),[el("p","muted",T("Her proje ayrı bir iştir: kendi ekibi, süreçleri ve klasörü olur.","Each project has its own team, workflows and folder.")),field(T("Proje adı","Project name"),name)],
    [button(T("Var olan klasörü seç","Use an existing folder"),async()=>{await api("pick");close();go("board")},"ghost"),button(T("Vazgeç","Cancel"),close),button(T("Oluştur","Create"),async()=>{await api("newProject",{name:name.value});close();go("board")},"primary")]);
}

/* ---------- outputs ---------- */
const covers=new Map();let coverBusy=false;
async function loadCovers(items){
  if(coverBusy)return;coverBusy=true;let any=false;
  try{for(const x of items){const k=x.id+":"+x.revision;if(covers.has(k))continue;try{covers.set(k,await api("deliverables",{key:x.id}))}catch{covers.set(k,[])}any=true}}
  finally{coverBusy=false}
  if(any&&page==="outputs"){sig="";render()}
}
const mediaUrl=(x,f)=>"/media?t="+encodeURIComponent(key||"")+"&task="+encodeURIComponent(x.id)+"&path="+encodeURIComponent(f.path);
function plainExcerpt(text){
  const lines=(text||"").split("\n").map(l=>l.trim()).filter(Boolean);
  const title=(lines.find(l=>/^#{1,3}\s/.test(l))||"").replace(/^#+\s*/,"");
  const body=lines.filter(l=>!/^#{1,6}\s/.test(l)&&!/^[-*_]{3,}$/.test(l)).map(l=>readable(l).replace(/^[*\-•>]+\s*/,"").replace(/\*\*|__/g,"")).join(" ");
  return [title,body.slice(0,220)];
}
function coverFor(x){
  const files=covers.get(x.id+":"+x.revision),c=el("div","cover");
  if(!files){c.classList.add("loading");return c}
  const media=files.find(f=>f.kind==="video"||f.kind==="image");
  if(media&&!onPhone){
    if(media.kind==="video"){const v=el("video");v.src=mediaUrl(x,media);v.muted=true;v.playsInline=true;v.preload="metadata";v.controls=true;c.append(v)}
    else{const im=el("img");im.src=mediaUrl(x,media);im.alt=media.path;im.loading="lazy";c.append(im)}
    c.classList.add("media");return c}
  const text=files.find(f=>f.kind==="text");
  if(text){const [title,body]=plainExcerpt(text.excerpt);c.classList.add("text");if(title)c.append(el("strong","",title));c.append(el("p","",body||text.path));return c}
  const web=files.find(f=>f.kind==="web");
  if(web){c.classList.add("web");c.append(el("span","coverIcon","◱"),el("span","",T("Web sayfası","Web page")));return c}
  c.classList.add("none");c.append(el("span","",files.length?files.length+T(" dosya değişti"," files changed"):T("Dosya değişmedi, sonuç mesajda","No file changed, the result is in the message")));return c;
}
function outputsPage(){
  const done=state.tasks.filter(x=>!x.chat&&["ready","applied"].includes(x.status));
  const out=[head(T("Çıktılar","Outputs"),done.length?done.length+T(" teslim var. Kapağa bak, açıp oku ya da izle."," deliveries. Look, open, read or watch."):T("Henüz biten iş yok.","Nothing finished yet."))];
  const groups=[...state.flows.map(f=>[f.title,done.filter(x=>x.flow===f.id)]),[T("Tek görevler","Single tasks"),done.filter(x=>!x.flow)]].filter(g=>g[1].length);
  for(const [title,items] of groups){const s=sec(title);const grid=el("div","outGrid");
    for(const x of items){const card=el("article","outCard");const body=el("button","outBody");body.type="button";
      const meta=el("div","outMeta");meta.append(av(agent(x.agent),"s"),el("span","faint",who(x.agent)+(x.created?" · "+new Date(x.created*1000).toLocaleDateString(state.lang==="en"?"en-GB":"tr-TR",{day:"numeric",month:"short"}):"")));
      const tag=x.status==="applied"?el("span","chip accent",T("Klasöre kaydedildi","Saved")):x.missing?.length?el("span","chip warn",T("Eksik teslim","Missing file")):el("span","chip",T("Okunmadı","Unread"));
      body.append(el("strong","",x.title),meta,tag);body.onclick=()=>{drawerTab="result";openDrawer(x.id)};
      card.append(coverFor(x),body);grid.append(enter(card,"o:"+x.id))}
    s.append(grid);out.push(s)}
  loadCovers(done);
  return out;
}

/* ---------- flows ---------- */
function levels(f){const d=[];f.stages.forEach((s,i)=>{d[i]=s.deps.length?1+Math.max(...s.deps.map(j=>d[j]??0)):0});return d}
function flowsPage(){
  const out=[head(T("Süreçler","Workflows"),T("Süreç, bir işin ekipte kimden kime geçeceğidir.","A workflow is how work passes between your team."),button(T("Yöneticiye anlat","Tell the lead"),()=>{go("board");setTimeout(()=>$("askInput")?.focus(),50)},"ghost"),button(T("+ Yeni süreç","+ New workflow"),()=>builder(),"primary"))];
  const opts=el("div","list");
  opts.append(optionRow(T("Yöneticiye anlat","Tell the lead"),T("Ne istediğini yaz, kim ne yapacak o önersin.","Describe it, the lead proposes who does what."),()=>{go("board");setTimeout(()=>$("askInput")?.focus(),50)}),
    optionRow(T("Kendin kur","Build it yourself"),T("Adım adım: kim, ne yapacak, ne zaman.","Step by step: who, what, when."),()=>builder()));
  if(!state.companyFlows?.[state.project]?.reels)opts.append(optionRow(T("Hazır pazarlama şablonu","Marketing template"),T("18 kişilik ekip ve 3 süreç: Kampanya, Reels, Rehber.","An 18 person team and 3 workflows."),async()=>{await api("addCompany");await sync(true)}));
  if(!state.flows.length){out.push(opts);return out}
  const l=el("div","list");for(const f of [...state.flows].reverse())l.append(enter(flowRow(f),"f:"+f.id));out.push(l);
  return out;
}
function optionRow(title,text,fn){const b=el("button","trow");b.type="button";const m=el("span");m.append(el("strong","",title),el("small","muted",text));b.append(el("span","chip accent","+"),m,el("span"));b.onclick=async()=>{try{await fn()}catch(e){report(e)}};return b}
function flowPage(f){
  const n=flowNow(f),lv=levels(f),max=Math.max(0,...lv),st2=state.flowStatus?.[f.id]||[];
  const started=state.tasks.some(x=>x.flow===f.id)||Object.keys(f.deliveries||{}).length>0;
  const auto=el("label","toggle"),cb=el("input");cb.type="checkbox";cb.checked=!!f.auto;cb.onchange=async()=>{try{await api("flowAuto",{flow:f.id,on:cb.checked});await sync(true)}catch(e){report(e)}};
  auto.append(cb,document.createTextNode(T("Otomatik yürüt","Run automatically")));auto.title=T("Açıkken hazır olan adım kendiliğinden başlar, onay adımında durur.","When on, ready steps start by themselves and stop at approvals.");
  const ready=st2.filter(x=>x.state==="ready").length;const acts=[auto];
  if(ready&&!f.auto)acts.push(button(T("Başlat","Start"),async()=>{await api("startReady",{flow:f.id});await sync(true)},"primary"));
  acts.push(button(T("Düzenle","Edit"),()=>builder(f,started),"ghost"));
  const sub=n.finished?T("Tamamlandı","Finished"):n.done+"/"+n.total+T(" adım bitti"," steps done")+(f.auto?T(" · otomatik yürüyor"," · running automatically"):T(" · elle başlatılıyor"," · started by hand"));
  const out=[button("← "+T("Süreçler","Workflows"),()=>go("flows"),"link"),head(f.title,sub,...acts)];
  if(f.brief){const b=el("p","muted clamp",f.brief);b.title=f.brief;b.style.marginBottom="18px";out.push(b)}
  const list=el("ol","timeline");
  for(let L=0;L<=max;L++){
    const idx=f.stages.map((s,i)=>i).filter(i=>lv[i]===L);
    const li=el("li","tstage"+(idx.length>1?" parallel":""));if(idx.length>1)li.append(el("div","tstageHead",T("Bu işler aynı anda yapılır","These run at the same time")));
    for(const i of idx)li.append(stepRow(f,i,st2[i]||{state:"waiting"}));
    list.append(li);
  }
  out.push(list);return out;
}
const ICON={partial:"!",done:"✓",approved:"✓",delivered:"✓",running:"…",queued:"…",needsYou:"!",approve:"!",rejected:"×",problem:"×",blocked:"×",stale:"↻",ready:"▶",waiting:""};
function stepRow(f,i,info){
  const step=f.stages[i],a=agent(step.agent),gate=step.kind==="approval",r=el("div","tstep "+info.state);
  const icon=el("span","ticon "+info.state,ICON[info.state]||"");
  const prevState=was("s:"+f.id+":"+i,info.state);if(prevState&&prevState!==info.state&&DONE_STATES.includes(info.state)&&!calmMotion()){icon.classList.add("pop");r.classList.add("glow");setTimeout(()=>burst(icon),120)}
  const mid=el("div");const whoLine=el("div","twho");
  if(gate)whoLine.append(el("strong","",step.action==="buffer"?T("Sen · onay ve Buffer","You · approval and Buffer"):T("Sen · onay","You · approval")));
  else{whoLine.append(av(a,"s"),el("strong","",who(step.agent)),el("span","faint",a?.role?" · "+a.role:""));if(a?.reviewer)whoLine.append(el("span","chip",T("kontrol","review")))}
  mid.append(whoLine,el("div","twhat",step.title),el("div","treason",stepReason(f,i,info)));
  const act=el("div","row");const x=info.task&&state.tasks.find(t=>t.id===info.task);
  if(info.state==="approve")act.append(button(step.action==="buffer"?T("Gönderiyi hazırla","Prepare post"):T("İncele ve onayla","Review and approve"),()=>step.action==="buffer"?bufferForm(f.id,i):approveFlow(f.id,i),"primary"));
  else if(info.state==="ready"&&!f.auto)act.append(button(T("Başlat","Start"),async()=>{await api("advance",{flow:f.id,index:i});await sync(true)},"primary"));
  else if(info.state==="needsYou")act.append(button(T("İzni gör","See request"),()=>openDrawer(info.task),"primary"));
  else if(info.state==="partial")act.append(...partialButtons(info.task));
  else if(info.state==="problem"){const rb=button(T("Yeniden başlat","Restart"),async()=>{await api("message",{key:info.task,text:T("Kaldığın yerden devam et.","Continue where you left off.")});notice(T("Sadece bu adım yeniden çalışıyor. Biten ve onaylanan adımlar aynı kalır, Buffer'a ikinci kez gönderilmez.","Only this step runs again. Finished and approved steps stay, nothing is sent to Buffer twice."));await sync(true)},"primary");rb.title=T("Sadece bu adım yeniden çalışır","Only this step runs again");act.append(rb)}
  if(x&&["done","rejected","stale","partial"].includes(info.state))act.append(button(info.state==="rejected"?T("Notları oku","Read notes"):T("Çıktıyı gör","See output"),()=>{drawerTab="result";openDrawer(x.id)},"ghost"));
  else if(x&&["running","queued"].includes(info.state))act.append(button(T("Aç","Open"),()=>openDrawer(x.id),"ghost"));
  r.append(icon,mid,act);return r;
}

/* builder: simple rows. when = after (önceki aşamadan sonra) | with (öncekiyle aynı anda) | custom */
function rowsFromFlow(f){
  const rows=[];let group=[];
  f.stages.forEach((s,i)=>{
    const deps=[...s.deps].sort((a,b)=>a-b);const sameAsGroup=JSON.stringify(deps)===JSON.stringify([...group].sort((a,b)=>a-b));
    const withPrev=i>0&&group.length&&JSON.stringify(deps)===JSON.stringify([...f.stages[group[0]].deps].sort((a,b)=>a-b));
    let when=i===0?"after":sameAsGroup?"after":withPrev?"with":"custom";
    if(when==="with")group.push(i);else group=[i];
    rows.push({who:s.kind==="approval"?(s.action==="buffer"?"#buffer":"#approve"):s.agent,title:s.title,when,deps:deps,expects:s.expects||""});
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
    out.push({title:r.title.trim(),agent:gate?(state.chief||roster()[0]?.id):r.who,deps,kind:gate?"approval":"agent",action:r.who==="#buffer"?"buffer":"",expects:gate?"":(r.expects||"").trim()});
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
    const del=button(T("Sil","Delete"),()=>{const snap=JSON.stringify(rows);rows.splice(i,1);rows.forEach(x=>x.deps=x.deps.filter(j=>j!==i).map(j=>j>i?j-1:j));draw();notice((i+1)+T(". adım silindi.",". step deleted."),()=>{rows=JSON.parse(snap);draw()})},"ghost del");del.title=T("Adımı sil","Delete step");
    box.append(el("span","n",String(i+1)),who,what,when,del);
    const name=j=>(j+1)+". "+(rows[j].who.startsWith("#")?T("onay","approval"):agent(rows[j].who)?.name||"");
    if(i>0){const need=stagesFromRows(rows)[i].deps;const line=el("div","waits");line.append(el("span","faint",need.length?T("Bekler:","Waits for:"):T("Hiçbir adımı beklemez, hemen başlar.","Waits for nothing, starts right away.")));
      for(const j of need){const chip=el("span","depChip");chip.append(el("span","",name(j)));const x=button("×",()=>{const snap=JSON.stringify(rows);r.when="custom";r.deps=need.filter(k=>k!==j);draw();notice((i+1)+". "+T("adım artık ","step no longer waits for ")+name(j)+T(" adımını beklemeyecek. Diğer adımlar aynı kalır.",". Other steps stay the same."),()=>{rows=JSON.parse(snap);draw()})},"ghost");x.title=T("Bu bağı kaldır","Remove this link");x.setAttribute("aria-label",T("Bu bağı kaldır: ","Remove link: ")+name(j));chip.append(x);line.append(chip)}
      box.append(line)}
    if(!r.who.startsWith("#")){const exp=input(r.expects||"",T("Beklenen dosya, isteğe bağlı (örn. *.mp4, rehber.md)","Expected file, optional (e.g. *.mp4, guide.md)"));exp.oninput=()=>r.expects=exp.value;exp.className="expects";exp.title=T("Bu dosya çıkmazsa adım 'eksik teslim' sayılır ve sana sorulur.","If this file is missing, the step counts as a missing delivery and you are asked.");box.append(exp)}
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
    button(T("Ajan kütüphanesi","Agent library"),()=>libraryModal(),"ghost"),
    button(T("+ Ajan ekle","+ Add agent"),()=>editAgent(null),"primary"))];
  if(!people.length){out.push(el("p","empty",T("Ekip boş. Ajan ekle ya da Süreçler'den hazır şablonu kur.","The team is empty. Add an agent or use a template in Workflows.")));return out}
  for(const [id,[tr,en]] of DEPTS){
    const members=people.filter(a=>deptOf(a)===id);if(!members.length)continue;
    const d=el("section","dept");d.append(el("h2","",state.lang==="en"?en:tr));const g=el("div","people");
    for(const a of members){const b=el("button","person");b.type="button";const m=el("span");m.append(el("strong","",a.name),el("small","",a.role||""));const r=el("div","row");r.append(el("span","chip",engineModel(a)));if(a.reviewer)r.append(el("span","chip accent",T("Kontrolcü","Reviewer")));if(state.chief===a.id)r.append(el("span","chip accent",T("Yönetici","Lead")));
      const busyN=workTasks().filter(x=>x.agent===a.id&&busy(x.status)).length;if(busyN)r.append(st("running",T("çalışıyor","working")));m.append(r);const face=av(a,"l");face.style.setProperty("--ring","var(--hue"+DEPTS.findIndex(d=>d[0]===id)%6+")");b.append(face,m);b.onclick=()=>openDrawer("agent:"+a.id);g.append(b)}
    d.append(g);out.push(d);
  }
  return out;
}
function editAgent(a){
  let avatar=a?.avatar??Math.floor(Math.random()*18);
  const name=input(a?.name||""),role=input(a?.role||"",T("Örn. Dil editörü","E.g. Editor")),duty=input(a?.duty||"",T("Ne yapar? Bir iki cümle.","What does it do?"),true);
  const eng=select([["claude","Claude"],["codex","Codex"]],a?.engine||"claude"),model=modelPicker(a?.engine||"claude",a?.model||""),dept=select(DEPTS.map(([id,[tr,en]])=>[id,state.lang==="en"?en:tr]),a?deptOf(a):"unassigned");
  const rev=el("input");rev.type="checkbox";rev.checked=!!a?.reviewer;const revL=el("label","toggle");revL.append(rev,document.createTextNode(T("Kontrolcü: sadece kontrol eder, GEÇTİ ya da KALDI der","Reviewer: only checks, passes or fails")));
  const lead=el("input");lead.type="checkbox";lead.checked=!!a&&state.chief===a.id;const leadL=el("label","toggle");leadL.append(lead,document.createTextNode(T("Yöneticim bu olsun (Bugün sayfasında konuştuğun kişi)","Make this my lead")));
  const ins=input(a?.instructions||"",T("İstersen uzun talimat: üslup, kurallar, örnekler","Optional long instructions"),true);ins.rows=5;const insBox=el("details");insBox.append(el("summary","",T("Ayrıntılı talimat (isteğe bağlı)","Detailed instructions (optional)")),ins);if(a?.instructions)insBox.open=true;
  eng.onchange=()=>model.set(eng.value,"");
  const face=el("div","avPick"),pic=()=>{const s=av({avatar,name:""},"xl");return s};let cur=pic();
  const shift=n=>{avatar=(avatar+n+18)%18;const nn=pic();cur.replaceWith(nn);cur=nn};face.append(button("‹",()=>shift(-1),"ghost"),cur,button("›",()=>shift(1),"ghost"));
  const tpl=el("div","templates");if(!a)for(const [r,d,e,rv,dp] of ROLE_TEMPLATES)tpl.append(button(r,()=>{role.value=r;duty.value=d;eng.value=e;rev.checked=rv;dept.value=dp;if(!name.value)name.focus()},"ghost"));
  modal(a?T("Ajanı düzenle","Edit agent"):T("Ajan ekle","Add agent"),[...(a?[]:[el("p","hint",T("Hazır rollerden birini seç ya da kendin yaz:","Pick a ready role or write your own:")),tpl]),face,field(T("Adı","Name"),name),field(T("Rolü","Role"),role),field(T("Ne yapar","What it does"),duty),field(T("Araç","Tool"),eng,T("Yazı, strateji ve kontrol için Claude. Kod, araştırma ve tablolar için Codex.","Claude for writing, strategy and review. Codex for code, research and sheets.")),field(T("Model","Model"),model.box,model.hint),field(T("Birim","Group"),dept),revL,leadL,insBox],
    [button(T("Vazgeç","Cancel"),close),button(T("Kaydet","Save"),async()=>{
      const id=await api("profile",{key:a?.id||null,name:name.value,role:role.value,duty:duty.value,description:a?.description||"",engine:eng.value,model:model.value(),department:dept.value,avatar,instructions:ins.value,reviewer:rev.checked});
      const k=id||a?.id;if(lead.checked&&k)await api("operations",{chief:k});close();await sync(true);
    },"primary")]);
}

/* model choice per agent: Claude has fixed aliases, Codex takes any model name the account offers */
function modelPicker(engine,value){
  const box=el("div","modelPick");let sel,txt,cur=engine;
  const hint=T("Varsayılan: hesabının o anki modeli. Zor işlerde güçlü, rutin işlerde hızlı ve ucuz model seç.","Default: your account's current model. Strong for hard work, fast and cheap for routine work.");
  function draw(e,v){cur=e;box.replaceChildren();
    if(e==="claude"){sel=select([["",T("Varsayılan","Default")],["opus",T("Opus · en güçlü, yavaş","Opus · strongest, slower")],["sonnet",T("Sonnet · dengeli","Sonnet · balanced")],["haiku",T("Haiku · hızlı, rutin işler","Haiku · fast, routine")]],["","opus","sonnet","haiku"].includes(v)?v:"");box.append(sel);txt=null}
    else{txt=input(v,T("Boş bırak ya da model adını yaz","Leave empty or type a model name"));box.append(txt);sel=null}}
  draw(engine,value);
  return {box,hint,set:(e,v)=>draw(e,v),value:()=>(sel?sel.value:txt.value).trim()};
}
async function libraryModal(){
  const items=await api("library");const have=new Set(roster().map(a=>a.name));
  const list=el("div","libGrid");
  for(const t of items){const c=el("article","card libItem");const top=el("div","row");top.append(el("strong","",t.name),el("span","chip",engineName(t.engine)+(t.model?" · "+(MODEL_NAME[t.model]||t.model):"")));if(t.reviewer)top.append(el("span","chip accent",T("Kontrolcü","Reviewer")));
    c.append(top,el("div","muted",t.role),el("p","",t.duty),el("div","faint",T("Kaynak: ","Source: ")+t.source));
    const r=el("div","row");const added=have.has(t.name);
    r.append(button(added?T("Ekipte var","In the team"):T("Ekibe ekle","Add to team"),async()=>{await api("hire",{template:t.id});notice(t.name+T(" ekibe eklendi."," joined the team."));close();await sync(true)},added?"ghost":"primary"));
    if(added)r.lastChild.disabled=true;c.append(r);list.append(c)}
  modal(T("Ajan kütüphanesi","Agent library"),[el("p","hint",T("Hazır uzmanlar. Ekledikten sonra adını, modelini ve talimatını Ekip sayfasından değiştirebilirsin.","Ready specialists. After adding you can change name, model and instructions on the Team page.")),list],[button(T("Kapat","Close"),close)],true);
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
  const theme=select([["dark",T("Koyu","Dark")],["light",T("Açık","Light")],["system",T("Mac'e göre","Follow the Mac")]],state.theme||"dark");theme.onchange=async()=>{await api("settings",{theme:theme.value});await sync(true)};
  gen.append(field(T("Dil","Language"),lang),field(T("Görünüm","Appearance"),theme),redL);if(!onPhone)gen.append(button(T("Telefondan erişim","Phone access"),()=>phoneAccess()));g.append(gen);
  if(o){
    const par=select([1,2,3,4,5,6].map(n=>[String(n),String(n)]),String(o.maxParallel));par.onchange=async()=>{await api("operations",{maxParallel:Number(par.value)});notice(T("Kaydedildi.","Saved."))};
    const lim=el("div","card");lim.append(el("h2","",T("Çalışma sınırları","Limits")),field(T("Aynı anda en fazla kaç iş","Tasks at once"),par,T("Fazlası sıraya girer, biri bitince başlar.","Extra tasks wait in a queue.")));
    for(const [k,n] of [["codex","Codex"],["claude","Claude"]]){const i=el("input");i.type="number";i.min="0";i.max="500";i.value=String(o.dailyLimit[k]||0);i.onchange=async()=>{await api("operations",{dailyLimit:{[k]:Number(i.value)||0}});notice(T("Kaydedildi.","Saved."))};lim.append(field(n+T(" için günlük görev sınırı (sınırsız için 0)"," daily cap (0 = none)"),i))}
    g.append(lim);
    const use=el("div","card");use.append(el("h2","",T("Kullanım","Usage")));const tb=el("table"),h=el("tr");for(const x of ["",T("İş","Runs"),T("Dakika","Minutes"),T("Kullanım","Usage")])h.append(el("th",x?"n":"",x));tb.append(h);
    for(const [span,l] of [["today",T("Bugün","Today")],["week",T("7 gün","7 days")]])for(const e of ["codex","claude"]){const r=o.usage[span][e],tr=el("tr");tr.append(el("td","",l+" · "+engineName(e)),el("td","n",String(r.runs)),el("td","n",String(r.minutes)),el("td","n",r.tokens?(r.tokens>=1e6?(r.tokens/1e6).toFixed(1).replace(".",state.lang==="en"?".":",")+T(" milyon"," M"):r.tokens>=1e3?Math.round(r.tokens/1e3)+T(" bin"," k"):String(r.tokens)):"—"));tb.append(tr)}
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
$("modalForm").onsubmit=e=>e.preventDefault();$("closeModal").onclick=close;$("scrim").onclick=closeDrawer;
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&drawer&&!$("dialog").open)closeDrawer()});
async function tick(){if(onPhone&&!key){phonePair();return}if(polling)return;polling=true;try{await sync()}catch(e){if(e?.code!=="pairRequired")report(e)}finally{polling=false}}
tick();setInterval(tick,1200);
if(!onPhone)window.addEventListener("pagehide",()=>{fetch("/action",{method:"POST",keepalive:true,headers:{"Content-Type":"application/json","X-Studio-Key":key},body:JSON.stringify({method:"windowClosed"})}).catch(()=>{})});
