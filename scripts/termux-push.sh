#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

# VeilShot Termux -> GitHub Push & Release Yardimcisi
# Kullanim:
#   bash scripts/termux-push.sh          (sadece main branch'e gonderir)
#   bash scripts/termux-push.sh v1.5.0   (main'e gonderir + v1.5.0 release etiketi acar)

REPO_URL="https://github.com/mrt-rgb-droid/veilshot.git"
GIT_NAME="mrt-rgb-droid"
GIT_EMAIL="ismailtahakaya66@gmail.com"
TAG="${1:-}"

if ! command -v git >/dev/null 2>&1; then
  echo "git kurulu degil. Kurmak icin: pkg install git"
  exit 1
fi

git config user.name "$GIT_NAME"
git config user.email "$GIT_EMAIL"

if [ ! -d .git ]; then
  git init -b main
  git remote add origin "$REPO_URL"
fi

if ! git remote get-url origin >/dev/null 2>&1; then
  git remote add origin "$REPO_URL"
fi

git add -A
if ! git diff --cached --quiet; then
  MSG="${TAG:+Release $TAG: }VeilShot guncellemesi (Android ML Kit OCR, firca/ok/vurgu, toplu islem, dogrudan paylasim, format donusturme)"
  git commit -m "$MSG"
else
  echo "Commit edilecek yeni degisiklik yok."
fi

echo "GitHub'a gonderiliyor (main)..."
git push -u origin main

if [ -n "$TAG" ]; then
  echo "Release etiketi olusturuluyor: $TAG"
  git tag -f "$TAG"
  git push -f origin "$TAG"
  echo "Tamam! GitHub Actions uzerinden Android APK ve CLI derlemesi basladi:"
  echo "https://github.com/mrt-rgb-droid/veilshot/actions"
fi
