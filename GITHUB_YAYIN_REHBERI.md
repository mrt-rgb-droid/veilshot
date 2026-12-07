# VeilShot'ı GitHub'a Yayınlama ve Otomatik Windows/macOS/Linux Sürümü Çıkarma

## 1. GitHub'da Boş Depo (Repository) Aç
1. https://github.com adresine gir -> sağ üst **+ -> New repository**.
2. Adını `veilshot` koy, **Add a README file** kutusunu işaretleme -> **Create repository**.

## 2. Personal Access Token Al
1. Sağ üst profil fotoğrafın -> **Settings -> Developer settings -> Personal access tokens -> Tokens (classic)**.
2. **Generate new token (classic)** -> **`repo`** ve **`workflow`** kutularını işaretle -> **Generate token** -> `ghp_...` kodunu kopyala.

## 3. Termux'tan İlk Yüklemeyi Yap
```bash
cd ~/projeler/veilshot
cargo test --workspace
git init
git config user.name "Adın Soyadın"
git config user.email "github-epostan@ornek.com"
git config credential.helper store
git add .
git commit -m "feat: VeilShot v1.0.0 cevrimdisi yuksek guvenlikli sansurleyici"
git branch -M main
git remote add origin https://github.com/KULLANICI_ADIN/veilshot.git
git push -u origin main
```
*(Şifre sorunca kopyaladığın `ghp_...` token'ı yapıştır.)*

## 4. İlk Resmi Sürümü (`v1.0.0`) Otomatik Yayınla
Bu iki komutu çalıştırdığında GitHub otomatik olarak **Releases** sayfası açıp Windows `.exe`, macOS ve Linux dosyalarını indirilebilir olarak ekleyecek:
```bash
git tag v1.0.0
git push origin v1.0.0
```
