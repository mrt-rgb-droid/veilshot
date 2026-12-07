# Tabletten Acode + Termux + GitHub Adım Adım Rehber

Bu rehber sıfırdan başlayanlar için hazırlanmıştır.

## 1. Depolama İzni ve ZIP'i Açma (Termux)

1. Termux'u aç ve depolama izni ver:
   ```bash
   termux-setup-storage
   ```
2. İndirilen ZIP dosyasını Termux'un kendi hızlı klasörüne çıkar (`~/storage/downloads` içinde derleme yavaş olur, mutlaka `~` içine çıkar!):
   ```bash
   mkdir -p ~/projeler
   cd ~/projeler
   unzip ~/storage/downloads/veilshot-starter-termux.zip -d veilshot
   cd veilshot
   ```

## 2. Rust ve Git Kurulumu (Termux)

Hazır kurulum betiğini çalıştır:
```bash
bash scripts/termux-setup.sh
```

## 3. İlk Testi Çalıştırma (Termux)

```bash
cargo test --workspace
```
Hepsi `ok` yazıyorsa çekirdek motorun tablette çalışıyor demektir!

Şimdi terminalden canlı dene:
```bash
cargo run --bin veilshot -- scan-text "IBAN: TR33 0006 1005 1978 6457 8413 26, Mail: ali@test.com"
cargo run --bin veilshot -- generate-demo demo.png
cargo run --bin veilshot -- redact demo.png -o temiz.png --style solid
```
Oluşan `temiz.png` dosyasını galeride görmek için:
```bash
cp demo.png temiz.png ~/storage/downloads/
```

## 4. Acode ile Kodları Düzenleme

1. Acode uygulamasını aç.
2. Sol menüden **Dosya Aç (Open Folder) -> Termux** seç.
3. `projeler/veilshot` klasörünü seç.
4. Artık `crates/veilshot-core/src/detector.rs` gibi dosyaları Acode'da düzenleyip kaydedebilir, Termux'a geçip `cargo test` ile anında test edebilirsin.

## 5. GitHub'a Yayınlama (Termux)

1. Tarayıcıdan github.com'a gir, **New repository** de, adını `veilshot` koy (README ekleme, boş oluştur).
2. GitHub'da **Settings -> Developer settings -> Personal access tokens -> Tokens (classic)** yolundan `repo` ve `workflow` yetkili bir token oluştur ve kopyala.
3. Termux'ta `veilshot` klasörünün içindeyken sırayla çalıştır:
   ```bash
   git init
   git config user.name "Adin Soyadin"
   git config user.email "github-epostan@ornek.com"
   git add .
   git commit -m "feat: VeilShot Faz 1 Rust cekirdegi ve CLI"
   git branch -M main
   git remote add origin https://github.com/KULLANICI_ADIN/veilshot.git
   git push -u origin main
   ```
   *(Şifre sorduğunda GitHub şifreni değil, az önce kopyaladığın Personal Access Token'ı yapıştır.)*

4. Push biter bitmez GitHub'da **Actions** sekmesine bak: GitHub'ın bulut sunucuları senin kodunu otomatik olarak **Windows, macOS ve Linux** için derleyip test edecek!
