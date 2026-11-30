# Agora 0.9 tasarım turu · 30 Kasım 2026

## Ekran denetimi: neler garipti, ne yaptık

| Ekran | Sorun | 0.9 |
| --- | --- | --- |
| Pano | Kararlar ile isteğe bağlı "başlat" kartları aynı başlık altındaydı, sayaç ikisini birden sayıyordu | "Senden bekleyenler" sadece senin kararın olmadan ilerlemeyen işler. "Başlatabileceklerin" ayrı ve sayaca girmiyor |
| Süreçler | Durum küçük bir noktaydı, ilerleme çubuğu sayısızdı, "Yeni süreç kurmanın yolları" gizli bir açılır menüdeydi | Çubuğun yanında 2/5 gibi sayı, otomatik süreçlerde "otomatik" etiketi, "Yöneticiye anlat" başlıkta |
| Süreç ayrıntısı | Her adımın üstünde "Aşama 1, Aşama 2" yazıyordu, adımlar birbirinden kopuktu, "Kopyasını düzenle" anlaşılmıyordu | Adımlar tek bir çizgiyle bağlı. Aşama etiketi sadece aynı anda çalışan işlerde görünüyor. Düğme sadece "Düzenle" |
| Süreç düzenleyici | Bir bağı kaldırmak için onay kutularını bulmak gerekiyordu, büyük × bütün adımı siliyordu | Her adımın altında "Bekler: 1. İpek ×" etiketi. × sadece o bağı kaldırır, ne değiştiğini söyler ve "Geri al" sunar. Adım silmek "Sil" yazısıyla yapılıyor ve geri alınabiliyor |
| Çıktılar | Ham Markdown bağlantısı, Mac'teki uzun dosya yolları ve teslim satırları görünüyordu, "Okunmayı bekliyor" doğal değildi | Her teslim bir kart. Kapakta video oynatıcı, görsel ya da metnin başlığı ve ilk cümleleri var. Etiket "Okunmadı", "Eksik teslim" ya da "Klasöre kaydedildi" |
| Buffer | Taslak ile zamanlanmış gönderi aynı cümleyle anlatılıyordu | Taslakta "Buffer'dan sıraya alman gerekiyor", zamanlanmışta tarih ve saat |
| Yeniden başlat | Ne olacağı belli değildi | "Sadece bu adım yeniden çalışıyor. Biten ve onaylanan adımlar aynı kalır, Buffer'a ikinci kez gönderilmez" |
| Ayarlar | "Dk", ham token sayısı, "0 = yok" | "Dakika", "2,3 milyon", "sınırsız için 0", görünüm seçimi |

## Renk paleti

İki tema var:
* **Gece:** koyu, varsayılan
* **Gün:** açık

Ayarlar'da üç seçenek var: Koyu, Açık ya da Mac'e göre.

Her rengin tek bir anlamı var. Ekran renkli ama karışık değil:

| Anlam | Gece | Gün |
| --- | --- | --- |
| Zemin, yüzey | #0E1020, #161A2E | #F5F5FA, #FFFFFF |
| Eylem (ana düğme, bağlantı) | mor #6E5BFF, yazı #B4A9FF | #5B47F0 |
| Çalışıyor | gök mavisi #4CC9F0 | #1F6FD1 |
| Senden bekliyor | kehribar #FFB547 | #9A5B00 |
| Bitti | nane #34D399 | #13795B |
| Kısmi ya da eksik | turuncu #FB923C | #C2560C |
| Sorun | gül #FF6B81 | #C2364F |

* Altı birimin kendi rengi var: mor, gök mavisi, pembe, kehribar, nane, mercan. Bu renkler sadece Ekip sayfasındaki yüzlerin halkasında ve kutlama parçacıklarında kullanılıyor.
* Kontrast oranları WCAG sınırının üstünde:
  * Gece temasında yazı 14,9:1, ikincil yazı 7,7:1, en soluk yazı 5,2:1
  * Ana düğmede beyaz yazı 4,6:1
  * Durum renkleri koyu yüzeyde 6,3 ile 9,8 arası
* Dayanak:
  * Nielsen Norman Group: koyu temada doygun renkler az ve kontrollü kullanılmalı, ince yazı kaybolabilir, kontrast iki temada da 4,5:1'in altına düşmemeli.
  * Kullanıcılar cihaz ayarına uyulmasını bekliyor, bu yüzden "Mac'e göre" seçeneği var.

## Küçük animasyonlar

Kural: sadece gerçek bir değişiklikte oynar, en fazla bir saniye sürer, işi bölmez. "Hareketi azalt" açıksa ya da Mac'te hareket azaltılmışsa hiç oynamaz.

* Bir adım bittiğinde işaret hafifçe büyüyüp yerine oturur, satırın çevresinde bir halka söner ve 12 küçük renkli parçacık saçılır
* İlerleme çubuğu eski değerinden yenisine akar, üstünden bir ışık geçer. Süreç tamamen bittiğinde çubuğun yanında küçük bir kutlama olur
* Yeni gelen karar kartı ve teslim kartı aşağıdan hafifçe süzülerek gelir, birden çok kart varsa sırayla
* Bekleyen iş sayısı artınca sayaç bir kez zıplar
* Çalışan adımın solunda yavaşça nefes alan bir çizgi var
* Düğmeye basınca hafifçe içe göçer, bildirimler aşağıdan kayarak gelir

**Bilinçli olarak yapmadıklarımız:** slot makinelerindeki rastgele ödül mantığı. Rastgele ödül, sürekli yenileme isteği uyandıran ışıklar ve sesler insanı ekrana bağlamak için tasarlanmış yöntemler. Bir iş aracında güveni zedeler. Agora'nın amacı insanı ekranda tutmak değil, kararı hızlı verdirip işine döndürmek. Kutlama her zaman gerçek bir ilerlemeye bağlı ve öngörülebilir.

## Teslim tanımı

Süreç düzenleyicide her ajan adımına isteğe bağlı bir "Beklenen dosya" yazılabiliyor. Örnekler: `*.mp4` ya da `rehber.md`.

* Ajan işini bitirdiğinde bu dosya çıkmadıysa adım "Eksik teslim" olur.
* Ona bağlı adımlar başlamaz.
* Panoda karşına "Tamamlamasını iste" ve "Eksikle devam et" seçenekleri çıkar.
