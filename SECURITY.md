# VeilShot Security Policy

VeilShot is an **offline-first privacy tool** designed to process sensitive personal and financial screenshots (IBANs, national IDs, payment cards, account balances, and API credentials) locally on the user's device.

## Core Security Guarantees

1. **Zero Network Access:** The core workspace contains no HTTP, networking, or telemetry crates. Android release builds strip `android.permission.INTERNET` from `AndroidManifest.xml` and set `android:allowBackup="false"`.
2. **In-Memory Processing:** Raw screenshots are never written to temporary files during CLI OCR (`stdin`/`stdout`) or pixel redaction. Android direct sharing writes only the redacted output to an isolated app cache directory (`FileProvider`) and clears previous files on each share.
3. **Memory Zeroization (`zeroize`):** Raw image byte buffers (`SensitiveBytes`) and detected secret spans (`Finding`) are overwritten with zeroes (`0x00`) in RAM when dropped.
4. **Fail-Closed Detection:** OCR character confusions (`0`/`O`, `1`/`l`/`I`) or partially corrupted IBAN/Card/ID strings are flagged as `Suspected` and redacted rather than silently skipped.
5. **Safe Terminal Output:** CLI scan output masks detected secrets by default (e.g., `TR33****1326`) to prevent accidental leakage into shell logs.
6. **Irreversible Redaction & EXIF Removal:** The default redaction style is a solid opaque fill. All exported images are re-encoded from raw pixels, stripping EXIF, GPS, and device metadata.
7. **Automated Audits:** Every push and pull request runs `cargo-audit` in CI to check for known crate vulnerabilities.

## Reporting a Vulnerability

If you discover a security issue, please report it privately through GitHub **Security Advisories (Private Vulnerability Reporting)** rather than opening a public issue.
