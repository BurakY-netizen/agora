"""The editable marketing studio and its delivery graph."""
PEOPLE = [
    ("Ada","Araştırmacı","Researcher","Hedef kitleyi, rakipleri ve kaynakları araştırır.","Researches the audience, competitors and sources."),
    ("Emir","Performans stratejisti","Performance strategist","Bütçeyi, kanal seçimini ve başarı ölçülerini planlar.","Plans budget, channels and measures of success."),
    ("Maya","Reklam uygulayıcısı","Paid media operator","Kampanya kurulum taslağını ve ölçüm tablosunu hazırlar. Reklam açmaz, bütçe harcamaz.","Drafts the campaign setup and tracking sheet. Never launches ads or spends budget."),
    ("Deniz","SEO uzmanı","SEO specialist","Arama niyetini ve rehberin yanıtlayacağı soruları belirler.","Finds search intent and the questions a guide should answer."),
    ("Ece","Rehber yazarı","Copywriter","İnsanların adım adım uygulayabileceği rehberler yazar.","Writes guides that people can follow step by step."),
    ("Leo","Post üreticisi","Social post creator","Görsel gönderinin metnini ve düzenini hazırlar.","Creates copy and layouts for social posts."),
    ("İpek","Reels üreticisi","Reels producer","Kısa videonun fikrini, açılışını ve anlatım biçimini geliştirir.","Develops the idea, opening and format for short videos."),
    ("Can","X ve Reddit yazarı","X and Reddit writer","Aynı fikri her topluluğun diline uyarlar.","Adapts each idea to the language of its community."),
    ("Sena","Senarist","Screenwriter","Reels fikrini sahnelere, zamanlamaya ve seslendirmeye böler.","Turns a Reels concept into scenes, timings and voiceover."),
    ("Kai","Animasyon geliştiricisi","Animation developer","Senaryoya göre yerel, oynatılabilir bir animasyon hazırlar.","Builds a playable local animation from the script."),
    ("Lara","Tasarım denetçisi","Design reviewer","Kadrajı, okunabilirliği ve görsel tutarlılığı kontrol eder.","Reviews framing, legibility and visual consistency."),
    ("Arda","Dil editörü","Language reviewer","Metinleri açıklık, dil ve marka sesi açısından inceler.","Reviews clarity, grammar and brand voice."),
    ("Nora","Kalite kontrol sorumlusu","Quality reviewer","Teslimleri brief ile karşılaştırır ve açık sorunları bildirir.","Checks deliverables against the brief and flags outstanding issues."),
    ("Eren","Yayın editörü","Publishing editor","Son metni ve medya dosyasını seçip onayına sunar.","Selects final copy and media and presents them for approval."),
    ("Aslı","Web geliştiricisi","Web developer","Rehberi web uygulamasına ekler.","Integrates the guide into the web app."),
    ("Alex","Mobil uygulama sorumlusu","Mobile developer","Rehberi mobil ekrana ve gezinmeye uyarlar.","Adapts the guide to the mobile layout and navigation."),
    ("Cem","Ekip sorumlusu","Chief","Başlatılabilir işleri, bekleyen teslimleri ve kararları raporlar.","Reports ready work, pending deliveries and decisions."),
    ("Ela","Yayın koordinatörü","Publishing coordinator","Onayladığın içeriğin Buffer zamanlamasını takip eder.","Tracks the Buffer schedule for the content you approve.")
]
STAGES = [
    (0,[],"Hedef kitleyi ve rakipleri araştır","Research the audience and competitors"),
    (1,[0],"Kanal ve bütçe planını hazırla","Plan channels and budget"),
    (3,[0],"Arama niyetlerini çıkar","Identify search intent"),
    (2,[1],"Reklam kurulum taslağını hazırla (harcama yok)","Draft the ad setup (no spending)"),
    (4,[2],"Adım adım rehberi yaz","Write the how-to guide"),
    (5,[1],"Görsel postu hazırla","Create the social post"),
    (6,[1],"Reels fikrini geliştir","Develop the Reels concept"),
    (7,[1],"X ve Reddit metinlerini yaz","Write X and Reddit copy"),
    (8,[6],"Sahneleri ve seslendirmeyi yaz","Script the scenes and voiceover"),
    (9,[8],"Senaryoyu canlandır","Animate the script"),
    (10,[5,9],"Postu ve animasyonu incele","Review the post and animation"),
    (11,[4,7,8],"Rehber ve sosyal metinleri kontrol et","Review the guide and social copy"),
    (14,[11],"Rehberi web uygulamasına ekle","Integrate the guide into the website"),
    (15,[11],"Mobil rehber ekranını hazırla","Build the mobile guide screen"),
    (12,[3,10,11],"Kampanya teslimlerini kontrol et","Check campaign deliverables"),
    (13,[14],"Yayın metnini ve medyayı onaya sun","Present final copy and media"),
    (17,[15],"Onayla ve Buffer’da zamanla","Approve and schedule in Buffer")
]

