"use strict";
function phonePair(){
  if($("dialog").open&&$("pairCode"))return;
  const code=el("input");code.id="pairCode";code.inputMode="numeric";code.maxLength=8;code.autocomplete="one-time-code";code.placeholder="00000000";
  modal(T("Agora’ya bağlan","Connect to Agora"),[el("p","helper",T("Bilgisayarındaki Agora’da Ayarlar → Telefondan erişim’i aç. Oradaki 8 rakamı gir.","On your computer, open Settings → Phone access in Agora. Enter the eight digits shown there.")),field(T("Eşleştirme kodu","Pairing code"),code)],[button(T("Bağlan","Connect"),async()=>{
    const token=await api("pair",{code:code.value.trim()});key=token;sessionStorage.setItem("agoraPhone",token);close();await sync(true);
  },"primary")]);
}
async function phoneAccess(info){
  info=info||await api("phoneStatus");
  if(!info.url){
    const interfaces=el("select");for(const ip of info.interfaces)interfaces.add(new Option(ip,ip));
    const items=[el("p","helper",T("Telefonunu aynı güvendiğin Wi-Fi ağına bağla. Bilgisayar ve Agora açıkken özel bağlantın çalışır. Yerel bağlantı HTTP kullanır. Her iki cihazda özel VPN varsa onun adresini seçebilirsin.","Connect your phone to the same trusted Wi-Fi. Keep this computer and Agora awake. The local link uses HTTP. If both devices use a private VPN, choose its address."))];
    if(interfaces.length>1)items.push(field(T("Bilgisayarın ağ adresi","Computer network address"),interfaces));
    if(!interfaces.length)items.push(el("p","inlineErr",t("noNetwork")));
    modal(T("Telefondan erişim","Phone access"),items,[button(t("close"),close),...(interfaces.length?[button(T("Bağlantı oluştur","Create link"),async()=>phoneAccess(await api("phoneStart",{address:interfaces.value})),"primary")]:[])]);return;
  }
  const url=el("input");url.readOnly=true;url.value=info.url;url.onclick=()=>url.select();
  const content=[field(T("Telefonun tarayıcısında aç","Open in your phone browser"),url)];
  if(info.code)content.push(el("small","",T("Tek kullanımlık kod · 10 dakika","One-time code · 10 minutes")),el("strong","pairDigits",info.code));
  else content.push(el("p","helper",T("Başka bir telefon eşleştirmek için yeni kod al.","Get a new code to pair another phone.")));
  content.push(el("p","helper",T("Eşleşen cihaz sayısı","Paired devices")+" · "+info.devices));
  modal(T("Telefondan erişim","Phone access"),content,[button(T("Erişimi kapat","Stop sharing"),async()=>{await api("phoneStop");close()}),button(T("Yeni kod","New code"),async()=>phoneAccess(await api("phoneCode"))),button(t("done"),close,"primary")]);
}
