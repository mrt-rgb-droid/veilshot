#!/data/data/com.termux/files/usr/bin/bash
set -e

echo "=== [1/4] Testler calistiriliyor ==="
cargo test --workspace

echo "=== [2/4] Git ayarlari ve commit yapiliyor ==="
if [ ! -d ".git" ]; then
  git init
fi
git config user.name "İsmail Taha Kaya"
git config user.email "ismailtahakaya66@gmail.com"
git branch -M main

# Eski kisisel rehber dosyasi varsa repodan temizle
rm -f GITHUB_YAYIN_REHBERI.md

git add -A
if ! git diff --cached --quiet; then
  git commit -m "feat: VeilShot v1.1.0 (batch redact-dir, E2E CI, Android APK workflow, demo visual)"
else
  echo "Yeni degisiklik yok, mevcut commit kullaniliyor."
fi

echo "=== [3/4] GitHub'a gonderiliyor (mrt-rgb-droid/veilshot) ==="
if command -v gh >/dev/null 2>&1; then
  if git remote get-url origin >/dev/null 2>&1; then
    git push -u origin main
  else
    gh repo create veilshot --public --source=. --remote=origin --push
  fi
else
  if ! git remote get-url origin >/dev/null 2>&1; then
    git remote add origin https://github.com/mrt-rgb-droid/veilshot.git
  fi
  git push -u origin main
fi

echo "=== [4/4] v1.1.0 surum etiketi gonderiliyor ==="
if ! git rev-parse "v1.1.0" >/dev/null 2>&1; then
  git tag v1.1.0
fi
git push origin v1.1.0

echo ""
echo "TAMAMLANDI! GitHub sayfan ve Actions/Releases:"
echo "  https://github.com/mrt-rgb-droid/veilshot"
