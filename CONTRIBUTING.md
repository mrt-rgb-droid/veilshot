# Contributing to VeilShot

Contributions are welcome—especially country-specific sensitive data validators, OCR accuracy improvements, and UI polish.

## Adding a Rule or Country Validator

1. Edit `rules/default-patterns.toml` for custom regex patterns, or add a checksum validator in `crates/veilshot-core/src/validators.rs`.
2. Include at least one valid and one invalid unit test for every new validator or pattern.
3. Verify the full workspace test suite before opening a pull request:
   ```bash
   cargo test --workspace
   ```

## Hard Security Rule

Pull requests **must not** introduce any networking, HTTP, analytics, or telemetry dependencies. VeilShot is strictly offline-only.
