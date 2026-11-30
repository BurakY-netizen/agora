# Agora yol haritası · 30 Kasım 2026

Kaynak: [kiyas-2026-11.md](kiyas-2026-11.md). Sıra şu fikre göre belirlendi: önce indirilen ürüne güven, sonra teslimin kendisi, sonra ekibin kalitesi, en son başkalarına açılmak.

## 0. Bitti (0.8.0, 30 Kasım 2026)

* Ajan başına model seçimi: Claude için Varsayılan, Opus, Sonnet, Haiku. Codex için hesabın sunduğu model adı. Klasörden aktarılan ajanlar dosyadaki modeli alıyor
* Ajan kütüphanesi: gstack'ten uyarlanmış 10 hazır uzman, tek tıkla ekibe ekleniyor. Ofis Saati, Plan İnceleyici, Geliştirici, Kod İnceleyici, Güvenlik Denetçisi, Testçi, Tasarım İnceleyici, Dil Editörü, Yayın Sorumlusu, Haftalık Retro
* Kısmi teslimin dürüst gösterimi ve "Tamamlamasını iste / Eksikle devam et" kararı
* Otomatik süreçler başka projeye geçince de ilerliyor
* Tek sürüm kaynağı, uygulamada görünen sürüm, paketi kaynaktan üreten `paketle.sh`
* 25 test geçiyor (2 yeni test: kısmi teslim, model ve kütüphane)

## 1. Güven (yaklaşık 1 hafta)

* 0.8 paketini `paketle.sh` ile üret, README, indirme ve uygulama aynı sürümü göstersin. Sürüm çıkarma koşulu: örnek süreç indirilen paketle baştan sona çalışsın
* Buffer adımı: "Onay iste", "Teslim et", hedef "Buffer" ayrı seçilsin. Kart "Taslak kaydedildi" ile "2 Aralık 14.00 için zamanlandı" farkını göstersin (Blotato, n8n dersi)
* Pano iki bölüm: "Senden bekleyenler" sadece sen karar vermeden ilerlemeyen işler. "Başlatabileceklerin" ayrı. İzin kartında önce tek cümlelik etki, komut ayrıntıda
* Bağımlılıklar adlandırılmış etiket ("Araştırma ×"), kaldırınca sonucu söyle ve geri alma sun (Relevance AI dersi)
* Tekrar dene düğmesi ne yapacağını söylesin: "Onaylı rehber aynı kalır, yayın ikinci kez gönderilmez" (n8n dersi)

## 2. Teslim önde (yaklaşık 2 hafta)

* Süreç teslim tanımı: her süreç sonunda beklenen dosyaları yazar (örnek: `reels-1.mp4`, `reels-2.mp4`, `metin.md`). Dosya yoksa adım "kısmi" olur
* Video ve görsel adımı: kodla animasyon (HyperFrames, cinecode) Mac'te MP4'e dönüşür
* Çıktılar ekranında teslim türüne göre kapak: rehberde başlık ve giriş, videoda oynatıcı, web değişikliğinde önce ve sonra
* Onay penceresinde kontrolcünün bulgusu, kaynağı ve düzeltmenin yeri yan yana (Jasper dersi)
* Belirli bir yere yorum: rehberin 3. paragrafı, videonun 8. saniyesi. Yorum sorumlu ajana gider (Conductor dersi)
* Sonra aynı Reels testini yeniden çalıştır ve Chief of Staff'ın elle yaptığı sonuçla yan yana koy

## 3. Ekip kalitesi (sürekli)

* Ajan karnesi: ajan başına ilk turda kontrolden geçme oranı, ortalama düzeltme turu, süre, kullanım. Veri Agora'da zaten var
* Model denemesi: aynı görevi iki modelle çalıştır, kontrolcü kararı ve süreyle kıyasla, kazananı ajanın modeli yap
* Ortak ekip kuralları: dil rehberi, marka ve Hook Lab gibi kurallar her ajana eklenen proje kuralı olarak (agentteam'deki rehberleri tek tıkla bağla)
* agentteam'in 12 ajanını içe aktarınca rol talimatları, hafıza ve model birlikte gelsin (bugün geliyor), Testçi dahil
* Yeni ajan sadece ölçülebilir bir kapısı varsa eklenir (gstack ölçümü: beceri paketi tek başına sonucu iyileştirmiyor)
* Haftalık Retro ajanı her pazartesi kendiliğinden çalışsın, hafıza budama önerilerini karar olarak getirsin

## 4. İlk 5 dakika (yaklaşık 1 hafta)

* Motor bağlamadan gezilen, bitmiş bir örnek kampanya: rehber, Reels, 3 gönderi, bulunmuş bir hata ve düzeltmesi
* "Kendi ürünümle dene": gerekli bağlantıyı kontrol et, tek bir sonraki adımı söyle, aynı kampanyaya geri dön (Sintra dersi)
* 5 kurucuyla 3 iddia testi (eşikler kıyas belgesinde)

## 5. Telefon ve bulut (karar gerektirir)

* Önce karar: bir akşam Paperclip'i ekibimizle dene. Yüzde 80'ini karşılıyorsa Agora'yı Paperclip üstünde Türkçe ve teslim odaklı yüz olarak düşün
* Telefonda önce tek iş: bir kampanyanın süreli önizlemesi ve sahibine özel onay sayfası (Lindy dersi). Tüm masaüstünü küçültmek değil
* Bulut aşama 1 (aylık 250 ile 400 TL sunucu) ancak 4. aşamadaki test olumluysa. Hesaplar kişiye ait: herkes kendi Claude ya da Codex girişini kullanır, ürün adında "Claude Code" geçmez

## Bekleyen kararlar (Burak)

1. 0.8 paketini Mac'te bir komutla üretmek (imza Mac'te yapılmalı)
2. Paperclip denemesine bir akşam ayırmak
3. 2. aşamaya (video adımı) başlamak
