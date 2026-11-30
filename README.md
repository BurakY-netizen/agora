# Agora

Yapay zekâ ajanlarından oluşan bir ekibi Mac'inden yönetmek için masaüstü uygulaması. Ajanlara görev verirsin, işi Codex ya da Claude Code yapar, sonucu görür ve onaylarsın.

![Pano](docs/0.9-pano.jpg)

## Ne yapar
* **Bugün:** yöneticine ne istediğini düz yazıyla anlatırsın, o ekipten uygun kişileri seçip bir süreç önerir. Tek tıkla kurulur ve başlar. Altında sadece senin kararını bekleyen işler durur: onay, izin, kontrolden geçmeyen teslim, ajanın sorusu
* **Süreçler:** işler aşamalar halinde görünür, çizgi yok. Aynı aşamadaki işler aynı anda çalışır. "Otomatik yürüt" açıksa hazır olan adım kendiliğinden başlar, onay adımında durur
* **Süreç kurmak:** her adım için kim, ne yapacak, ne zaman (öncekinden sonra, öncekiyle aynı anda, seçtiklerimden sonra). Kontrol adımı, senin onayın ve Buffer'a taslak tek tuşla eklenir
* **Bağımsız kontrol:** kontrolcü ajan "KALDI" derse sonraki adım başlamaz. "Düzeltmeye gönder" notları üreten ajanlara iletir, düzeltme bitince kontrol yeniden yapılır
* **Ekip:** birimlere ayrılmış ekip, her ajan için Claude ya da Codex ve **model seçimi** (Opus, Sonnet, Haiku ya da Codex model adı), ajanın kendi notları (hafıza). Projendeki `agents/*.md` rol dosyalarını içe aktarabilirsin
* **Ajan kütüphanesi:** tek tıkla eklenen 10 hazır uzman: Ofis Saati, Plan İnceleyici, Geliştirici, Kod İnceleyici, Güvenlik Denetçisi, Testçi, Tasarım İnceleyici, Dil Editörü, Yayın Sorumlusu, Haftalık Retro. Çoğu [garrytan/gstack](https://github.com/garrytan/gstack) (MIT) rollerinden uyarlandı
* **Dürüst durum:** ajan işini "kısmen" bitirdiğini söylerse adım yeşil görünmez, ona bağlı adımlar başlamaz. Sen "Tamamlamasını iste" ya da "Eksikle devam et" dersin
* **Ayarlar:** aynı anda kaç iş çalışacağı (fazlası sıraya girer), günlük sınır, kullanım tablosu, zamanlanmış işler, ofis kuralları, Buffer sadece taslak modu
* Her ajan işini aynı formatla teslim eder: Durum, Dosyalar, Nasıl kontrol ettim, Açık sorular, Öğrendiklerim
* **Hazır şablon:** 18 kişilik pazarlama ekibi ve üç süreç (Kampanya hattı, Reels hattı, Rehber hattı)

![Süreç](docs/0.9-surec.jpg)

![Çıktılar](docs/0.9-ciktilar.jpg)

![Ekip](docs/ekip.png)

## Kurulum (Mac, Apple silikon veya Intel)
1. [Agora-0.6-mac.zip](https://github.com/BurakY-netizen/agora/raw/main/indir/Agora-0.6-mac.zip) dosyasını indir, çift tıklayıp aç. Not: bu paket eski (0.6). Kaynak kod 0.9. 0.9 paketi `paketle.sh` ile Mac'te imzalanıp buraya eklenecek. O zamana kadar en güncel hal için kaynak kodu kullan
2. `Agora.app`'i Uygulamalar klasörüne sürükle
3. İlk açılışta macOS "geliştiricisi doğrulanamadı" der: uygulamaya sağ tıkla, **Aç**'ı seç. Uygulama Apple tarafından imzalanmadı
4. Gerekenler: Python 3 (macOS ile gelir), Git ve en az bir ajan motoru:
   * **Codex:** `npm i -g @openai/codex` sonra `codex login` (ChatGPT hesabınla)
   * **Claude Code:** `curl -fsSL https://claude.ai/install.sh | bash` sonra `claude` (Claude hesabınla giriş)

## Güvenlik
* Sadece kendi bilgisayarında çalışır (127.0.0.1), açılışta rastgele bir anahtar üretir
* Ajanlar izin isteyince soru sana gelir. Commit ve push yapmaz
* Buffer anahtarı sadece oturumda tutulur, varsayılan olarak sadece taslak ekler
* Telefondan erişim isteğe bağlıdır ve sadece aynı ağda ya da Tailscale ile çalışır
* Claude Code'u kendi Claude hesabınla, değiştirilmemiş haliyle kullanır. Agora senin adına Claude kullanımı satmaz ya da aracılık etmez

## Durum
Erken sürüm (kaynak 0.9.0, `studio/version.py`). Codex ve Claude Code ile gerçek görevler denendi. Testler (26): `python3 -m unittest discover -s tests`

* Kıyas ve analiz: [docs/kiyas-2026-11.md](docs/kiyas-2026-11.md)
* Yol haritası: [docs/yol-haritasi.md](docs/yol-haritasi.md)
* Tasarım turu, renk paleti ve animasyon kuralları: [docs/tasarim-0.9.md](docs/tasarim-0.9.md)
* Ürün ve rakip araştırması: [docs/arastirma](docs/arastirma/Agora-Urun-ve-Rakip-Arastirmasi.html)

---

**English:** Agora is a local Mac app to run a team of AI agents (Codex or Claude Code) with workflows, independent review gates, a parallel task limit, usage tracking, schedules and per agent memory, a per agent model choice, a library of 10 ready specialists (adapted from garrytan/gstack) and honest partial states. Source is 0.9.0 (dark theme, delivery covers, expected files), the download in indir/ is still 0.6 until the 0.9 package is signed on a Mac. Benchmark: docs/kiyas-2026-11.md, roadmap: docs/yol-haritasi.md.
