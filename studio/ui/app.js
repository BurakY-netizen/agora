"use strict";
const $ = id => document.getElementById(id);
const words = {
  invalidProfile:["Ajanın ismini ve görünümünü kontrol et.","Check the agent name and appearance."],
  invalidPlan:["Her adım için bir iş ve ajan seç.","Give every step an assignment and an owner."],
  previousStage:["Önceki adımın tamamlanması bekleniyor.","Waiting for the previous step to finish."],
  loginClaude:["Giriş yap","Sign in"], claudePermission:["Claude Code onayını bekliyor","Claude Code needs your approval"], startTask:["Görevi başlat","Start task"], handoff:["Başka ajana ver","Hand off to another agent"], nextAgent:["Bu sonuçla ne yapsın?","What should the next agent do?"],
  reviewAgain:["Dosyalar incelemeden sonra değişti. Farkı yeniden aç.","Files changed after review. Open the diff again."], agent:["Ajan","Agent"], close:["Kapat","Close"], previewBase:["Ana projeyi göster","Show original project"],
  previewTask:["Görev sürümünü göster","Show task version"], reviewHint:["Bu görevin dosyalarını incele ve bulgularını yaz.","Review the files from this task and report your findings."],
  nestedStudio:["Agora verilerinin saklandığı klasörü içermeyen bir proje seç.","Choose a project outside the folder containing the studio data."],
  claude_connected:["Claude hesabı bağlı","Claude account connected"],claude_unavailable:["Claude Code kullanılamıyor","Claude Code unavailable"],
  claude_signedOut:["Claude Code için giriş gerekli","Sign in to Claude Code"],claude_accountType:["Claude abonelik oturumu gerekli","Claude subscription sign-in required"],
  settings:["Ayarlar","Settings"], studio:["Çalışma masası","Workspace"], home:["Stüdyom","My studio"],
  choose:["Proje aç","Open project"], newTask:["+ Görev ver","+ New task"], team:["Ekip masası","Team desk"],
  welcome:["Hangi proje üzerinde çalışalım?","What shall we work on?"],
  intro:["Bilgisayarından bir proje seç. İlk görevi vermeden önce masayı keşfetmek için örnek siteyi açabilirsin.","Choose a project from your computer, or explore the desk with a sample website before assigning a task."],
  sample:["Örnek siteyi aç","Open sample site"], connected:["ChatGPT bağlı","ChatGPT connected"],
  signedOut:["Codex için giriş yap","Sign in to Codex"], unavailable:["Codex kullanılamıyor","Codex unavailable"],
  accountType:["ChatGPT hesabıyla giriş gerekli","ChatGPT sign-in required"],
  preview:["Önizleme","Preview"], chat:["Konuşma","Conversation"], files:["Dosyalar","Files"],
  original:["Ana proje","Original project"], refresh:["Yenile","Refresh"],
  noPreview:["Bu projede gösterilebilecek bir HTML önizlemesi bulunamadı. Görevin sonucunu konuşmada ve Dosyalar bölümünde inceleyebilirsin.","No HTML preview was found. Review the result in Conversation and Files."],
  emptyDesk:["Henüz görev yok. İlk işi “Görev ver” ile başlatabilirsin.","No tasks yet. Choose “New task” to give your first assignment."],
  live:["çalışıyor","running"], waitingCount:["yanıt bekliyor","waiting"], readyCount:["incelenebilir","ready for review"],
  starting:["Bağlanıyor","Connecting"], running:["Çalışıyor","Working"], waiting:["Yanıtını bekliyor","Needs your reply"],
  ready:["İncelemeye hazır","Ready to review"], failed:["Tamamlanamadı","Couldn’t finish"], stopped:["Durduruldu","Stopped"],
  interrupted:["Kesintiye uğradı","Interrupted"], applied:["Projeye alındı","Applied to project"], applying:["Projeye alınıyor","Applying"],
  compose:["Ajan ne yapsın?","What should the agent do?"], hint:["Örn. Projeyi incele ve ilk üç önerini yaz.","E.g. Review the project and suggest three improvements."],
  assign:["Codex’e ver","Assign to Codex"], cancel:["Vazgeç","Cancel"], ask:["Mesaj yaz","Write a message"],
  send:["Gönder","Send"], me:["Sen","You"], error:["Oturum bildirimi","Session notice"], stop:["Görevi durdur","Stop task"],
  apply:["Projeye al","Apply to project"], keep:["Görev alanında bırak","Keep in workspace"],
  kept:["Değişiklikler görev alanında saklanıyor.","Changes are saved in the task workspace."],
  confirm:["Değişiklikleri ana projeye al?","Apply changes to the original project?"],
  target:["Hedef klasör","Destination"], language:["Arayüz dili","Interface language"], reduce:["Hareketi azalt","Reduce motion"],
  account:["Hesap bağlantısı","Account connection"], login:["ChatGPT ile giriş yap","Sign in with ChatGPT"], check:["Bağlantıyı kontrol et","Check connection"],
  loginStarted:["Girişi tarayıcıda tamamla. Ardından bağlantıyı kontrol et.","Finish signing in through your browser, then check the connection."],
  saved:["Kaydedildi","Saved"], done:["Bitti","Done"], approve:["Bu kez izin ver","Allow once"], deny:["İzin verme","Decline"],
  askPermission:["Codex onayını bekliyor","Codex needs your approval"], reply:["Yanıtla","Reply"],
  noChanges:["Dosya değişikliği yok.","No file changes."], limited:["Uzun farkın ilk bölümü gösteriliyor.","Showing the first part of a large diff."],
  conflict:["Bu dosyalar ana projede de değişti. İki sürüm de korundu.","These files also changed in the original project. Both versions were preserved."],
  branchChanged:["Açık Git dalı değişti. Önce görevin başladığı dala geri dön.","The checked-out branch changed. Switch back to the task’s original branch."],
  unresolved:["Projede çözülmemiş bir Git çakışması var.","The project has unresolved Git conflicts."],
  submodules:["Bu sürümde Git alt modülü içeren projeler desteklenmiyor.","Projects containing Git submodules are not supported in this release."],
  pickProject:["Önce bir proje aç.","Open a project first."], gitProject:["En az bir kaydı (commit) olan bir Git proje klasörü seç.","Choose a Git project folder with at least one commit."],
  busy:["Görev sürüyor. Lütfen biraz bekle.","This task is busy. Please wait."], empty:["Önce bir mesaj yaz.","Enter a message first."],
  expired:["Bu istek artık açık değil.","This request is no longer active."], operation:["İşlem tamamlanamadı.","The operation couldn’t finish."],
  sessionEnded:["Codex oturumu kapandı.","The Codex session closed."], missing:["Görev bulunamadı.","Task not found."],
  localProblem:["Uygulamaya bağlanılamadı. Pencereyi kapatıp Agora’yı yeniden aç.","Connection lost. Close the window and reopen Agora."],
  follow:["Bu görevle ilgili bir şey iste…","Ask for a change to this task…"], confirmFile:["değişen dosya","changed files"],
  noAccount:["Codex CLI kurulumunu ve ChatGPT girişini kontrol et.","Check the Codex CLI installation and ChatGPT sign-in."],
  loading:["Açılıyor…","Opening…"], selectedTask:["Görev","Task"], request:["İstenen işlem","Requested action"],
  install:["Bu bilgisayarda resmî Codex CLI gerekli.","The official Codex CLI is required on this computer."],
  question:["Yanıt gereken soru","Question for you"], tech:["Teknik ayrıntılar","Technical details"],
  emptyChat:["Bir görev seçtiğinde konuşması burada görünür.","Select a task to see its conversation."],
  stoppedCopy:["Görevi durdurunca o ana kadarki dosyalar korunur.","Stopping keeps the files changed so far."]
};
Object.assign(words,{
 connectBufferDesktop:["Önce bu yayın adımını bilgisayarda açıp Buffer hesabını bağla. Ardından telefonda yayını onaylayabilirsin.","Open this publishing step on your computer to connect Buffer. Then review and approve the post on your phone."],
 noNetwork:["Özel ağ adresi bulunamadı. Bilgisayarı Wi-Fi ağına bağlayıp tekrar dene.","No private address found. Connect the computer to Wi-Fi and try again."],
 pairRequired:["Bağlanmak için bilgisayardaki kodu gir.","Enter the code shown on your computer."],
 wrongCode:["Kod eşleşmedi. Sekiz rakamı kontrol et.","The code did not match. Check the eight digits."],
 codeExpired:["Bilgisayarda Telefondan erişim’i açıp yeni kod al.","Open Phone access on the computer to get a new code."],
 desktopOnly:["Bu işlem bilgisayardaki Agora penceresinde tamamlanır.","Complete this action in Agora on your computer."],
 staleProject:["Açık proje değişti. Yeni projeyi kontrol edip işlemi tekrar aç.","The active project changed. Check it and reopen this action."],
 staleFlow:["Süreç başka bir pencerede değişti. Haritayı yeniden aç.","The workflow changed in another window. Reopen the map."],
 startedStage:["Alıcı görev başladı. Kopyasını düzenle ile yeni akışı kurabilirsin.","The receiving task has started. Use Edit a copy to change its inputs."],
 approvalChanged:["Teslim güncellendi. Onay adımını yeniden açıp son sürümü incele.","A delivery changed. Reopen the approval step and review the latest version."],
 cycle:["Bir iş kendi çıktısını bekliyor. Döngüyü kırmak için bir bağlantıyı kaldır.","A task is waiting for its own output. Remove one connection to break the loop."],
 bufferLast:["Buffer yayın adımını sürecin sonunda kullan.","Use Buffer publishing as a final step."],
 joinConflict:["İki teslim aynı dosyada çakışıyor. İlgili görevleri açıp çakışan düzenlemeyi düzelt ve tekrar devret.","Two deliveries conflict. Open the source tasks, reconcile the edits, then try the handoff again."],
 projectName:["Klasör adı için kısa bir isim kullan.","Choose a short, valid folder name."],
 projectExists:["Bu isimde bir proje var. Başka bir isim ver.","A project already has that name. Choose a different name."],
 futureDate:["İleri bir tarih ve saat seç.","Choose a future date and time."],
 mediaURL:["Bu gönderi için herkesin açabileceği bir HTTPS medya bağlantısı gir.","Enter a publicly accessible HTTPS media link for this post."],
 noChannels:["Buffer hesabında bağlı bir kanal olmalı.","Connect at least one channel to your Buffer account."],
 bufferError:["Buffer işlemi tamamlayamadı.","Buffer could not complete the request."],
 checkQueue:["Gönderim sonucu doğrulanamadı. Buffer yayın takvimini kontrol et.","The submission could not be verified. Check the Buffer publishing calendar."],
 approvalNeeded:["Bu adım senin onayını bekliyor.","This step needs your approval."],
 previousStage:["Önce bu karta bağlı işler teslim edilmeli.","The tasks feeding this card must finish first."],
 gitProject:["Bu klasörde kayıtlı bir Git projesi bulunamadı. Proje aç menüsünden yeni proje oluşturabilirsin.","This folder needs a Git project with a first commit. You can create a new project in Open project."]
});
const onPhone=location.hostname!=="127.0.0.1";
let key=onPhone?sessionStorage.getItem("agoraPhone"):location.hash.slice(1)||sessionStorage.getItem("imeceKey");
if(key&&!onPhone) sessionStorage.setItem("imeceKey",key);
history.replaceState(null,"",location.pathname);
let state={lang:"tr",tasks:[]}, selected=null, tab="preview", signature="", reqSignature="", contentSignature="", paintID=0, polling=false, syncing=0;
const t=k=>(words[k]||[k,k])[state.lang==="en"?1:0];
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
let showOriginal=false;
const readable = text => text.replace(/\[([^\]]+)\]\(<?[^)]+>?\)/g,"$1").replaceAll(String.fromCharCode(96),"");
const task=()=>state.tasks.find(x=>x.id===selected);
const busy=s=>["starting","running","waiting","applying"].includes(s);
function errorText(e){return (words[e.code]?t(e.code):t("operation"))+(e.detail?"\n"+e.detail:"")}
let noticeTimer;
function notice(text){$("notice").textContent=text;$("notice").hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$("notice").hidden=true,7500)}
async function api(method,args={}){
  const r=await fetch("/action",{method:"POST",headers:{"Content-Type":"application/json","X-Studio-Key":key},body:JSON.stringify({method,args,project:state.project})});
  if(r.status===401&&onPhone){sessionStorage.removeItem("agoraPhone");key=null;phonePair();throw {code:"pairRequired"}}
  if(!r.ok) throw {code:"localProblem"};
  const b=await r.json();if(b.error)throw {code:b.error,detail:b.detail};return b.result;
}
function button(label,fn,cls=""){const b=el("button",cls,label);b.type="button";b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){report(e)}finally{b.disabled=false}};return b}
function report(e){const message=errorText(e);if($("dialog").open){let n=$("formError");if(!n){n=el("p","inlineErr");n.id="formError";$("modalBody").append(n)}n.textContent=message}else notice(message)}
function modal(title,children,buttons){$("modalTitle").textContent=title;$("modalBody").replaceChildren(...children);$("modalActions").replaceChildren(...buttons);if(!$("dialog").open)$("dialog").showModal()}
const close=()=>$("dialog").close();
function badge(status){const s=el("span",status);s.append(el("i","dot"),document.createTextNode(t(status)));return s}
async function sync(force=false){
 const version=++syncing;const next=await api("state");if(version!==syncing)return;
 const changed=next.project!==state.project;state=next;if(changed){showOriginal=false;close()}
 if(changed||!state.tasks.some(x=>x.id===selected)){selected=state.tasks[0]?.id||null;tab="preview"}
 const sig=JSON.stringify([state,selected,tab]);if(force||sig!==signature){signature=sig;await render(force)}
}
async function render(force){
 document.documentElement.lang=state.lang;document.body.classList.toggle("reduce",state.reduce);
 $("closeModal").setAttribute("aria-label",t("close"));$("prefs").textContent=t("settings");$("account").replaceChildren(badge(state.account));
 $("where").textContent=t("studio");$("heading").textContent=state.project?state.project.split(/[\\/]/).pop():t("home");
 $("choose").textContent=t("choose");$("newTask").textContent=t("newTask");$("newTask").hidden=!state.project;
 $("welcome").hidden=!!state.project;$("team").hidden=$("board").hidden=!state.project;
 $("welcomeTitle").textContent=t("welcome");$("welcomeText").textContent=t("intro");$("sample").textContent=t("sample");
 $("marketing").textContent=T("Pazarlama ofisini aç","Open marketing studio");
 $("guide").textContent=T("Nasıl çalışır?","Quick guide");
 $("welcomeTitle").textContent=T("Ekibinle tanış","Meet your team");
 $("welcomeText").textContent=T("Pazarlama ofisinde ekibi ve iş dağılımını gez. Bir web projesinde sonucu görmek için Kıyı örneğini aç. İkisini de hesap bağlamadan inceleyebilirsin.","Explore the team and its workflow in the marketing studio. Open the Kıyı website to try a preview. You can explore both before connecting an account.");
 $("officeHint").textContent=T("Görev vermek için portreyi seç. İsmin yanındaki ⓘ kişinin rolünü ve görevlerini açar.","Select a portrait to assign work. The ⓘ beside a name opens that person’s role and assignments.");
 $("tabHint").textContent=tabExplanation(tab);
 $("firstGuide").hidden=!!state.project;
 if(!state.project)$("firstGuide").replaceChildren(...["preview","chat","files"].map(id=>{const entry=el("div");entry.append(el("strong","",t(id)),el("p","helper",tabExplanation(id)));return entry}));
 renderNavigation();
 if(page==="flows"){drawFlows();return}
 if(page==="workspace"){drawPeople();drawOps();return}
 if(!state.project)return;
 drawOffice();
 $("teamTitle").textContent=T("Ofiste","In the office");$("counts").textContent=["running","waiting","ready"].map((s,i)=>[state.tasks.filter(x=>x.status===s).length,["live","waitingCount","readyCount"][i]]).filter(([n])=>n).map(([n,k])=>n+" "+t(k)).join(" · ");
 const cards=state.tasks.map((x,i)=>{
   const d=button("",async()=>{selected=x.id;showOriginal=false;tab="preview";await sync(true)},"desk h"+((state.tasks.length-1-i)%4)+" "+x.status+(selected===x.id?" selected":""));
   d.setAttribute("aria-pressed",String(selected===x.id));const info=el("span"),last=x.messages.at(-1);
   info.append(el("strong","",x.title),el("em","",(x.engine==="claude"?"Claude Code":"Codex")+" · "+t(x.status)));
   const question=x.requests?.[0]?.params;const excerpt=question?.questions?.[0]?.question||question?.command||question?.reason||x.activity||(last?.role==="agent"?last.text:"");
   if(excerpt)info.append(el("em","",readable(excerpt)));const ho=handoverText(x);if(ho)info.append(el("em","handover",ho));d.title=[x.title,excerpt].filter(Boolean).join("\n");d.classList.add("taskChip");d.append(info);return d;
 });
 $("desks").replaceChildren(...(cards.length?cards:[el("p","emptyteam",t("emptyDesk"))]));
 const x=task();$("context").textContent=x&&!(showOriginal&&tab==="preview")?x.title:t("original");$("context").title=x?.title||state.project;
 $("taskStatus").replaceChildren(...(x?[badge(x.status),...(handoverText(x)?[el("span","handover",handoverText(x))]:[])]:[]));
 $("tabs").replaceChildren(...(x?["preview","chat","files"]:["preview"]).map(k=>{const b=button(t(k),async()=>{tab=k;await sync(true)},"tab"+(tab===k?" on":""));b.setAttribute("role","tab");b.setAttribute("aria-selected",String(tab===k));return b}));
 $("refresh").title=t("refresh");$("refresh").setAttribute("aria-label",t("refresh"));
 const rs=JSON.stringify([selected,x?.requests,state.lang]);if(rs!==reqSignature){reqSignature=rs;renderRequests(x)}
 const cs=JSON.stringify([state.project,selected,tab,state.lang,x?.status,tab==="chat"?x?.messages:null]);
 if(force||cs!==contentSignature){contentSignature=cs;await view(x,++paintID)}
}
function renderRequests(x){
 const box=$("requests");box.replaceChildren();
 for(const r of x?.requests||[]){
   const n=el("section","request"),p=r.params,inputs={};
   n.append(el("strong","",r.kind.includes("UserInput")?t("question"):(x.engine==="claude"?t("claudePermission"):t("askPermission"))));
   if(r.kind.includes("UserInput")){
     for(const q of p.questions){const label=el("label","",q.question);const a=el("input");a.type=q.isSecret?"password":"text";
       if(q.options?.length){const choices=el("div","actions");q.options.forEach(o=>choices.append(button(o.label,()=>{a.value=o.label}, "plain")));label.append(choices)}
       label.append(a);n.append(label);inputs[q.id]=a}
   }else{n.append(el("p","",p.reason||p.command||t("request")));const detail=el("details");detail.append(el("summary","",t("tech")),el("pre","",JSON.stringify(p,null,2)));n.append(detail)}
   const actions=el("div","actions");const answer=async allow=>{await api("answer",{key:x.id,request:r.key,allow,answers:Object.fromEntries(Object.entries(inputs).map(([k,a])=>[k,a.value]))});await sync()};
   actions.append(button(t(r.kind.includes("UserInput")?"reply":"approve"),()=>answer(true),"primary"));
   if(!r.kind.includes("UserInput"))actions.append(button(t("deny"),()=>answer(false)));n.append(actions);box.append(n)
 }
}
async function view(x,epoch){
 const v=$("view"),actions=$("review");actions.replaceChildren();
 if(tab==="preview"){
   v.replaceChildren(el("p","placeholder",t("loading")));
   const url=await api("preview",{key:showOriginal?null:selected});if(epoch!==paintID)return;
   if(url){const frame=el("iframe");frame.sandbox="allow-scripts";frame.title=t("preview")+" · "+(showOriginal?t("original"):x?.title||t("original"));frame.src=url;v.replaceChildren(frame)}
   else if(x&&!showOriginal&&x.messages.some(m=>m.role==="agent")){
     const result=[...x.messages].reverse().find(m=>m.role==="agent");
     const paper=el("article","textPreview");paper.append(el("small","",T("Yazılı teslim","Written delivery")),el("p","",readable(result.text)));v.replaceChildren(paper);
   }else v.replaceChildren(el("p","placeholder",x?t("noPreview"):T("Burada bir site önizlemesi görünebilir. Kıyı örneğini Proje aç menüsünden deneyebilir veya ekibine ilk görevini verebilirsin.","A website preview can appear here. Try the Kıyı sample in Open project or assign your first task.")));
 }else if(tab==="files"&&x){
   const d=await api("diff",{key:x.id});if(epoch!==paintID)return;const box=el("div","files"),ul=el("ul");
   d.files.forEach(f=>ul.append(el("li","",f)));box.append(ul,el(d.patch?"pre":"p","",d.patch||t("noChanges")));if(d.truncated)box.append(el("small","",t("limited")));v.replaceChildren(box);
 }else if(x){
   const old=v.querySelector("textarea");const draft=old?.dataset.task===x.id?old.value:"";const focused=old&&document.activeElement===old;
   const list=el("div","messages");for(const m of x.messages){const p=el("div","message "+m.role);p.append(el("small","",m.role==="agent"?(x.engine==="claude"?"Claude Code":"Codex"):t(m.role==="user"?"me":"error")),document.createTextNode(m.role==="error"?(words[m.text]?t(m.text):m.text):m.text));list.append(p)}
   v.replaceChildren(list);list.scrollTop=list.scrollHeight;
   if(x.status!=="applied"){const form=el("div","composer"),input=el("textarea");input.rows=2;input.placeholder=t("follow");input.setAttribute("aria-label",t("ask"));input.dataset.task=x.id;input.value=draft;
     form.append(input,button(t("send"),async()=>{await api("message",{key:x.id,text:input.value});input.value="";await sync(true)},"primary"));v.append(form);if(focused)input.focus()}
 }
 if(epoch!==paintID||!x)return;
 if(tab==="preview")actions.append(button(t(showOriginal?"previewTask":"previewBase"),async()=>{showOriginal=!showOriginal;await sync(true)},"plain"));
 if(!busy(x.status))actions.append(button(t("handoff"),()=>assign(x.id),"plain"));
 if(busy(x.status))actions.append(button(t("stop"),async()=>{await api("stop",{key:x.id});await sync()}));
 else if(x.status!=="applied"){
   actions.append(button(t("apply"),()=>confirmApply(x),"primary"),button(t("keep"),()=>notice(t("kept")),"plain"));
 }
}
async function confirmApply(x){
 const d=await api("diff",{key:x.id});if(!d.files.length){notice(t("noChanges"));return}
 modal(t("confirm"),[el("p","",d.files.length+" "+t("confirmFile")),el("pre","",d.files.join("\n")),el("small","",t("target")),el("p","",x.project)],
 [button(t("cancel"),close),button(t("apply"),async()=>{await api("apply",{key:x.id,expected:d.digest});close();await sync(true);notice(t("applied"))},"primary")]);
}
function assign(parent=null,personId=null){
 if(state.account!=="connected" && state.claude!=="connected"){preferences();return}
 const engines=el("select"), label=el("label","",T("Araç","Tool")+" ");
 for(const [id,name,account] of [["codex","Codex",state.account],["claude","Claude Code",state.claude]]){
   const option=el("option","",name);option.value=id;option.disabled=account!=="connected";engines.append(option)
 }
 const people=personSelect(personId);
 engines.value=state.account==="connected"?"codex":"claude";label.append(engines);
 const configure=()=>{const preferred=state.agents[people.value]?.engine;if(!engines.querySelector('option[value="'+preferred+'"]')?.disabled)engines.value=preferred};configure();people.onchange=configure;
 const input=el("textarea");input.rows=4;input.placeholder=t("hint");input.setAttribute("aria-label",t("compose"));
 if(parent)input.value=t("reviewHint");
 modal(t(parent?"nextAgent":"compose"),[field(t("agent"),people),label,input],
 [button(t("cancel"),close),button(t("startTask"),async()=>{selected=await api("create",{text:input.value,engine:engines.value,parent,agent:people.value});page="office";showOriginal=false;tab="preview";close();await sync(true)},"primary")]);input.focus()
}
function preferences(){
 const choice=el("select");for(const [value,label] of [["tr","Türkçe"],["en","English"]]){const o=el("option","",label);o.value=value;choice.append(o)}choice.value=state.lang;
 const lang=el("label","",t("language")+" ");lang.append(choice);const reduce=el("input");reduce.type="checkbox";reduce.checked=state.reduce;const motion=el("label");motion.append(reduce,document.createTextNode(" "+t("reduce")));
 const status=el("div","divider");status.append(el("small","",t("account")),el("p","",t(state.account)));const controls=el("div","actions");
 status.append(el("p","",t("claude_"+state.claude)));
 if(state.claude==="unavailable")status.append(el("p","helper",T("Claude Code komut satırı aracını kur. Terminal’de claude auth login ile Claude hesabına giriş yap, ardından burada bağlantıyı kontrol et.","Install the Claude Code CLI. Run claude auth login in Terminal, sign in with your Claude account, then check the connection here.")));
 if(!onPhone&&["signedOut","accountType"].includes(state.claude))controls.append(button("Claude Code · "+t("loginClaude"),async()=>{await api("login",{engine:"claude"});notice(t("loginStarted"))}));
 if(state.account==="unavailable")status.append(el("p","meta",t("install")));
 if(!onPhone&&["signedOut","accountType"].includes(state.account))controls.append(button(t("login"),async()=>{await api("login");notice(t("loginStarted"))}));
 controls.append(button(t("check"),async()=>{await api("renew");await sync();preferences()}));status.append(controls);
 choice.onchange=async()=>{await api("settings",{lang:choice.value});await sync(true);preferences()};
 reduce.onchange=async()=>{await api("settings",{reduce:reduce.checked});await sync()};
 modal(t("settings"),[lang,motion,...(onPhone?[]:[button(T("Telefondan erişim","Phone access"),()=>phoneAccess())]),status],[button(t("done"),close,"primary")]);
}
function bind(id,fn){$(id).onclick=async()=>{$(id).disabled=true;try{await fn()}catch(e){report(e)}finally{$(id).disabled=false}}}
bind("prefs",preferences);bind("account",preferences);bind("newTask",assign);bind("closeModal",close);
bind("sample",async()=>{await api("example");await sync(true)});bind("choose",projectMenu);bind("guide",quickGuide);bind("marketing",openMarketing);
bind("refresh",()=>sync(true));$("modalForm").onsubmit=e=>e.preventDefault();
async function tick(){if(onPhone&&!key){phonePair();return}if(polling)return;polling=true;try{await sync()}catch(e){report(e)}finally{polling=false}}
tick();setInterval(tick,950);


if(!onPhone)window.addEventListener("pagehide",()=>{fetch("/action",{method:"POST",keepalive:true,headers:{"Content-Type":"application/json","X-Studio-Key":key},body:JSON.stringify({method:"windowClosed"})}).catch(()=>{})});
