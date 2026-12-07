# VeilShot

[![CI](https://github.com/mrt-rgb-droid/veilshot/actions/workflows/ci.yml/badge.svg)](https://github.com/mrt-rgb-droid/veilshot/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

**Offline-first screenshot redactor, content-aware object remover, in-place text editor, and format converter built with Rust and Tauri v2.**

VeilShot detects and wipes sensitive data from screenshots—IBANs, payment cards, national IDs, emails, phone numbers, account balances, and API tokens—completely offline on your device before you share them. No cloud uploads, no telemetry, no temporary files on disk, and **no `INTERNET` permission** in Android builds.

![VeilShot before and after redaction](assets/demo-comparison.png)

## Why VeilShot

Most screenshot editors force you to manually scribble over every sensitive number on a small screen—or upload private images to a third-party web app. Standard blur and mosaic filters can also be partially reversed with ML tools, and gallery editors often leave EXIF/GPS metadata intact.

- **Zero network by design:** No HTTP, networking, or analytics crates exist anywhere in the workspace. Android builds strip `android.permission.INTERNET` and set `android:allowBackup="false"`.
- **In-memory + `zeroize`:** Raw image buffers and matched secret spans are overwritten with zeroes (`0x00`) in RAM when processing finishes. CLI OCR pipes bytes via `stdin`/`stdout` with zero temp files.
- **Complete EXIF removal:** Every exported or shared image is re-encoded from raw pixels, stripping GPS coordinates, device info, and timestamps.
- **Fail-closed detection:** Validated with ISO 13616 Mod-97 (IBAN), Luhn (cards), and the 11-digit TCKN checksum, with OCR typo tolerance (`0`/`O`, `1`/`l`/`I`) so misread secrets are caught rather than leaked.

## Features

### 6-Mode Focused Workspace
- **Pan (`V` / `Space`):** Roam freely across zoomed images without accidental strokes. Supports 2-finger pinch-to-zoom and 2-finger pan on touchscreens, plus mouse-wheel zoom and middle-click pan on desktop.
- **Redact (`B`, `R`, `C`, `L`):** Fast Brush, Rectangle, Ellipse, Freehand Lasso, and **Spotlight / Invert Mode (`I`)** across Solid Block, Smart Background Fill, Mosaic, and Gaussian Blur.
- **Object & Logo Remover (`E`):** Brush, Box, or Loop around logos, watermarks, or small objects. Uses two-stage dilated harmonic reconstruction + color-gated local texture transfer to remove objects cleanly without copying nearby text or leaving edge halos.
- **OCR Tap-to-Edit Text (`T`):** Highlights all detected text blocks on the image. Tap any block to replace text in place—reconstructs a clean 4-edge trimmed-median background, matches ink color, drop shadow, weight, alignment, and auto-fits width to prevent clipping.
- **Annotate (`A`, `H`):** Crisp vector arrows and translucent highlighter strokes with adjustable size and colors.
- **Crop & Move (`X`, `M`):** Extract and save/share any selected region as a standalone image, crop the working canvas (undoable), or cut & move elements seamlessly.

### Offline OCR, Side-by-Side Multi-Image & Export
- **Android Offline ML Kit OCR:** Bundles Google ML Kit Text Recognition v2 inside the APK for 100% offline word-level text reading and one-tap sensitive data redaction.
- **Desktop & CLI Tesseract OCR:** Runs local Tesseract in memory (`stdin`/`stdout` TSV).
- **Side-by-Side Multi-Image Stage:** Open multiple images at once and edit any of them directly side-by-side, each with its own independent undo/redo history.
- **Direct Share & Multi-Format Export:** Share directly via Android's native share sheet without saving to gallery, or export in the **same original format**, **PNG**, **JPEG**, **WebP**, **BMP**, **ICO (256×256)**, or **PDF** (with Android 10+ zero-permission `MediaStore` saving).
- **Batch Mode:** Select multiple images to strip EXIF, resize (`1920px` / `1280px`), batch-convert formats, or merge them into a single **multi-page PDF**.

## Download

Prebuilt binaries are attached to every tagged version under [Releases](https://github.com/mrt-rgb-droid/veilshot/releases):

| Platform | Artifact | Details |
| --- | --- | --- |
| **Android (ARM64)** | `veilshot-android-arm64.apk` | Signed, zero-network, bundled offline ML Kit OCR |
| **Linux (x86_64)** | `veilshot-linux-x86_64` | Standalone CLI binary |
| **Windows (x86_64)** | `veilshot-windows-x86_64.exe` | Standalone CLI binary |
| **macOS (Apple Silicon)** | `veilshot-macos-arm64` | Standalone CLI binary |

## CLI Usage

Requires [Rust](https://rustup.rs/) and optionally [Tesseract](https://github.com/tesseract-ocr/tesseract) for automatic CLI OCR.

```bash
# Run all unit tests
cargo test --workspace

# Auto-redact sensitive data (including currency amounts)
cargo run --bin veilshot -- redact input.png -o clean.png --hide-amounts

# Batch-redact an entire folder of screenshots
cargo run --bin veilshot -- redact-dir ./screenshots -o ./clean_screenshots --hide-amounts

# Spotlight mode: hide everything except the selected ellipse (cx,cy,rx,ry)
cargo run --bin veilshot -- redact input.png -o spotlight.png --engine none --invert --circle 320,180,140,80

# Dry-run text scan (secrets are masked in terminal output by default)
cargo run --bin veilshot -- scan-text "IBAN: TR33 0006 1005 1978 6457 8413 26" --rules rules/default-patterns.toml
```

## Workspace Layout

```text
crates/
  veilshot-core/      Validators (Mod-97, Luhn, TCKN), zeroize RAM wiping, redaction, EXIF stripping
  veilshot-ocr/       In-memory Tesseract stdin/stdout TSV parser and word-span grouping
  veilshot-cli/       Cross-platform CLI for single-file and batch directory redaction
apps/
  veilshot-app/
    ui/               Offline HTML5 Canvas editor (6-mode UI, inpainting, OCR text edit, batch PDF)
    src-tauri/        Tauri v2 Rust bridge for Desktop and Android
scripts/
  patch-android-manifest.py   Strips INTERNET, wires offline ML Kit OCR, FileProvider share, MediaStore save
  termux-push.sh              One-command Termux git push and release tag helper
rules/
  default-patterns.toml       Custom regex rules and banned keywords
```

## Security & Contributing

- Security model and vulnerability reporting: [SECURITY.md](SECURITY.md)
- Contributing rules or country validators: [CONTRIBUTING.md](CONTRIBUTING.md)
- Licensed under the [MIT License](LICENSE).
