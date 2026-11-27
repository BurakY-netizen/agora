"use strict";
/* Yönetim: parallel limit, usage, daily caps, schedules, Buffer mode, office rules, team import. */
Object.assign(words,{
 queued:["Sırada bekliyor","Queued"],
 rejected:["Kontrolden geçmedi","Failed review"],
 reviewFailed:["Kontrolcü bu teslimi geçirmedi. Önceki adımı düzeltip kontrolcüye yeniden baktır.","The reviewer did not pass this delivery. Fix the earlier step and ask the reviewer to check again."],
 reviewStale:["Kontrol edilen teslim sonradan değişti. Kontrolcü görevini açıp yeniden kontrol ettir.","The reviewed delivery changed. Open the reviewer task and ask for a new check."],
 dailyLimit:["Bugünkü görev sınırına ulaşıldı. Yönetim sayfasından sınırı değiştirebilirsin.","Today's task limit is reached. Change it on the Operations page."],
 invalidSetting:["Ayar değeri geçerli değil.","That setting is not valid."],
 invalidSchedule:["Zamanlama için başlık, ajan, saat ve en az bir gün seç.","Choose a title, agent, time and at least one day."],
 noAgentsFolder:["Bu projede agents klasöründe rol dosyası (.md) bulunamadı.","No role files (.md) found in this project's agents folder."]
});
const DAYS=[["Pzt","Mon"],["Sal","Tue"],["Çar","Wed"],["Per","Thu"],["Cum","Fri"],["Cmt","Sat"],["Paz","Sun"]];
const HANDOVER_WORDS={done:["Tamam","Done"],partial:["Kısmen","Partial"],blocked:["Takıldı","Blocked"],unknown:["Belirsiz","Unclear"]};
function handoverText(x){
  const parts=[];
  if(x.handover?.status)parts.push(T("Teslim: ","Handover: ")+(HANDOVER_WORDS[x.handover.status]||HANDOVER_WORDS.unknown)[state.lang==="en"?1:0]);
  if(x.verdict)parts.push(x.verdict==="pass"?T("Kontrol: Geçti","Review: Passed"):x.verdict==="fail"?T("Kontrol: Kaldı","Review: Failed"):T("Kontrol: Karar yazılmadı","Review: No verdict"));
  return parts.join(" · ");
}
function opsCard(title,hint,...children){
  const c=el("article","opsCard");c.append(el("h3","",title));if(hint)c.append(el("p","helper",hint));c.append(...children);return c;
}
function usageTable(u){
  const table=el("table","usage"),head=el("tr");
  for(const h of ["",T("Görev","Runs"),T("Dakika","Minutes"),T("Token","Tokens"),T("Maliyet ($)","Cost ($)")])head.append(el("th","",h));
  table.append(head);
  for(const [span,label] of [["today",T("Bugün","Today")],["week",T("Son 7 gün","Last 7 days")]])
    for(const engine of ["codex","claude"]){
      const r=u[span][engine],row=el("tr");
      row.append(el("td","",label+" · "+(engine==="claude"?"Claude Code":"Codex")),el("td","",String(r.runs)),el("td","",String(r.minutes)),
        el("td","",r.tokens?r.tokens.toLocaleString():"—"),el("td","",r.cost?String(r.cost):"—"));
      table.append(row);
    }
  return table;
}
function drawOps(){
  const area=$("ops"),o=state.ops;
  if(!o){area.replaceChildren(el("p","helper",T("Yükleniyor…","Loading…")));return}
  const head=el("div","line");head.append(el("h2","",T("Yönetim","Operations")));head.style.marginTop="40px";
  // Parallel limit and queue
  const parallel=el("select");for(let i=1;i<=6;i++)parallel.add(new Option(String(i),String(i)));parallel.value=String(o.maxParallel);
  const queued=o.queue.map(q=>{const x=state.tasks.find(t=>t.id===q.id);const row=el("div","linkRow");
    row.append(el("span","",x?x.title:q.text),button(T("Sıradan çıkar","Remove"),async()=>{await api("dequeue",{key:q.id});await sync(true)},"cut"));return row});
  const limitCard=opsCard(T("Aynı anda çalışan görev","Tasks at the same time"),
    T("Sınır dolunca yeni görevler sıraya girer ve biri bitince kendiliğinden başlar.","When the limit is reached, new tasks wait in a queue and start automatically."),
    field(T("En fazla","At most"),parallel),
    el("p","meta",T("Şu an çalışan: ","Running now: ")+o.running+" · "+T("Sırada: ","Queued: ")+o.queue.length),...queued,
    button(T("Kaydet","Save"),async()=>{await api("operations",{maxParallel:Number(parallel.value)});notice(t("saved"));await sync(true)},"primary"));
  // Usage and daily caps
  const capCodex=el("input"),capClaude=el("input");
  for(const [n,v] of [[capCodex,o.dailyLimit.codex],[capClaude,o.dailyLimit.claude]]){n.type="number";n.min="0";n.max="500";n.value=String(v)}
  const busiest=Object.entries(o.usage.agents).sort((a,b)=>b[1]-a[1]).slice(0,6).map(([id,n])=>(state.agents[id]?.name||id)+" "+n).join(" · ");
  const usageCard=opsCard(T("Kullanım","Usage"),
    T("Her görevin süresi ve aracın bildirdiği token sayısı burada toplanır. Claude Code maliyeti dolar olarak bildirir, abonelikte bu sadece bir göstergedir.","Duration and the tool's reported tokens for every task. Claude Code reports a dollar figure, which is only indicative on a subscription."),
    usageTable(o.usage),el("p","meta",busiest?T("Bu hafta en çok çalışan: ","Busiest this week: ")+busiest:T("Bu hafta henüz görev yok.","No tasks this week yet.")),
    field(T("Codex günlük görev sınırı (0 = sınır yok)","Codex daily task cap (0 = none)"),capCodex),
    field(T("Claude Code günlük görev sınırı (0 = sınır yok)","Claude Code daily task cap (0 = none)"),capClaude),
    button(T("Sınırları kaydet","Save caps"),async()=>{await api("operations",{dailyLimit:{codex:Number(capCodex.value)||0,claude:Number(capClaude.value)||0}});notice(t("saved"));await sync(true)},"primary"));
  // Schedules
  const list=o.schedules.filter(s=>s.project===state.project).map(s=>{
    const row=el("div","linkRow"),who=state.agents[s.agent]?.name||s.agent;
    const days=s.days.map(d=>DAYS[d][state.lang==="en"?1:0]).join(", ");
    const last=s.last?(T(" · son: ","· last: ")+s.last+(s.lastResult.startsWith("error:")?T(" (hata)"," (error)"):"")):"";
    row.append(el("span","",s.at+" · "+days+" · "+who+" · "+s.title+last),button(T("Sil","Delete"),async()=>{await api("unschedule",{key:s.id});await sync(true)},"cut"));
    return row;
  });
  const addCard=opsCard(T("Zamanlanmış görevler","Scheduled tasks"),
    T("Agora açıkken ve Mac uyanıkken çalışır. Mac uykudaysa, aynı gün içinde Agora açılınca kaçırdığı görevi bir kez çalıştırır. Gece zinciri gibi işler bulutta kalmalı.","Runs while Agora is open and the Mac is awake. A task missed during sleep runs once when Agora opens the same day. Nightly pipelines belong in the cloud."),
    ...(list.length?list:[el("p","meta",state.project?T("Bu projede zamanlanmış görev yok.","No scheduled tasks in this project."):T("Önce bir proje aç.","Open a project first."))]),
    button(T("+ Zamanlanmış görev","+ Scheduled task"),()=>scheduleEditor(),""));
  // Buffer mode
  const mode=el("select");mode.add(new Option(T("Sadece taslak (önerilen)","Drafts only (recommended)"),"draft"));mode.add(new Option(T("Zamanlanmış gönderi","Scheduled post"),"scheduled"));mode.value=o.bufferMode;
  const bufferCard=opsCard("Buffer",T("Taslak modunda gönderi Buffer'da Taslaklar'a düşer. Sıraya almayı sen yaparsın.","In draft mode the post lands in Buffer Drafts. You add it to the queue yourself."),
    field(T("Yayın adımı","Publishing step"),mode),button(T("Kaydet","Save"),async()=>{await api("operations",{bufferMode:mode.value});notice(t("saved"));await sync(true)},"primary"));
  // Office rules
  const rules=el("textarea");rules.value=o.rules;rules.rows=8;
  const rulesCard=opsCard(T("Ofis kuralları","Office rules"),T("Her ajanın her görevinin başına eklenir.","Added to the start of every agent task."),
    rules,button(T("Kaydet","Save"),async()=>{await api("operations",{rules:rules.value});notice(t("saved"));await sync(true)},"primary"));
  // Team import
  const teamCard=opsCard(T("Ekibini içeri aktar","Import your team"),
    T("Açık projedeki agents klasörünün her .md rol dosyası bir ajan olur. Rol dosyası ajanın talimatı olur, .claude/agent-memory/<ad>/MEMORY.md varsa ajan hafızasını oradan okuyup günceller. Kontrolcü bağımsız kontrolcü olarak işaretlenir.","Every .md role file in the open project's agents folder becomes an agent, with the file as its instructions and .claude/agent-memory/<name>/MEMORY.md as its memory. The reviewer is marked as an independent reviewer."),
    button(T("agents klasöründen aktar","Import from agents folder"),async()=>{const keys=await api("importTeam",{});notice(T(keys.length+" ajan aktarıldı.",keys.length+" agents imported."));page="workspace";await sync(true)},"primary"));
  area.replaceChildren(head,el("div","opsGrid"),);
  area.querySelector(".opsGrid").append(limitCard,usageCard,addCard,bufferCard,rulesCard,teamCard);
}
function scheduleEditor(){
  if(!state.project){projectMenu();return}
  const title=el("textarea");title.rows=3;title.placeholder=T("Örn. Dünkü çalışmaları özetle ve bekleyen kararları listele.","E.g. Summarise yesterday's work and list pending decisions.");
  const who=personSelect(roster()[0]?.id),at=el("input");at.type="time";at.value="09:00";
  const days=el("div","days"),checks=DAYS.map(([tr,en],i)=>{const l=el("label","day"),c=el("input");c.type="checkbox";c.checked=i<5;l.append(c,el("span","",T(tr,en)));days.append(l);return c});
  modal(T("Zamanlanmış görev","Scheduled task"),[field(T("Görev","Task"),title),field(T("Ajan","Agent"),who),field(T("Saat","Time"),at),field(T("Günler","Days"),days)],
    [button(t("cancel"),close),button(T("Kaydet","Save"),async()=>{
      await api("schedule",{title:title.value,agent:who.value,at:at.value,days:checks.map((c,i)=>c.checked?i:-1).filter(i=>i>=0)});close();await sync(true);
    },"primary")]);
}
