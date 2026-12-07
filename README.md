# VeilShot

[![CI](https://github.com/mrt-rgb-droid/veilshot/actions/workflows/ci.yml/badge.svg)](https://github.com/mrt-rgb-droid/veilshot/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

Çevrimdışı ekran görüntüsü sansürleme, metin düzenleme ve dönüştürme aracı. Android, Windows, macOS ve Linux için Rust + Tauri v2 ile geliştirilmiştir.

Buluta yükleme yok, telemetri yok, internet izni yok.

![VeilShot before and after redaction](assets/demo-comparison.png)

## Özellikler

- **Sıfır Ağ & EXIF Temizliği**: Android APK'da `INTERNET` izni derleme sırasında kaldırılır. Kaydedilen ve paylaşılan tüm görseller ham piksellerden yeniden kodlanarak GPS, cihaz ve tarih meta verilerinden arındırılır.
- **Çevrimdışı OCR & Hassas Veri Algılama**:
  - **Android**: Gömülü çevrimdışı Google ML Kit OCR (internet gerektirmez).
  - **Masaüstü / CLI**: Yerel Tesseract (`stdin/stdout`, geçici dosya oluşturmaz).
  - IBAN (Mod-97), kredi kartı (Luhn), TCKN (11 haneli doğrulama), e-posta, telefon, API anahtarı ve isteğe bağlı para tutarlarını tek dokunuşla sansürler.
- **Akıllı Metin Düzenleme**: `Metin Düzenle` açıldığında görseldeki yazılar vurgulanır. Üzerine dokunarak arka plan gradyanı, yazı rengi, harf boyutu, kalınlık ve yazı tipi otomatik eşleştirilmiş şekilde metni canlı önizlemeyle değiştirebilirsiniz.
- **Sansür & İşaretleme Araçları**:
  - **Sansür**: Hızlı Fırça (`B`), Serbest Çizim (`L`), Yuvarlak (`C`), Kutu (`R`), Ters Sansür / Spot (`I`).
  - **Stiller**: Düz Blok (en güvenli), Akıllı Dolgu, Mozaik, Bulanıklaştırma.
  - **İşaretleme & Düzenleme**: Ok (`A`), Fosforlu Vurgu (`H`), Kes & Taşı (`M`), Parça Kaydet / Kırp (`X`), Yakınlaştırma (`− / 100% / +`).
- **Kaydetmeden Doğrudan Paylaşım**: Android'de yerel paylaşım menüsüyle galeriye kaydetmeden tek dokunuşla paylaşım.
- **Format Dönüştürme & Toplu İşlem (Batch)**:
  - Aynı formatta veya **PNG, JPEG, WebP, BMP, ICO (256×256), PDF** olarak dışa aktarma.
  - Çoklu görsel seçip tek seferde EXIF temizleme, format dönüştürme veya hepsini tek bir **çok sayfalı PDF** dosyasında birleştirme.

## İndirme

Hazır **Android ARM64 APK** ve **Windows / macOS / Linux CLI** derlemeleri [Releases](https://github.com/mrt-rgb-droid/veilshot/releases) sayfasında yayınlanır.

## CLI Kullanımı

```bash
# Testleri çalıştır
cargo test --workspace

# Hassas verileri otomatik sansürle (tutarlar dahil)
cargo run --bin veilshot -- redact input.png -o clean.png --hide-amounts

# Klasördeki tüm ekran görüntülerini toplu sansürle
cargo run --bin veilshot -- redact-dir ./screenshots -o ./clean_screenshots --hide-amounts

# Ters sansür (yalnızca seçili daireyi görünür bırak)
cargo run --bin veilshot -- redact input.png -o spotlight.png --engine none --invert --circle 320,180,140,80
```

## Proje Yapısı

```text
crates/
  veilshot-core/   Hassas veri doğrulama, zeroize RAM temizliği, şekil sansürleme
  veilshot-ocr/    Bellek içi Tesseract TSV ayrıştırıcı
  veilshot-cli/    Çapraz platform komut satırı aracı
apps/
  veilshot-app/    Çevrimdışı arayüz (UI) + Tauri v2 (Masaüstü & Android)
scripts/
  patch-android-manifest.py   Android izin temizliği, ML Kit OCR ve paylaşım köprüsü
  termux-push.sh              Termux üzerinden tek komutla GitHub & Release yardımcısı
rules/
  default-patterns.toml       Özel kural ve yasaklı kelime tanımları
```

## Güvenlik ve Lisans

Güvenlik modeli için [SECURITY.md](SECURITY.md), katkı kuralları için [CONTRIBUTING.md](CONTRIBUTING.md) dosyasına göz atabilirsiniz. [MIT Lisansı](LICENSE) ile lisanslanmıştır.
