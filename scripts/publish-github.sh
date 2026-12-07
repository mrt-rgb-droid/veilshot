#!/data/data/com.termux/files/usr/bin/bash
set -e

echo "=== [1/4] Testler calistiriliyor ==="
cargo test --workspace

echo "=== [2/4] Commit hazirlaniyor ==="
rm -f .github/workflows/android-apk.yml TERMUX_REHBERI.md GITHUB_YAYIN_REHBERI.md
git rm --cached scripts/publish-github.sh >/dev/null 2>&1 || true

git config user.name "İsmail Taha Kaya"
git config user.email "ismailtahakaya66@gmail.com"
git add -A
if ! git diff --cached --quiet; then
  git commit -m "feat: auto ink color & font match for text edit, Android Share intent loader, close canvas, CI build cache (v1.3.0)"
else
  echo "Yeni degisiklik yok."
fi

echo "=== [3/4] GitHub'a gonderiliyor ==="
git push -u origin main

echo "=== [4/4] v1.3.0 surum etiketi gonderiliyor ==="
if ! git rev-parse "v1.3.0" >/dev/null 2>&1; then
  git tag v1.3.0
fi
git push origin v1.3.0

echo ""
echo "TAMAMLANDI! v1.3.0 Releases sayfasi:"
echo "  https://github.com/mrt-rgb-droid/veilshot/releases"
