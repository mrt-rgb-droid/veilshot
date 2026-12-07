# VeilShot'a Katkıda Bulunma

VeilShot açık kaynaklı bir gizlilik aracıdır. Katkılarınızı bekliyoruz!

## Yeni Kural / Ülke Formatı Ekleme

1. `rules/default-patterns.toml` dosyasını açın veya `crates/veilshot-core/src/validators.rs` içine yeni doğrulayıcı ekleyin.
2. Her yeni kural için en az bir geçerli ve bir geçersiz birim testi yazın.
3. Göndermeden önce tüm testlerin geçtiğini doğrulayın:
   ```bash
   cargo test --workspace
   ```

## Güvenlik Kuralı

Pull Request'lerde **hiçbir ağ/HTTP/telemetri kütüphanesi** eklenmemelidir. VeilShot her zaman %100 çevrimdışı kalacaktır.
