# Akım FX

Telefon kamerasıyla çalışan, el takipli büyü efektleri. Kutudan efekt seç, elini göster, videonu kaydet.

| Kutu | Hareket |
| --- | --- |
| Üçlü Büyü | 1 parmak mavi, 2 parmak kırmızı, parmaklar birleşince mor, savurunca patlar |
| Girdap Küre | Avuç açık: küre döner. Savur: patlar |
| Şimşek Pençe | Parmak arası elektrik. Yumruk yap, aç: yıldırım |
| Ateş Parmak | Kalkan her parmak alev alır. Yumruk: ateş topu |
| Büyü Mührü | Avuç açık: mühür çizilir. İki elle bağ kurulur |
| Buz Nefesi | Yumruk: kristal. Aç: ekran donar |
| Işın Topu | Yumrukta yükle, açınca ışın |
| Kara Delik | Yumruk görüntüyü büker. Aç: patlar |
| Neon Çizim | İşaret parmağıyla çiz, 2 parmak renk değiştirir, avuç dağıtır |
| Kalp Yağmuru | Baş ve işaret parmağını birleştir |

## Çalıştırma

Kurulum ve derleme yok. Kamera için sayfa `https` ya da `localhost` üzerinden açılmalı:

    python3 -m http.server 8000

GitHub Pages için: Settings > Pages > Deploy from a branch > `main` / root.

## Yeni efekt ekleme

`js/effects.js` içindeki `EFFECTS` listesine bir nesne ekle, kutusu kendiliğinden çıkar.
Fırlatma hassasiyeti: `js/hands.js` içindeki `THROW_SPEED` (düşük değer = daha kolay fırlar).

- `js/engine.js` WebGL2 çizim, parçacıklar, patlama
- `js/hands.js` el takibi ve hareketler
- `js/sound.js` ses efektleri
- `js/app.js` ekranlar, kamera, kayıt

El takibi cihazda çalışır, görüntü hiçbir yere gönderilmez. `vendor/hands`: Google MediaPipe Hands (Apache 2.0). Yazı tipi: Archivo (SIL OFL).
