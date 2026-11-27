# Agora

Yapay zekâ ajanlarından oluşan bir ekibi Mac'inden yönetmek için masaüstü uygulaması. Ajanlara görev verirsin, işi Codex ya da Claude Code yapar, sonucu görür ve onaylarsın.

![Çalışma ortamı](docs/calisma-ortami.png)

## Ne yapar
* **Ofis:** ekibin masaları. Bir ajana tıkla, görev ver. Her görev projenin ayrı bir kopyasında çalışır, sen onaylamadan projene hiçbir şey dokunmaz
* **Süreçler:** adımları ve kimin çıktısının kime gideceğini bir harita olarak kur. Araya onay adımı ya da bağımsız kontrolcü koy: kontrolcü "KALDI" derse sonraki adım başlamaz
* **Çalışma ortamı:** ekip şeması ve yönetim
  * Aynı anda kaç görev çalışacağı (fazlası sıraya girer)
  * Kullanım tablosu (görev, dakika, token) ve günlük sınır
  * Zamanlanmış görevler (Agora açıkken)
  * Ofis kuralları: her görevin başına eklenir (para harcama, yayınlama yok ...)
  * Ekibini içe aktar: projendeki `agents/*.md` rol dosyaları ajan olur, her ajan kendi hafızasını tutar
* Her ajan işini aynı formatla teslim eder: Durum, Dosyalar, Nasıl kontrol ettim, Açık sorular, Öğrendiklerim
* **Pazarlama şirketi (hazır kurulum):** Süreçler sayfasındaki "Pazarlama şirketini kur" düğmesi 18 kişilik bir ekip ve üç süreç kurar
  * Ekip: araştırmacı, performans stratejisti, reklam uygulayıcısı (harcama yapmaz), SEO uzmanı, rehber yazarı, post, Reels ve X/Reddit üreticileri, senarist, animasyon geliştiricisi, tasarım denetçisi, dil editörü, kalite kontrol, yayın editörü, web ve mobil geliştirici, ekip sorumlusu, yayın koordinatörü
  * Süreçler: Kampanya hattı (tam, 18 adım), Reels hattı, Rehber hattı. Tasarım, dil ve kalite kontrolü onay kapısıdır. Son adım senin onayınla Buffer'a taslak ekler
  * Yazı, strateji ve kontrol işleri Claude Code'a, araştırma, SEO ve kod işleri Codex'e verilir. Her bağlantıyı süreç düzenleyicisinden değiştirebilirsin

![Süreçler](docs/surecler.png)

## Kurulum (Mac, Apple silikon veya Intel)
1. [Agora-0.5-mac.zip](https://github.com/BurakY-netizen/agora/raw/main/indir/Agora-0.5-mac.zip) dosyasını indir, çift tıklayıp aç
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

## Durum
Erken sürüm (0.5). Codex ile gerçek görevler denendi. Claude Code yolu test araçlarıyla denendi. Testler: `python3 -m unittest discover -s tests`

---

**English:** Agora is a local Mac app to run a team of AI agents (Codex or Claude Code) with workflows, independent review gates, a parallel task limit, usage tracking, schedules and per agent memory. Download indir/Agora-0.5-mac.zip, right click and Open on first launch.
