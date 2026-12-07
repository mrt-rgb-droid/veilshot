# VeilShot Güvenlik Politikası

VeilShot, kişisel ve finansal verileri (IBAN, T.C. Kimlik No, kredi kartı, bakiye, API anahtarları) işlemek için tasarlanmış **%100 çevrimdışı** bir gizlilik aracıdır.

## Temel Güvenlik Garantileri

1. **Sıfır Ağ İzni (Zero-Network):** Çekirdek kütüphanelerde hiçbir HTTP, telemetri veya ağ bağımlılığı yer almaz. Android ve Tauri yapılandırmalarında internet izni bulunmaz.
2. **Sıfır Disk İzi (In-Memory):** Ham ekran görüntüleri geçici dosyalara yazılmaz; OCR (`stdin`/`stdout`) ve sansürleme işlemleri RAM üzerinde yürütülür.
3. **Bellek Sıfırlama (`zeroize`):** Ham görüntü baytları (`SensitiveBytes`) ve algılanan hassas metinler (`Finding`) işlem bittiğinde RAM üzerinde sıfırlanır (`0x00`).
4. **Hata Toleranslı Güvenlik (Fail-Closed):** OCR karakter hataları (`0`/`O`, `1`/`l`/`I`) veya eksik/bozuk yazılmış IBAN/Kart/TCKN verileri sızdırılmak yerine `Suspected` olarak işaretlenip sansürlenir.
5. **Log ve Terminal Koruması:** Hassas veriler varsayılan olarak terminale maskeli özet (`TR33****1326`) olarak basılır.
6. **Geri Döndürülemez Sansür & EXIF Temizliği:** Varsayılan kapatma modu düz renk bloktur; çıktı PNG sıfırdan kodlanarak EXIF, GPS ve cihaz üst verileri tamamen silinir.
7. **Otomatik Güvenlik Denetimi:** Her güncellemede GitHub Actions üzerinde `cargo-audit` güvenlik taraması çalışır.

## Güvenlik Açığı Bildirimi

Bir güvenlik açığı tespit ederseniz herkese açık Issue açmak yerine GitHub **Security Advisories (Private Vulnerability Reporting)** üzerinden bildirin.
