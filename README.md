# VeilShot

[![CI](https://github.com/mrt-rgb-droid/veilshot/actions/workflows/ci.yml/badge.svg)](https://github.com/mrt-rgb-droid/veilshot/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

Offline screenshot redactor written in Rust. Finds sensitive data in screenshots (IBANs, card numbers, Turkish IDs, emails, phone numbers, account balances, API keys) using local OCR and wipes them out in memory before you share the image.

No cloud uploads, no telemetry, no temp files left on disk.

![VeilShot before and after redaction](assets/demo-comparison.png)

## Why

Most screenshot editors make you manually scribble over every IBAN, balance, or token—or ask you to upload private images to a web service. Blur and mosaic filters can also be partially reversed with modern ML tools.

VeilShot handles redaction locally:
- **Zero network:** No HTTP or telemetry crates in the core workspace; Android builds strip `INTERNET` permission.
- **In-memory + `zeroize`:** Raw image bytes and matched strings are overwritten with zeros in RAM when processing finishes.
- **EXIF stripped:** Output PNGs are re-encoded from raw RGB pixels, removing GPS coordinates, device info, and timestamps.
- **Fail-closed detection:** Validated with Mod-97 (IBAN), Luhn (cards), and the 11-digit TCKN checksum, plus OCR typo tolerance (`0`/`O`, `1`/`l`/`I`) so misread or partial numbers still get caught instead of leaking.
- **Automatic + manual:** Combine OCR detection with manual rectangles, circles/ellipses, freehand lasso selection, or inverted spotlight mode (keep only the selected region visible).

## Usage (CLI)

Requires [Rust](https://rustup.rs/) and [Tesseract](https://github.com/tesseract-ocr/tesseract) (for automatic OCR).

```bash
# Run all unit tests
cargo test --workspace

# Auto-redact a screenshot (also hiding currency amounts like TL, $, €)
cargo run --bin veilshot -- redact input.png -o clean.png --hide-amounts

# Batch-redact an entire folder of screenshots
cargo run --bin veilshot -- redact-dir ./screenshots -o ./clean_screenshots --hide-amounts

# Combine auto OCR with a manual circle redaction (cx,cy,rx,ry)
cargo run --bin veilshot -- redact input.png -o clean.png --circle 320,180,90,45

# Spotlight mode: hide everything except the selected area
cargo run --bin veilshot -- redact input.png -o spotlight.png --engine none --invert --circle 320,180,140,80

# Test text detection without printing raw secrets (masked by default)
cargo run --bin veilshot -- scan-text "IBAN: TR33 0006 1005 1978 6457 8413 26" --rules rules/default-patterns.toml
```

Prebuilt binaries for Windows, macOS, and Linux are attached to each tag under [Releases](https://github.com/mrt-rgb-droid/veilshot/releases). Android ARM64 APK builds are available under the **Android APK Build** workflow in Actions.

## Offline Touch / Desktop UI

`apps/veilshot-app/ui/index.html` works completely offline in any browser (including mobile/tablet touchscreens) for freehand circle/lasso redaction, spotlight mode, and EXIF-free PNG export. `apps/veilshot-app/src-tauri/` wraps the same UI with Tauri v2 and connects it directly to `veilshot-core` and `veilshot-ocr`.

## Workspace Layout

```text
crates/
  veilshot-core/   Detection, validators, zeroize RAM wiping, shape redaction, EXIF removal
  veilshot-ocr/    In-memory Tesseract stdin/stdout TSV parser and line grouping
  veilshot-cli/    Cross-platform CLI with single-file & batch folder redaction
apps/
  veilshot-app/    Offline canvas UI + Tauri v2 (Desktop & Android) bridge
rules/
  default-patterns.toml   Custom banned words and rule config
```

## Security & Contributing

See [SECURITY.md](SECURITY.md) for the threat model and [CONTRIBUTING.md](CONTRIBUTING.md) if you want to add country-specific validators or rules.

## License

Licensed under the [MIT License](LICENSE).
