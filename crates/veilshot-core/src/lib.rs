//! VeilShot Yuksek Guvenlikli Paylasimli Rust Cekirdegi (`veilshot-core`)

pub mod detector;
pub mod redactor;
pub mod rules;
pub mod validators;

pub use detector::{Category, Confidence, Detector, Finding, Profile};
pub use redactor::{
    generate_demo_png, redact_and_zeroize, redact_image_bytes, redact_shapes_and_zeroize,
    redact_shapes_bytes, Rect, RedactionMode, RedactionShape, RedactionStyle, SensitiveBytes,
};
pub use rules::RulesConfig;
