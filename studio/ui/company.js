"use strict";
function tabExplanation(id){
  return ({
    preview:T("Önizleme, sitenin seçili görevden sonra nasıl göründüğünü gösterir. Metin teslimlerini Konuşma’da bulabilirsin.","Preview shows the website after the selected task. Find written deliverables in Conversation."),
    chat:T("Konuşma’da ajanın yanıtını oku, soru sor veya bir düzeltme iste.","Read the agent’s response, ask questions or request a revision here."),
    files:T("Dosyalar, ajanın eklediği ve değiştirdiği dosyaları gösterir. Hazırsa değişiklikleri projene aktarabilirsin.","Files shows what the agent added or changed. Apply the changes to your project when ready.")
  })[id];
}
async function openMarketing(){await api("marketing");page="office";close();await sync(true);window.scrollTo(0,0)}
function quickGuide(){
  const items=[T("Proje aç ile bir çalışma alanı seç. İlk kez deniyorsan pazarlama ofisini aç.","Open a project to choose a workspace. For a first visit, try the marketing studio."),
    T("Ofis’te bir portreye tıklayıp ne istediğini yaz. Gerçek görevler için Ayarlar’dan Codex veya Claude Code hesabını bağla.","Select a portrait in Office and describe what you want. Connect Codex or Claude Code in Settings to run live tasks."),
    T("Süreçler’de işi kimin devralacağını belirle. Hazır kartı seçip başlat; teslim hazır olunca sıradaki kişilere devredebilirsin.","In Workflows, choose who receives each result. Start a ready card, then hand its output to the next people.")];
  const list=el("ol","guideList");items.forEach(x=>list.append(el("li","",x)));
  const content=[list];for(const id of ["preview","chat","files"])content.push(el("strong","",t(id)),el("p","helper",tabExplanation(id)));
  modal(T("İlk adımlar","Getting started"),content,[button(t("choose"),projectMenu),button(t("done"),close,"primary")]);
}
function projectMenu(){
  const choice=(name,desc,fn)=>{const b=button("",fn,"projectChoice");b.append(el("strong","",name),el("span","",desc));return b};
  const create=()=>{const name=el("input");name.placeholder=T("Örn. Yeni ürünüm","E.g. My first campaign");
    modal(T("Yeni proje","New project"),[field(T("Projenin adı","Project name"),name),el("p","helper",T("Agora bilgisayarında boş bir proje klasörü oluşturur. Sonra ilk görevi ekibine verebilirsin.","Agora creates an empty project folder on your computer. You can then assign the first task."))],
    [button(t("cancel"),projectMenu),button(T("Oluştur","Create"),async()=>{await api("newProject",{name:name.value});page="office";close();await sync(true)},"primary")]);name.focus()};
  const recent=(state.recent||[]).filter(path=>path!==state.project).map(path=>choice(path.split(/[\\/]/).pop(),path,async()=>{await api("reopen",{path});page="office";close();await sync(true)}));
  modal(t("choose"),[
    choice(T("Pazarlama ofisini aç","Open marketing studio"),T("18 kişilik ekibi ve örnek kampanya sürecini gez.","Explore an 18-person team and its campaign workflow."),openMarketing),
    choice(T("Yeni proje oluştur","Create a project"),T("Sadece bir isim ver. İlk klasörü Agora hazırlasın.","Give it a name. Agora prepares the folder."),create),
    ...(onPhone?[]:[choice(T("Bilgisayardan klasör seç","Choose a folder"),T("Önceden en az bir sürümü kaydedilmiş bir Git projesi seç.","Choose an existing Git project with at least one saved commit."),async()=>{await api("pick");page="office";close();await sync(true)})]),
    choice(T("Kıyı web örneğini aç","Open Kıyı website example"),T("Önizlemeyi hazır bir site üzerinde dene.","Try Preview with a ready-made website."),async()=>{await api("example");page="office";close();await sync(true)}),...(recent.length?[el("strong","",T("Son projeler","Recent projects")),...recent]:[])],[button(t("close"),close)]);
}
const inputsOf=(step,i)=>step.deps??(i?[i-1]:[]);
function planEditor(f=null,copy=false){
  const title=el("input"),brief=el("textarea"),chief=personSelect(f?.chief,true),rows=el("div","processRows"),items=[];
  title.value=f?f.title+(copy?T(" · kopya"," · copy"):""):"";
  brief.value=f?.brief||"";brief.placeholder=T("Ürün, hedef kitle ve beklediğin sonuç…","Product, audience and desired outcome…");
  let serial=0;
  const add=(s={})=>items.push({id:serial++,title:s.title||"",agent:s.agent||roster()[0].id,kind:s.kind||"agent",action:s.action||"",deps:new Set(s.deps||[])});
  if(f)f.stages.forEach((s,i)=>add({...s,deps:inputsOf(s,i)}));else add();
  function paint(){
    rows.replaceChildren();
    items.forEach((item,i)=>{
      const row=el("details","processRow"),caption=el("summary"),name=el("input"),agent=personSelect(item.agent),kind=el("select"),connections=el("div","connections");
      name.value=item.title;name.placeholder=T("Örn. Senaryoyu yaz","E.g. Write the script");row.open=items.length===1;
      const label=()=>String(i+1)+". "+(item.title||T("Yeni adım","New step"));
      caption.textContent=label();
      name.oninput=()=>{item.title=name.value;caption.textContent=label();rows.querySelectorAll('[data-ref="'+item.id+'"]').forEach(n=>n.textContent=label())};
      agent.onchange=()=>item.agent=agent.value;
      kind.add(new Option(T("Ajan görevi","Agent task"),"agent"));kind.add(new Option(T("İnsan onayı","Human approval"),"approval"));
      const action=el("select");
      action.add(new Option(T("Sürece devam et","Continue workflow"),""));action.add(new Option(T("Buffer’da zamanla","Schedule in Buffer"),"buffer"));action.value=item.action;
      const after=field(T("Onaydan sonra","After approval"),action);
      kind.value=item.kind;after.hidden=item.kind!=="approval";
      kind.onchange=()=>{item.kind=kind.value;after.hidden=item.kind!=="approval";if(after.hidden){action.value="";item.action=""}};
      action.onchange=()=>item.action=action.value;
      const choices=el("details","inputChoices"),legend=el("summary");
      const count=()=>legend.textContent=T("Çıktısını beklediği adımlar","Wait for outputs from")+" ("+item.deps.size+")";count();
      choices.append(legend,el("p","helper",T("Bağımsız başlasın istiyorsan boş bırak. Birden fazla kutu seçersen hepsinin teslimini bekler.","Leave empty to start independently. Select several steps to wait for all their outputs.")));
      items.forEach((other,j)=>{if(other===item)return;
        const box=el("input"),l=el("label"),txt=el("span","",(j+1)+". "+(other.title||T("Yeni adım","New step")));
        txt.dataset.ref=other.id;box.type="checkbox";box.checked=item.deps.has(other.id);
        box.onchange=()=>{if(box.checked)item.deps.add(other.id);else item.deps.delete(other.id);count()};l.append(box,txt);connections.append(l)});
      choices.append(connections);
      row.append(caption,field(T("Görev","Task"),name),field(T("Kim yapacak?","Who owns it?"),agent),field(T("Adım türü","Step type"),kind),after,choices,button(T("Adımı kaldır","Remove step"),()=>{items.splice(i,1);items.forEach(x=>x.deps.delete(item.id));paint()},"plain"));
      rows.append(row);
    });
  }
  paint();
  modal(T("Süreç düzenleyicisi","Workflow editor"),[field(T("Sürecin adı","Workflow name"),title),field(T("Ekibe talimatın","Team brief"),brief),field(T("Süreci kim takip etsin?","Who oversees the workflow?"),chief),rows,
    button(T("+ Adım ekle","+ Add step"),()=>{add();paint();rows.lastChild.open=true;rows.lastChild.querySelector("input").focus()})],[button(t("cancel"),close),button(T("Süreci kaydet","Save workflow"),async()=>{
      const stages=items.map(x=>({title:x.title,agent:x.agent,kind:x.kind,action:x.action,deps:[...x.deps].map(id=>items.findIndex(y=>y.id===id))}));
      await api("plan",{key:copy?null:f?.id||null,revision:copy?null:f?.revision??0,title:title.value,brief:brief.value,chief:chief.value||null,stages});close();await sync(true);
    },"primary")]);
}
function drawGraph(area,f){
  const card=el("article","flowCard"),heading=el("div","line"),steps=f.stages.map((_,i)=>state.tasks.find(x=>x.flow===f.id&&x.step===i));
  const started=steps.some(Boolean)||Object.keys(f.deliveries||{}).length>0;
  heading.append(el("h3","",f.title),button(started?T("Kopyasını düzenle","Edit a copy"):T("Süreci düzenle","Edit workflow"),()=>planEditor(f,started)));
  card.append(heading);if(f.brief)card.append(el("p","helper",f.brief));
  const receiptValid=r=>r?.status==="approved"&&r.sources.every(([id,rev])=>state.tasks.some(x=>x.id===id&&x.revision===rev&&completeStage(x)));
  const finished=i=>completeStage(steps[i])||["scheduled","draft"].includes(f.deliveries?.[i]?.status)||receiptValid(f.deliveries?.[i]);
  const ready=i=>inputsOf(f.stages[i],i).every(finished);
  const status=i=>{const rec=f.deliveries?.[i];return rec?.status==="approved"?(receiptValid(rec)?T("Onaylandı","Approved"):T("Yeniden incele","Review again")):rec?(rec.status==="scheduled"?T("Zamanlandı","Scheduled"):rec.status==="draft"?T("Buffer'da taslak","Buffer draft"):T("Buffer takvimini kontrol et","Check Buffer calendar")):steps[i]?t(steps[i].status):ready(i)?T("Başlatılabilir","Ready to start"):T("Teslim bekliyor","Waiting for input")};
  const scroll=el("div","mapScroll"),map=el("div","processMap"),nodes=[],depths=[];
  scroll.tabIndex=0;scroll.setAttribute("aria-label",T("Süreç haritası, yatay kaydırılabilir","Workflow map, scroll horizontally"));
  const depth=i=>depths[i]??(depths[i]=Math.max(-1,...inputsOf(f.stages[i],i).map(depth))+1);
  const columns=[];
  const details=i=>{
    const s=f.stages[i],agent=state.agents[s.agent],contents=[el("p","",agent.name+" · "+localized(agent,"role")+" · "+status(i))];
    const deps=inputsOf(s,i),next=f.stages.map((step,j)=>inputsOf(step,j).includes(i)?j:-1).filter(j=>j>=0);
    for(const [label,indexes,incoming] of [[T("Çıktı aldığı kişiler","Receives work from"),deps,true],[T("Çıktıyı devralanlar","Hands work to"),next,false]]){
      if(!indexes.length)continue;
      contents.push(el("strong","",label));
      for(const j of indexes){
        const row=el("div","linkRow"),from=incoming?j:i,to=incoming?i:j;
        row.append(button(state.agents[f.stages[j].agent].name+" · "+f.stages[j].title,()=>details(j),"jobLink"));
        if(editable(to))row.append(button(T("Kopar","Disconnect"),()=>edgeDialog(from,to),"cut"));
        contents.push(row);
      }
    }
    if(editable(i))contents.push(button(T("+ Girdi bağla","+ Connect input"),()=>pickSource(i)));
    if(agent.engine==="claude")contents.push(el("p","helper",T("Bu görev Claude Code ile çalışır. Bağlantını Ayarlar’da görebilirsin.","This task runs in Claude Code. Check your connection in Settings.")));
    const actions=[button(t("close"),close)],receipt=f.deliveries?.[i];
    if(s.kind==="approval"&&!s.action&&ready(i)){
      actions.push(button(receiptValid(receipt)?T("Onayı incele","View approval"):T("Teslimi incele","Review delivery"),async()=>{
        const drafts=await api("reviewStage",{flow:f.id,index:i});
        const review=[el("p","helper",f.brief||s.title)];
        for(const d of drafts){review.push(el("strong","",d.title),el("p","approvalCopy",d.summary||T("Yazılı özet yok.","No written summary.")),button(T("Teslimi aç","Open delivery"),()=>openTask(state.tasks.find(x=>x.id===d.id))))}
        modal(s.title,review,[button(t("close"),close),button(T("Onayla ve devam et","Approve and continue"),async()=>{await api("approveStage",{flow:f.id,index:i,sources:drafts.map(d=>[d.id,d.revision])});close();await sync(true)},"primary")]);
      },"primary"));
    }else if(receipt&&receipt.status!=="approved")contents.push(el("p","",receipt.channel+" · "+(receipt.due?new Date(receipt.due).toLocaleString():T("taslak","draft"))+" · "+(receipt.post||status(i))));
    else if(steps[i])actions.push(button(T("Görevi ve teslimi aç","Open task and delivery"),()=>openTask(steps[i]),"primary"));
    else if(ready(i))actions.push(button(s.action==="buffer"?T("Yayını hazırla","Prepare publication"):T("Görevi başlat","Start task"),async()=>{
      if(s.action==="buffer"){await bufferForm(f,i);return}
      await api("advance",{flow:f.id,index:i});close();await sync(true);
    },"primary"));
    modal(s.title,contents,actions);
  };
  const editable=i=>!steps[i]&&!f.deliveries?.[i];
  async function changeEdge(source,target,connect){
    await api("connection",{flow:f.id,source,target,connect,revision:f.revision||0});close();await sync(true);
  }
  function edgeDialog(source,target){
    const names=[source,target].map(i=>state.agents[f.stages[i].agent].name+" · "+f.stages[i].title);
    const actions=[button(t("close"),close)];
    if(editable(target))actions.push(button(T("Bağlantıyı kopar","Disconnect"),async()=>{await changeEdge(source,target,false);notice(T("Bağlantı koparıldı.","Disconnected."))},"primary"));
    modal(T("Bağlantı","Connection"),[el("strong","",names[0]),el("p","helper",T("çıktısını şu göreve verir","hands its output to")),el("strong","",names[1]),el("p","helper",editable(target)?T("Koparırsan ikinci görev bu teslimi beklemeden ilerleyebilir.","After disconnecting, the receiving task can proceed without this delivery."):T("Alıcı görev başladı. Bu bağlantıyı değiştirmek için sürecin kopyasını düzenle.","The receiving task has started. Edit a copy to change this connection."))],actions);
  }
  function pickSource(target){
    const select=el("select");
    const disallowed=new Set([target,...inputsOf(f.stages[target],target)]);
    f.stages.forEach((step,i)=>{if(!disallowed.has(i)&&step.action!=="buffer")select.add(new Option(state.agents[step.agent].name+" · "+step.title,i))});
    modal(T("Girdi bağla","Connect input"),[field(T("Hangi görevin çıktısını beklesin?","Which task should it wait for?"),select)],[button(t("cancel"),close),...(select.length?[button(T("Bağla","Connect"),()=>changeEdge(Number(select.value),target,true),"primary")]:[])]);
  }
  let dragged=null;
  f.stages.forEach((s,i)=>{
    const d=depth(i);
    if(!columns[d])columns[d]=el("div","mapColumn");
    const n=el("div","mapNode"+(finished(i)?" finished":ready(i)?" available":"")),owner=state.agents[s.agent];
    const b=button("",()=>details(i),"nodeButton");
    const who=el("span","who");who.append(sprite(owner),document.createTextNode(owner.name));
    b.append(who,el("strong","",s.title),el("small","",status(i)));n.append(b);
    if(s.action!=="buffer"){
      const port=el("span","port","●");port.draggable=true;port.title=T("Çıktıyı başka bir karta sürükle","Drag this output onto another card");
      port.ondragstart=e=>{dragged=i;e.dataTransfer.setData("text/plain",String(i));e.dataTransfer.effectAllowed="link"};
      port.ondragend=()=>{dragged=null};
      n.ondragover=e=>{if(dragged!==null&&dragged!==i)e.preventDefault()};
      n.ondrop=async e=>{e.preventDefault();const source=dragged;dragged=null;if(source===null||i===source)return;
        try{await changeEdge(source,i,true)}catch(err){report(err)}
      };n.append(port);
    }
    nodes[i]=n;columns[d].append(n);
  });
  const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");svg.setAttribute("aria-hidden","true");
  map.append(svg,...columns);scroll.append(map);
  const moves=el("div","mapMoves"),back=button("←",()=>scroll.scrollBy({left:-400,behavior:state.reduce?"auto":"smooth"})),forward=button("→",()=>scroll.scrollBy({left:400,behavior:state.reduce?"auto":"smooth"}));
  back.setAttribute("aria-label",T("Önceki sütunlar","Earlier columns"));forward.setAttribute("aria-label",T("Sonraki sütunlar","Later columns"));
  moves.append(el("span","helper",T("Süreç haritası","Workflow map")),back,forward);card.append(moves,scroll);
  card.append(el("p","helper",T("Koparmak için çizgiye dokun veya kartı açıp Kopar’ı seç. Yeni bağlantı için alıcı kartta Girdi bağla’yı seç.","Tap a line or open a card and choose Disconnect. To add a link, open the receiving card and choose Connect input.")));
  if(f.chief){
    const report=el("div","chiefNote"),done=f.stages.filter((_,i)=>finished(i)).length,available=f.stages.filter((_,i)=>!steps[i]&&!f.deliveries?.[i]&&ready(i));
    const current=steps.filter(x=>x&&!completeStage(x));
    report.append(el("strong","",state.agents[f.chief].name+" · "+T("Ekip raporu","Team report")),el("p","",done+" / "+f.stages.length+" "+T("adım tamamlandı.","steps complete.")+
      (available.length?"\n"+T("Başlatılabilir","Ready to start")+" · "+available.map(x=>state.agents[x.agent].name).join(", "):"")+
      (current.length?"\n"+current.map(x=>state.agents[x.agent].name+" · "+t(x.status)).join(", "):"")));
    card.append(report);
  }
  area.append(card);
  function lines(){
    const origin=map.getBoundingClientRect();svg.replaceChildren();
    f.stages.forEach((s,i)=>inputsOf(s,i).forEach(j=>{
      const a=nodes[j].getBoundingClientRect(),b=nodes[i].getBoundingClientRect(),x=a.right-origin.left,y=a.top+a.height/2-origin.top,X=b.left-origin.left,Y=b.top+b.height/2-origin.top;
      const p=document.createElementNS(ns,"path"),bend=Math.min(45,(X-x)/2);
      p.setAttribute("d","M"+x+" "+y+" C"+(x+bend)+" "+y+" "+(X-bend)+" "+Y+" "+X+" "+Y);const hit=p.cloneNode();hit.setAttribute("class","edgeHit");hit.addEventListener("click",()=>edgeDialog(j,i));svg.append(p,hit);
    }));
  }
  requestAnimationFrame(lines);
  if(window.ResizeObserver){const observer=new ResizeObserver(()=>{if(!map.isConnected)observer.disconnect();else lines()});observer.observe(map)}
}
async function bufferForm(f,index){
  const linked=await api("bufferChannels");
  if(linked.length)return composeBuffer(f,index,linked);
  if(onPhone)throw {code:"connectBufferDesktop"};
  const token=el("input");token.type="password";token.autocomplete="off";
  modal(T("Buffer kanalını bağla","Connect your Buffer channel"),[el("p","helper",T("Buffer ayarlarından kişisel API anahtarını alıp buraya yapıştır. Anahtar bu oturumda tutulur. Önce yayın kanalını ve içeriği seçeceksin.","Paste a personal API key from Buffer settings. It stays in this session. Next, choose the channel and review the content.")),field(T("Buffer API anahtarı","Buffer API key"),token)],[button(t("cancel"),close),button(T("Kanallarımı getir","Load my channels"),async()=>{
    const channels=await api("bufferConnect",{token:token.value});token.value="";await composeBuffer(f,index,channels);
  },"primary")]);
}
async function composeBuffer(f,index,channels){
    const channel=el("select"),body=el("textarea"),media=el("input"),kind=el("select"),delivery=el("select"),date=el("input");
    channels.forEach(c=>channel.add(new Option(c.organization+" · "+c.displayName+" ("+c.service+")",c.id)));
    body.value=await api("publicationText",{flow:f.id,index});
    [[T("Yalnızca metin","Text only"),"text"],[T("Video / Reels","Video / Reel"),"video"],[T("Görsel","Image"),"image"]].forEach(([l,v])=>kind.add(new Option(l,v)));
    [[T("Otomatik yayın","Automatic publishing"),"automatic"],[T("Telefona yayın hatırlatması","Mobile reminder"),"notification"]].forEach(([l,v])=>delivery.add(new Option(l,v)));
    date.type="datetime-local";media.placeholder="https://…";const link=field(T("Herkese açık medya bağlantısı","Public media URL"),media);
    kind.onchange=()=>link.hidden=kind.value==="text";kind.onchange();
    const edit=()=>modal(T("Gönderiyi hazırla","Prepare your post"),[field(T("Kanal","Channel"),channel),field(T("Yayınlanacak metin","Text to publish"),body),field(T("İçerik biçimi","Format"),kind),link,field(T("Yayın yöntemi","Publishing method"),delivery),field(T("Tarih ve saat","Date and time")+" · "+Intl.DateTimeFormat().resolvedOptions().timeZone,date)],[button(t("cancel"),close),button(T("Onay ekranına geç","Review submission"),async()=>{
      if(!date.value)throw {code:"futureDate"};
      const r=await api("bufferReview",{flow:f.id,index,channel:channel.value,text:body.value,due:new Date(date.value).toISOString(),media:media.value,kind:kind.value,delivery:delivery.value});
      modal(T("Bu gönderi zamanlansın mı?","Schedule this post?"),[el("strong","",r.channel.displayName+" · "+r.channel.service),el("p","",new Date(r.payload.dueAt).toLocaleString()+" · "+delivery.selectedOptions[0].text),el("pre","approvalCopy",r.payload.text),...(r.payload.assets?[el("p","jobLink",media.value)]:[])],[button(T("Geri dön","Back"),edit),button(T("Onayla ve Buffer’da zamanla","Approve and schedule in Buffer"),async()=>{await api("bufferSend",{ticket:r.ticket});close();await sync(true);notice(T("Buffer zamanlamayı doğruladı.","Buffer confirmed the schedule."))},"primary")]);
    },"primary")]);edit();
}
