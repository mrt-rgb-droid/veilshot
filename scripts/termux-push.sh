#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

# VeilShot Termux -> GitHub Push & Release Helper
# Usage:
#   bash scripts/termux-push.sh          (push main only)
#   bash scripts/termux-push.sh v2.0.0   (push main + trigger v2.0.0 release)

REPO_URL="https://github.com/mrt-rgb-droid/veilshot.git"
GIT_NAME="mrt-rgb-droid"
GIT_EMAIL="ismailtahakaya66@gmail.com"
TAG="${1:-}"

if ! command -v git >/dev/null 2>&1; then
  echo "git kurulu degil. Kurmak icin: pkg install git"
  exit 1
fi

# Clean any stray cache artifacts before staging
rm -rf scripts/__pycache__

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
  MSG="${TAG:+Release $TAG: }VeilShot update (6-mode UI, offline ML Kit OCR, content-aware eraser, spotless text edit, direct share)"
  git commit -m "$MSG"
else
  echo "Commit edilecek yeni degisiklik yok."
fi

echo "GitHub'a gonderiliyor (main)..."
git push -u origin main

if [ -n "$TAG" ]; then
  echo "Release etiketi gonderiliyor: $TAG"
  git tag -f "$TAG"
  git push -f origin "refs/tags/$TAG"
  echo "Tamam! GitHub Actions derlemesi basladi:"
  echo "https://github.com/mrt-rgb-droid/veilshot/actions"
fi
