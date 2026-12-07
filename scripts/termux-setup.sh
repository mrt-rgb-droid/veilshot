#!/data/data/com.termux/files/usr/bin/bash
set -e
echo "=== VeilShot v1.0 Termux Kurulum Yardimcisi ==="
pkg update -y && pkg upgrade -y
pkg install -y rust git unzip tesseract
rustc --version
cargo --version
tesseract --version | head -n 1
echo "Hazir! Test icin: cargo test --workspace"