ABOUT=[
    ("Ekibin ilk durağı. Bulgularını SEO ve strateji ekipleriyle paylaşır.","The first stop for the team. Shares findings with SEO and strategy."),
    ("Araştırmayı reklam ve sosyal içerik ekiplerinin kullanacağı plana çevirir.","Turns research into a plan for paid media and social creators."),
    ("Stratejiyi reklam kurulumu için uygulanabilir bir taslağa dönüştürür.","Translates strategy into a practical campaign setup."),
    ("İnsanların aradığı soruları rehber yazarına iletir.","Gives the copywriter a set of questions people actually search for."),
    ("Rehber metnini web ve mobil ekiplere teslim eder.","Delivers guide copy for the web and mobile teams."),
    ("Kampanyanın tek kare ve çok görselli gönderileriyle ilgilenir.","Owns single-image and carousel content."),
    ("Senariste kısa videonun amacını ve ana fikrini verir.","Gives the screenwriter the purpose and hook of a short video."),
    ("X için kısa, Reddit için tartışmaya uygun taslaklar üretir.","Creates short X posts and discussion-oriented Reddit drafts."),
    ("Animasyon ekibine sahne sahne bir çekim planı teslim eder.","Gives the animation team a scene-by-scene production plan."),
    ("Claude Code ile çalışır. Animasyonu reels/index.html içinde oynatılabilir teslim eder; uygun araç varsa bir MP4 de çıkarır.","Works in Claude Code. Delivers a playable animation at reels/index.html and exports an MP4 when suitable tools are available."),
    ("Görsel üretimden sonra veya yayından hemen önce sürece eklenebilir.","Can join after visual production or just before publication."),
    ("Aynı dil editörünü birden fazla metin adımına bağlayabilirsin.","You can assign the same language reviewer at several writing stages."),
    ("Birden fazla ekibin teslimini tek incelemede toplar.","Brings deliverables from multiple teams into a single review."),
    ("Yayınlanacak metni publication/caption.txt dosyasına yazar ve seçtiği medyayı sana gösterir.","Writes the exact publishable copy to publication/caption.txt and identifies the selected media for you."),
    ("Dil kontrolünden geçen rehberi sitenin sayfa düzenine uyarlar.","Adapts the reviewed guide to the website layout."),
    ("Mobil ürünün varsa rehbere ayrı bir mobil teslim ekler.","Provides a separate deliverable for the mobile app when needed."),
    ("Raporu Süreçler ekranında görünür. Süreç düzenleyicisinden bu rolü değiştirebilirsin.","The report appears in Workflows. Change the supervisor in the workflow editor."),
    ("Kanalı, saati ve metni onay ekranında bir araya getirir.","Brings the channel, time and copy together for your approval.")
]

def install(studio):
    en = studio.data["lang"] == "en"
    for i,(name,role,eng,duty,eng_duty) in enumerate(PEOPLE):
        key = "marketing-" + str(i)
        studio.data["agents"].setdefault(key,dict(id=key,name=name,avatar=i,role=role,role_en=eng,duty=duty,duty_en=eng_duty,description=ABOUT[i][0],description_en=ABOUT[i][1],engine="claude" if i==9 else "codex",reviewer=i==12))
    stages = [dict(title=english if en else turkish,agent="marketing-"+str(owner),deps=deps,kind="approval" if owner==17 else "agent",action="buffer" if owner==17 else "") for owner,deps,turkish,english in STAGES]
    return studio.plan("Campaign studio" if en else "Kampanya stüdyosu", stages, "marketing-16",
                       brief=("For Kıyı, a fictional weekend walking-guide app, introduce first-time walkers to a free coastal route. Prepare a one-week Turkish launch campaign, a beginner guide, and a short vertical video. Mark any assumptions. Prepare local drafts for review. Never launch paid ads, spend budget or publish anything."
                              if en else "Kıyı adlı örnek yürüyüş uygulaması için ilk kez yürüyüşe çıkacak kişilere ücretsiz bir sahil rotasını tanıt. Bir haftalık Türkçe kampanya, başlangıç rehberi ve kısa bir dikey video hazırla. Varsayımlarını belirt. Teslimleri incelenmek üzere yerel taslak olarak hazırla. Ücretli reklam açma, bütçe harcama, hiçbir şeyi yayınlama."))


# ---- Şirket kurulumu: aynı 18 kişilik ekip, Codex ve Claude'a bölünmüş, kontrol kapılarıyla üç süreç ----
# Claude: yazı, strateji, senaryo, animasyon (Claude Code) ve tüm kontrol rolleri. Codex: araştırma, SEO, kurulum tabloları, post düzeni, web ve mobil kod.
CLAUDE_ROLES = {1, 4, 6, 7, 8, 9, 10, 11, 12, 13, 16}
REVIEWERS = {10, 11, 12}  # Lara tasarım, Arda dil, Nora genel kontrol: KALDI derse sonraki adım başlamaz

