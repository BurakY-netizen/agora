# Agora

Yapay zekâ ajanlarından oluşan bir ekibi Mac'inden yönetmek için masaüstü uygulaması. Ajanlara görev verirsin, işi Codex ya da Claude Code yapar, sonucu görür ve onaylarsın.

![Bugün](docs/bugun.png)

## Ne yapar
* **Bugün:** yöneticine ne istediğini düz yazıyla anlatırsın, o ekipten uygun kişileri seçip bir süreç önerir. Tek tıkla kurulur ve başlar. Altında sadece senin kararını bekleyen işler durur: onay, izin, kontrolden geçmeyen teslim, ajanın sorusu
* **Süreçler:** işler aşamalar halinde görünür, çizgi yok. Aynı aşamadaki işler aynı anda çalışır. "Otomatik yürüt" açıksa hazır olan adım kendiliğinden başlar, onay adımında durur
* **Süreç kurmak:** her adım için kim, ne yapacak, ne zaman (öncekinden sonra, öncekiyle aynı anda, seçtiklerimden sonra). Kontrol adımı, senin onayın ve Buffer'a taslak tek tuşla eklenir
* **Bağımsız kontrol:** kontrolcü ajan "KALDI" derse sonraki adım başlamaz. "Düzeltmeye gönder" notları üreten ajanlara iletir, düzeltme bitince kontrol yeniden yapılır
* **Ekip:** birimlere ayrılmış ekip, hazır rollerden tek tıkla ajan ekleme, her ajan için Claude ya da Codex, ajanın kendi notları (hafıza). Projendeki `agents/*.md` rol dosyalarını içe aktarabilirsin
* **Ayarlar:** aynı anda kaç iş çalışacağı (fazlası sıraya girer), günlük sınır, kullanım tablosu, zamanlanmış işler, ofis kuralları, Buffer sadece taslak modu
* Her ajan işini aynı formatla teslim eder: Durum, Dosyalar, Nasıl kontrol ettim, Açık sorular, Öğrendiklerim
* **Hazır şablon:** 18 kişilik pazarlama ekibi ve üç süreç (Kampanya hattı, Reels hattı, Rehber hattı)

![Süreçler](docs/surecler.png)

![Ekip](docs/ekip.png)

## Kurulum (Mac, Apple silikon veya Intel)
1. [Agora-0.6-mac.zip](https://github.com/BurakY-netizen/agora/raw/main/indir/Agora-0.6-mac.zip) dosyasını indir, çift tıklayıp aç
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
Erken sürüm (0.7). Codex ile gerçek görevler denendi. Claude Code yolu test araçlarıyla denendi. Testler: `python3 -m unittest discover -s tests`

---

**English:** Agora is a local Mac app to run a team of AI agents (Codex or Claude Code) with workflows, independent review gates, a parallel task limit, usage tracking, schedules and per agent memory. Download indir/Agora-0.6-mac.zip, right click and Open on first launch.
