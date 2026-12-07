# VeilShot

[![CI](https://github.com/mrt-rgb-droid/veilshot/actions/workflows/ci.yml/badge.svg)](https://github.com/mrt-rgb-droid/veilshot/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

**Zero-network screenshot redactor, in-place text editor, and format converter built with Rust and Tauri v2.**

VeilShot detects and wipes sensitive data from screenshots—IBANs, payment cards, national IDs, emails, phone numbers, account balances, and API tokens—completely offline in RAM before you share them. No cloud uploads, no analytics, no temporary files left on disk, and **no `INTERNET` permission** in Android builds.

![VeilShot before and after redaction](assets/demo-comparison.png)

---

## Why VeilShot?

Sharing a bank receipt, terminal output, or support screenshot usually forces a bad trade-off: manually scribbling over every number on a phone screen, or uploading private data to a web editor. Worse, standard blur and pixelation filters can be partially reversed with modern ML attacks, and most editors preserve EXIF/GPS metadata.

VeilShot solves this locally:

- **Zero network by design:** No HTTP, telemetry, or analytics crates exist anywhere in the workspace. Android release builds strip `android.permission.INTERNET` and disable cloud backups (`allowBackup="false"`).
- **In-memory processing + `zeroize`:** Raw image buffers and matched secrets are wiped with zeroes (`0x00`) in RAM when processing completes. CLI OCR pipes bytes directly via `stdin`/`stdout` with zero temp files.
- **Complete EXIF & metadata removal:** Every saved or shared image is re-encoded from raw pixels, stripping GPS coordinates, camera/device identifiers, and timestamps.
- **Fail-closed validation:** Sensitive data detectors verify IBANs (ISO 13616 Mod-97), card numbers (Luhn), and 11-digit national IDs (TCKN checksum) with OCR typo tolerance (`0`/`O`, `1`/`l`/`I`) so misread numbers are flagged rather than leaked.

---

## Features

### Offline OCR & Automatic Redaction
- **Android (On-Device ML Kit):** Bundles Google ML Kit Text Recognition v2 directly inside the APK for 100% offline word-level text detection—no internet connection or Play Services download required.
- **Desktop & CLI (Tesseract):** Runs local Tesseract in memory (`stdin`/`stdout` TSV) with automatic line and word-span bounding boxes.
- **One-Tap Sensitive Scan:** Automatically locates and masks IBANs, credit/debit cards, national IDs, emails, phone numbers, API keys (`sk-`, `ghp_`, `AIza`, `Bearer`), and optionally currency amounts (`TL`, `₺`, `$`, `€`, `£`).

### Tap-to-Edit Text Replacement
- Activating **Text Edit (`T`)** highlights every detected text block on the image.
- Tap any highlighted block (or drag a custom region) to replace the text in place.
- Automatically samples the **background gradient**, **ink color**, **glyph height (font size)**, **stroke weight (bold/regular)**, and **font style** (`Sans` / `Serif` / `Mono`), with real-time live preview on the canvas.

### Precision Redaction & Markup Tools
- **Redaction Tools:** Fast Brush (`B`), Freehand Lasso (`L`), Circle/Ellipse (`C`), Rectangle (`R`), and **Spotlight / Invert Mode (`I`)** (black out everything except your selection).
- **Redaction Styles:** Solid Block (recommended for secrets), Smart Background Fill, Mosaic, and Gaussian Blur (with reversibility warning).
- **Markup & Editing:** Vector Arrow (`A`), Translucent Highlighter (`H`), Cut & Move (`M`), **Extract Region / Crop (`X`)** (save or share a cropped region as a separate image without altering the original), Hold-to-Compare Original, Undo/Redo, and Zoom (`− / 100% / +`).

### Direct Share, Format Conversion & Batch Mode
- **Zero-Save Direct Share:** Share edited screenshots straight to WhatsApp, Telegram, or any app via Android's native `FileProvider` share sheet without cluttering your gallery.
- **Multi-Format Export:** Save in the **same original format** or convert to **PNG**, **JPEG**, **WebP**, **BMP**, **ICO (256×256)**, or single-page **PDF** with adjustable quality. Android 10+ saves via `MediaStore` with zero storage permission prompts.
- **Batch Mode:** Select multiple images to strip EXIF metadata, resize (`1920px` / `1280px`), batch-convert formats, or merge them into a single **multi-page PDF**.

---

## Download

Prebuilt binaries are published on the [Releases](https://github.com/mrt-rgb-droid/veilshot/releases) page for every tagged version:

| Platform | Artifact | Notes |
| --- | --- | --- |
| **Android (ARM64)** | `veilshot-android-arm64.apk` | Signed, zero-network, bundled offline ML Kit OCR |
| **Linux (x86_64)** | `veilshot-linux-x86_64` | Standalone CLI binary |
| **Windows (x86_64)** | `veilshot-windows-x86_64.exe` | Standalone CLI binary |
| **macOS (Apple Silicon)** | `veilshot-macos-arm64` | Standalone CLI binary |

---

## CLI Usage

Building or running from source requires [Rust](https://rustup.rs/) and optionally [Tesseract](https://github.com/tesseract-ocr/tesseract) for automatic CLI OCR.

```bash
# Run the full workspace test suite
cargo test --workspace

# Auto-redact sensitive data (including currency amounts)
cargo run --bin veilshot -- redact input.png -o clean.png --hide-amounts

# Batch-redact an entire folder of screenshots
cargo run --bin veilshot -- redact-dir ./screenshots -o ./clean_screenshots --hide-amounts

# Combine auto OCR with a manual circle redaction (cx,cy,rx,ry)
cargo run --bin veilshot -- redact input.png -o clean.png --circle 320,180,90,45

# Spotlight mode: hide everything except the selected region
cargo run --bin veilshot -- redact input.png -o spotlight.png --engine none --invert --circle 320,180,140,80

# Dry-run text scanner (secrets are masked in terminal output by default)
cargo run --bin veilshot -- scan-text "IBAN: TR33 0006 1005 1978 6457 8413 26" --rules rules/default-patterns.toml
```

---

## Architecture

```text
crates/
  veilshot-core/      Validators (Mod-97, Luhn, TCKN), zeroize RAM wiping, pixel redaction, EXIF stripping
  veilshot-ocr/       In-memory Tesseract stdin/stdout TSV parser and word-span grouping
  veilshot-cli/       Cross-platform CLI for single-file and batch directory redaction
apps/
  veilshot-app/
    ui/               Offline HTML5 Canvas editor (OCR text replace, brush, markup, multi-format & batch PDF)
    src-tauri/        Tauri v2 Rust bridge for Desktop and Android
scripts/
  patch-android-manifest.py   Strips INTERNET, wires offline ML Kit OCR, FileProvider share, and MediaStore save
  termux-push.sh              One-command Termux git push and release tag helper
rules/
  default-patterns.toml       Custom regex rules and banned keywords
```

---

## Security & Contributing

- Threat model and vulnerability disclosure: [SECURITY.md](SECURITY.md)
- Adding country-specific validators or rules: [CONTRIBUTING.md](CONTRIBUTING.md)
- Licensed under the [MIT License](LICENSE).