FULL = [  # (sahip, bağımlılıklar, başlık)
    (0, [], "Hedef kitleyi, rakipleri ve kaynakları araştır"),
    (1, [0], "Kanal, bütçe önerisi ve başarı ölçülerini planla"),
    (3, [0], "Arama niyetlerini ve anahtar kelimeleri çıkar"),
    (4, [1, 2], "Adım adım rehberi yaz"),
    (11, [3], "Rehberin dilini kontrol et"),
    (14, [4], "Rehberi web uygulamasına ekle"),
    (15, [4], "Rehberi mobil uygulamaya uyarla"),
    (5, [1], "Görsel postu hazırla"),
    (6, [1], "Reels fikrini ve açılış cümlelerini geliştir"),
    (8, [8], "Sahneleri ve seslendirmeyi yaz"),
    (9, [9], "Senaryoyu Claude Code ile canlandır"),
    (10, [7, 10], "Postu ve animasyonu tasarım açısından incele"),
    (7, [1], "X ve Reddit metinlerini yaz"),
    (11, [7, 12, 9], "Sosyal metinlerin dilini kontrol et"),
    (2, [1, 11], "Reklam kurulum taslağını hazırla (harcama yok)"),
    (12, [5, 6, 11, 13, 14], "Tüm teslimleri brief ile karşılaştır"),
    (13, [15], "Yayın paketini hazırla ve onaya sun"),
    (17, [16], "Onayla ve Buffer'a taslak olarak ekle"),
]
REELS = [
    (6, [], "Reels fikrini ve açılış cümlelerini geliştir"),
    (8, [0], "Sahneleri ve seslendirmeyi yaz"),
    (11, [1], "Senaryonun dilini kontrol et"),
    (9, [2], "Senaryoyu Claude Code ile canlandır"),
    (10, [3], "Animasyonu tasarım açısından incele"),
    (13, [4], "Açıklama metnini ve videoyu onaya sun"),
    (17, [5], "Onayla ve Buffer'a taslak olarak ekle"),
]
GUIDE = [
    (0, [], "Konuyu ve rakip içerikleri araştır"),
    (3, [0], "Arama niyetlerini ve soruları çıkar"),
    (4, [1], "Adım adım rehberi yaz"),
    (11, [2], "Rehberin dilini kontrol et"),
    (14, [3], "Rehberi web uygulamasına ekle"),
    (15, [3], "Rehberi mobil uygulamaya uyarla"),
    (12, [4, 5], "Web ve mobil teslimi kontrol et"),
]
COMPANY_BRIEF = ("kampany.com.tr için çalışıyoruz: Türk bankalarının kredi kartı kampanyalarını arayan bir site. "
                 "Hedef: harcamadan önce hangi kartın en çok kazandırdığını 30 saniyede öğrenmek isteyen insanlar. "
                 "Kurallar: bankaların metnini kopyalama, sayfada olmayan rakam yazma, kampanyayı reklam gibi övme, "
                 "kişisel marka kullanma. Ücretli reklam açma, bütçe harcama, hiçbir şeyi yayınlama. "
                 "Her şeyi incelenmek üzere taslak olarak hazırla.")


def install_company(studio):
    """Ekibi kur veya güncelle, sonra üç süreci ekle. Süreçleri tekrar kurmaz."""
    with studio.lock:
        for i, (name, role, eng, duty, eng_duty) in enumerate(PEOPLE):
            key = "marketing-" + str(i)
            entry = studio.data["agents"].setdefault(key, dict(
                id=key, name=name, avatar=i, role=role, role_en=eng, duty=duty, duty_en=eng_duty,
                description=ABOUT[i][0], description_en=ABOUT[i][1]))
            entry["engine"] = "claude" if i in CLAUDE_ROLES else "codex"
            entry["reviewer"] = i in REVIEWERS
        project = studio.data["project"]
        made = studio.data.setdefault("companyFlows", {}).setdefault(project, {})
        out = {}
        for name, title, steps in (("full", "Kampanya hattı (tam)", FULL), ("reels", "Reels hattı", REELS),
                                   ("guide", "Rehber hattı", GUIDE)):
            if made.get(name) in studio.data["flows"]:
                out[name] = made[name]
                continue
            stages = [dict(title=t, agent="marketing-" + str(o), deps=d,
                           kind="approval" if o == 17 else "agent", action="buffer" if o == 17 else "")
                      for o, d, t in steps]
            made[name] = out[name] = studio.plan(title, stages, "marketing-16", brief=COMPANY_BRIEF)
        studio.data.setdefault("marketingTeams", {})[project] = out["full"]
        studio.save()
        return out
