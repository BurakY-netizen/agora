"use strict";
let page = sessionStorage.getItem("agoraView") || "office";
if(page==="people"||page==="ops")page="workspace";if(!["office","flows","workspace"].includes(page))page="office";
const T = (tr, en) => state.lang === "en" ? en : tr;
const localized = (a, key) => a[key + (state.lang === "en" ? "_en" : "")] || a[key] || "";
const roster = () => Object.values(state.agents || {}).filter(a=>(!a.project||a.project===state.project)&&!(state.teamProjects?.[state.project]&&["ada","atlas","selin","eren","mina","cem"].includes(a.id))).filter(a=>a.id.startsWith("marketing-") ? (state.project===state.marketingProject || !!state.marketingTeams?.[state.project]) : state.project!==state.marketingProject || !["ada","atlas","selin","eren","mina","cem"].includes(a.id));
const completeStage = x => x && ["ready", "applied"].includes(x.status);

function field(caption, control) {
  const n = el("label", "formField");
  n.append(el("span","",caption), control);
  return n;
}
function personSelect(initial, optional=false) {
  const s = el("select");
  if(optional) s.add(new Option(T("Ekip sorumlusu yok","No team lead"), ""));
  for(const a of roster()) s.add(new Option(a.name+" · "+localized(a,"role"), a.id));
  if(initial && state.agents[initial]) s.value=initial;
  return s;
}
function renderNavigation() {
  const nav=$("navigation");
  nav.hidden=false;nav.setAttribute("aria-label",T("Çalışma alanı","Workspace"));sessionStorage.setItem("agoraView",page);
  nav.replaceChildren(...[["office",T("Ofis","Office")],["flows",T("Süreçler","Workflows")],["workspace",T("Çalışma ortamı","Workspace")]].map(([id,text])=>{
    const b=button(text,async()=>{page=id;await sync(true)},page===id?"active":"");
    b.setAttribute("aria-current",page===id?"page":"false");
    return b;
  }));
  $("flows").hidden=page!=="flows";$("people").hidden=page!=="workspace";$("ops").hidden=page!=="workspace";
  $("welcome").hidden=$("firstGuide").hidden=!!state.project||page!=="office";
  $("team").hidden=$("board").hidden=!state.project||page!=="office";
}
function sprite(a) {
  const art=el("span","personArt sprite"+a.avatar);
  art.setAttribute("aria-hidden","true");
  return art;
}
async function openTask(x) {
  close();
  page="office";selected=x.id;showOriginal=false;tab="preview";
  await sync(true);
  $("board").scrollIntoView({block:"start"});
}
function assignments(a) {
  return state.tasks.filter(x=>x.agent===a.id);
}
function drawOffice() {
  const stations=roster().map(a=>{
    const jobs=assignments(a);
    const current=jobs.find(x=>x.status==="waiting") || jobs.find(x=>busy(x.status)) || jobs.find(x=>x.status==="ready");
    const n=el("article","station "+(current?.status||"idle"));
    const art=button("",()=>current?openTask(current):assign(null,a.id),"stationArt");
    art.append(sprite(a));
    art.setAttribute("aria-label",a.name+" · "+(current?t(current.status):t("newTask")));
    const plate=el("div","plate");
    const info=button("ⓘ",()=>profileView(a));
    info.setAttribute("aria-label",a.name+" · "+T("Ajan bilgileri","Agent profile"));
    plate.append(el("strong","",a.name),info);
    n.append(art,plate,el("span","occupation",localized(a,"role")));
    if(current) {
      const request=current.requests?.[0]?.params;
      const text=request?.questions?.[0]?.question||request?.reason||current.title;
      n.append(button(t(current.status)+" · "+text,()=>openTask(current),"deskStatus"));
    }
    return n;
  });
  const desks=[];
  for(let i=0;i<stations.length;i+=3){
    const desk=el("div","deskRow");desk.append(...stations.slice(i,i+3));
    const plant=el("i","linePlant");plant.setAttribute("aria-hidden","true");plant.append(el("b"));desk.append(plant);desks.push(desk);
  }
  $("officeFloor").replaceChildren(...desks);
  let add=$("addPerson");
  if(!add){add=button("",()=>editPerson(),"plain");add.id="addPerson";$("counts").after(add)}
  add.textContent=T("+ Ajan ekle","+ Add agent");
}
function profileView(a) {
  const intro=el("div","identity");
  intro.append(sprite(a),el("strong","",localized(a,"role")));
  const content=[intro];
  if(localized(a,"description"))content.push(el("p","",localized(a,"description")));
  content.push(el("small","",T("Sorumlulukları","Responsibilities")),el("p","",localized(a,"duty") || "—"));
  if(a.reviewer)content.push(el("p","meta",T("Bağımsız kontrolcü: bu ajanın KARAR: GEÇTİ demediği teslim bir sonraki adıma geçmez.","Independent reviewer: deliveries it does not pass cannot move on.")));
  if(a.source)content.push(el("p","meta",T("Rol dosyası: ","Role file: ")+a.source+(a.memoryPath?" · "+T("hafıza: ","memory: ")+a.memoryPath:"")));
  if(a.instructions){const d=el("details");d.append(el("summary","",T("Talimatlar","Instructions")),el("pre","roleText",a.instructions));content.push(d)}
  const mem=el("details");mem.append(el("summary","",T("Ajanın notları (önceki işlerden)","Agent notes (from earlier work)")));
  mem.ontoggle=async()=>{if(!mem.open||mem.dataset.loaded)return;mem.dataset.loaded="1";const text=await api("agentMemory",{agent:a.id});
    mem.append(el("pre","roleText",text||T("Henüz not yok. Ajan her teslimin sonunda Öğrendiklerim satırına yazdığını buraya ekler.","No notes yet. The agent adds its Lessons line here after each delivery.")));
    if(text)mem.append(button(T("Notları temizle","Clear notes"),async()=>{await api("clearMemory",{agent:a.id});close()},"cut"))};
  content.push(mem);
  const jobs=assignments(a), planned=state.flows.flatMap(f=>f.stages.map((s,i)=>({f,s,i}))).filter(({s,f,i})=>s.agent===a.id&&!state.tasks.some(x=>x.flow===f.id&&x.step===i));
  content.push(el("small","",T("Bu projedeki işleri","Work on this project")));
  for(const x of jobs) content.push(button(t(x.status)+" · "+x.title,()=>openTask(x),"jobLink"));
  for(const {s,f} of planned)content.push(button(f.title+" › "+s.title,async()=>{close();page="flows";await sync(true)},"jobLink"));
  const supervised=state.flows.filter(f=>f.chief===a.id);
  for(const f of supervised)content.push(button(T("Takip ettiği süreç","Supervising")+" · "+f.title,async()=>{close();page="flows";await sync(true)},"jobLink"));
  if(!jobs.length&&!planned.length&&!supervised.length)content.push(el("p","meta",T("Henüz görev verilmedi.","No assignments yet.")));
  modal(a.name,content,[button(T("Profili düzenle","Edit profile"),()=>editPerson(a)),button(t("newTask"),()=>assign(null,a.id),"primary")]);
}
function editPerson(a=null) {
  function input(value, multiline=false) {
    const n=el(multiline?"textarea":"input");
    if(!multiline)n.type="text";
    n.value=value||"";return n;
  }
  const name=input(a?.name),role=input(a&&localized(a,"role")),duty=input(a&&localized(a,"duty"),true),desc=input(a&&localized(a,"description"),true),orders=input(a?.instructions,true);
  orders.rows=6;const reviewer=el("input");reviewer.type="checkbox";reviewer.checked=!!a?.reviewer;
  const reviewerBox=el("label","day");reviewerBox.append(reviewer,el("span","",T("Bağımsız kontrolcü (düzeltmez, GEÇTİ veya KALDI der)","Independent reviewer (reports only, passes or fails)")));
  let avatar=a?.avatar??0;
  const looks=el("div","looks");
  function draw(){looks.replaceChildren(...Array.from({length:18},(_,i)=>{
    const b=button("",()=>{avatar=i;draw()},i===avatar?"chosen":"");
    b.append(sprite({avatar:i}));b.setAttribute("aria-label",T("Görünüm ","Appearance ")+(i+1));b.setAttribute("aria-pressed",String(i===avatar));return b;
  }))}
  draw();
  const engine=el("select");engine.add(new Option("Codex","codex"));engine.add(new Option("Claude Code","claude"));engine.value=a?.engine||"codex";
  const dept=el("select");
  for(const [id,tr,en] of departments)dept.add(new Option(T(tr,en),id));
  dept.value=a?departmentOf(a):"unassigned";
  modal(a?T("Profili düzenle","Edit profile"):T("Yeni ajan","New agent"),[
    looks,field(T("İsim","Name"),name),field(T("Rol","Role"),role),field(T("Birim","Department"),dept),field(T("Sorumlulukları","Responsibilities"),duty),
    field(T("Açıklama","Description"),desc),field(T("Talimatlar (her görevde ajana verilir)","Instructions (sent with every task)"),orders),reviewerBox,field(T("Kullandığı araç","Preferred tool"),engine)
  ],[button(t("cancel"),close),button(T("Kaydet","Save"),async()=>{
    if(!name.value.trim()){name.focus();return}
    await api("profile",{key:a?.id||null,name:name.value,role:role.value,duty:duty.value,description:desc.value,engine:engine.value,department:dept.value,avatar,instructions:orders.value,reviewer:reviewer.checked});
    close();await sync(true);
  },"primary")]);
}
function drawFlows() {
  const area=$("flows"),head=el("div","line");
  head.append(el("h2","",T("Süreçler","Workflows")),button(T("+ Süreç oluştur","+ Create workflow"),()=>state.project?planEditor():projectMenu(),"primary"));
  area.replaceChildren(head,el("p","helper",T("Bir kartı seçerek görevi ve çıktıyı kime vereceğini gör. Aynı sütundaki işler birlikte ilerleyebilir.","Select a card to see its task and recipients. Tasks in the same column can run in parallel.")));
  const others=Object.entries(state.flowProjects||{}).filter(([path])=>path!==state.project);
  if(others.length){
    const box=el("details","projectWorkflows");box.open=!state.flows.length;
    box.append(el("summary","",T("Diğer projelerdeki süreçler","Workflows in other projects")));
    for(const [path,titles] of others)box.append(button(path.split(/[\\/]/).pop()+" · "+titles.join(", "),async()=>{await api("reopen",{path});page="flows";await sync(true)},"jobLink"));
    area.append(box);
  }
  if(!state.project){
    area.append(el("p","flowEmpty",T("Süreçler projelere kaydedilir. Bir proje açabilir veya hazır kampanyayı inceleyebilirsin.","Workflows are saved with projects. Open a project or explore the sample campaign.")),button(T("Örnek süreci aç","Open sample workflow"),sampleFlow,"primary"));return;
  }
  if(!state.flows.length)area.append(button(T("Örnek süreci incele","Explore sample workflow"),sampleFlow));
  if(!state.companyFlows?.[state.project]?.reels)area.append(button(T("Pazarlama şirketini kur (3 süreç)","Set up the marketing company (3 workflows)"),async()=>{await api("addCompany");notice(T("Ekip ve 3 süreç hazır: Kampanya hattı, Reels hattı, Rehber hattı.","Team and 3 workflows ready."));await sync(true)},"primary"));
  if(!state.marketingTeams?.[state.project] && state.project!==state.marketingProject)area.append(button(T("Bu projeye pazarlama ekibini ekle","Add the marketing team to this project"),async()=>{await api("addMarketingTeam");await sync(true)}));
  if(!state.flows.length)area.append(el("p","flowEmpty",T("Yeni bir süreç oluştur ve ilk görevi kimin alacağını seç.","Create a workflow and choose who takes the first task.")));
  for(const f of [...state.flows].reverse())drawGraph(area,f);
  const other=state.tasks.filter(x=>!x.flow);
  if(other.length){
    const log=el("article","flowCard");log.append(el("h3","",T("Diğer görevler ve devirler","Other tasks and handoffs")));
    for(const x of other){
      const parent=state.tasks.find(p=>p.id===x.parent);
      const row=el("div","historyRow");
      if(parent)row.append(el("small","",T("Devraldığı iş","Handed off from")+" · "+parent.title));
      const owner=state.agents[x.agent]?.name || (x.engine==="claude"?"Claude Code":"Codex");
      row.append(button(owner+" · "+x.title,()=>openTask(x),"jobLink"),badge(x.status));log.append(row);
    }
    area.append(log);
  }
}

