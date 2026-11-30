# Agora yol haritası · 30 Kasım 2026

Kaynak: [kiyas-2026-11.md](kiyas-2026-11.md). Sıra şu fikre göre belirlendi: önce indirilen ürüne güven, sonra teslimin kendisi, sonra ekibin kalitesi, en son başkalarına açılmak.

## 0. Bitti (0.8.0 ve 0.9.0, 30 Kasım 2026)

* Ajan başına model seçimi: Claude için Varsayılan, Opus, Sonnet, Haiku. Codex için hesabın sunduğu model adı. Klasörden aktarılan ajanlar dosyadaki modeli alıyor
* Ajan kütüphanesi: gstack'ten uyarlanmış 10 hazır uzman, tek tıkla ekibe ekleniyor. Ofis Saati, Plan İnceleyici, Geliştirici, Kod İnceleyici, Güvenlik Denetçisi, Testçi, Tasarım İnceleyici, Dil Editörü, Yayın Sorumlusu, Haftalık Retro
* Kısmi teslimin dürüst gösterimi ve "Tamamlamasını iste / Eksikle devam et" kararı
* Otomatik süreçler başka projeye geçince de ilerliyor
* Tek sürüm kaynağı, uygulamada görünen sürüm, paketi kaynaktan üreten `paketle.sh`
* 25 test geçiyor (2 yeni test: kısmi teslim, model ve kütüphane)

## 1. Güven · bitti (0.9.0, 30 Kasım 2026)

* Buffer: taslak ile zamanlanmış gönderi ayrı cümlelerle, zamanlanmışta tarih ve saat
* Pano iki bölüm: "Senden bekleyenler" ve "Başlatabileceklerin"
* Bağımlılıklar adlandırılmış etiket ("Bekler: 1. İpek ×"), kaldırınca sonucu söylüyor ve "Geri al" sunuyor. Adım silme de geri alınabiliyor
* Yeniden başlat ne yapacağını söylüyor
* Koyu tema, renk paleti, küçük animasyonlar ve ekran düzeltmeleri: [tasarim-0.9.md](tasarim-0.9.md)
* Hâlâ açık: 0.9 paketini `paketle.sh` ile Mac'te üretmek (Burak)

## 2. Teslim önde

Bitti (0.9.0):
* Süreç adımında "Beklenen dosya" (örn. `*.mp4`). Çıkmazsa "Eksik teslim"
* Çıktılar ekranında kapaklar: video oynatıcı, görsel, metnin başlığı ve ilk cümleleri
* 26 test geçiyor

Sırada:
* Video adımı: kodla animasyon (HyperFrames, cinecode) Mac'te MP4'e dönüşür. Mac'te ffmpeg ve bir tarayıcı motoru gerekiyor
* Onay penceresinde kontrolcünün bulgusu, kaynağı ve düzeltmenin yeri yan yana (Jasper dersi)
* Belirli bir yere yorum: rehberin 3. paragrafı, videonun 8. saniyesi (Conductor dersi)
* Aynı Reels testini yeniden çalıştırıp elle yapılan sonuçla yan yana koymak

## 2b. Ajan geliştirme ve katalog (sıradaki büyük iş)

Hedef: Agora'da bizim yazdığımız ajanlar bir katalogda durur. Müşteri ajanı seçer, hangi motorla çalışacağını seçer (Claude, Codex yani ChatGPT, Gemini), ajan müşterinin kendi aboneliğiyle çalışır.

* Her ajan için değerlendirme: amaç, girdi, çıktı, kontrol kapısı, bilinen hatalar, örnek iyi ve kötü çıktı
* Talimatları güçlendirme: adım adım yöntem, öz kontrol listesi, teslim biçimi, sınırlar
* Ajan dosya biçimi tek ve motordan bağımsız: aynı talimat Claude Code, Codex ve Gemini CLI tarafından okunur
* Gemini motoru: Gemini CLI kullanıcının Google hesabıyla. Agora'ya üçüncü bir sağlayıcı olarak eklenir
* Her ajanın küçük bir deneme seti olur (3 ile 5 görev). Model ya da talimat değişince aynı set yeniden çalışır, karne güncellenir
* Lisans ve şartlar: müşteri kendi hesabını kullanır, Agora kullanım satmaz, ürün adında "Claude Code" geçmez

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

1. 0.9 paketini Mac'te bir komutla üretmek (imza Mac'te yapılmalı)
2. Paperclip denemesine bir akşam ayırmak
3. Ajan geliştirme ve katalog çalışmasının sırası (2b)