async function sampleFlow(){
  await api("marketing");page="flows";await sync(true);
}
const departments=[
  ["coordination","Koordinasyon","Coordination"],
  ["research","Müşteri araştırması ve strateji","Customer research and strategy"],
  ["design","Ürün ve tasarım","Product and design"],
  ["engineering","Mühendislik","Engineering"],
  ["growth","Pazarlama ve büyüme","Marketing and growth"],
  ["quality","Kalite ve ölçüm","Quality and measurement"],
  ["unassigned","Birimi seçilmemiş","Unassigned"]
];
function departmentOf(a){
  if(a.department)return a.department;
  const groups={
    coordination:["cem","marketing-16"],research:["ada","atlas","marketing-0","marketing-1"],
    design:["marketing-10","marketing-8"],engineering:["mina","marketing-9","marketing-14","marketing-15"],
    growth:["eren",...([2,3,4,5,6,7,13,17].map(i=>"marketing-"+i))],
    quality:["selin","marketing-11","marketing-12"]
  };
  return Object.keys(groups).find(k=>groups[k].includes(a.id))||"unassigned";
}
function drawPeople(){
  const area=$("people"),head=el("div","line");
  head.append(el("h2","",T("Ekip","Team")),button(T("+ Ajan ekle","+ Add agent"),()=>editPerson(),"primary"));
  const groupMember=a=>{const b=button("",()=>profileView(a),"orgMember");b.append(sprite(a),el("strong","",a.name),el("span","",localized(a,"role")));return b};
  const chart=el("div","orgChart"),owner=el("div","orgOwner"),lead=el("div","orgLead"),units=el("div","orgUnits");
  owner.append(el("small","",T("Şirket sahibi","Owner")),el("strong","",T("Sen","You")));
  const people=roster();
  lead.append(el("h3","",T("Koordinasyon","Coordination")),el("p","helper",T("İşi planlar, ekipleri eşgüdümler ve öğrendiklerini aktarır.","Plans work, coordinates teams and passes on what they learn.")));
  people.filter(a=>departmentOf(a)==="coordination").forEach(a=>lead.append(groupMember(a)));
  for(const [id,tr,en] of departments.slice(1)){
    const members=people.filter(a=>departmentOf(a)===id);
    if(id==="unassigned"&&!members.length)continue;
    const unit=el("article","orgUnit");unit.append(el("h3","",T(tr,en)));
    members.forEach(a=>unit.append(groupMember(a)));
    if(!members.length)unit.append(el("small","helper",T("Henüz üye yok","No members yet")));
    if(id==="quality")unit.append(el("p","orgReturn",T("Bulgular ve istisnalar sana raporlanır.","Findings and exceptions are reported to you.")));
    units.append(unit);
  }
  chart.append(owner,lead,units);area.replaceChildren(head,el("p","helper",T("Bir kişiyi seçerek rolünü ve görevlerini gör. Birimini profilinden değiştirebilirsin.","Select a person to see their role and assignments. Change their department in their profile.")),chart);
}
