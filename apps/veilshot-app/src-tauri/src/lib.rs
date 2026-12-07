//! VeilShot Tauri v2 Rust Koprusu (Windows, macOS, Linux ve Android).
//! Tum OCR ve sansurleme islemleri dogrudan yerel Rust cekirdeginde, RAM icinde calisir.

use base64::Engine as _;
use serde::Serialize;
use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};
use veilshot_core::{Detector, Profile, SensitiveBytes};
use veilshot_ocr::{OcrEngine, TesseractOcrEngine};

#[derive(Debug, Serialize)]
pub struct DetectedBox {
    pub x: u32,
    pub y: u32,
    pub width: u32,
    pub height: u32,
    pub category: String,
    pub confidence: String,
    pub masked_preview: String,
}

#[tauri::command]
fn auto_scan_image(
    image_base64: String,
    profile: String,
    hide_amounts: bool,
) -> Result<Vec<DetectedBox>, String> {
    let raw_bytes = base64::engine::general_purpose::STANDARD
        .decode(image_base64)
        .map_err(|e| format!("Gorsel base64 cozulemedi: {e}"))?;
    let sensitive = SensitiveBytes::new(raw_bytes);

    let core_profile = match profile.as_str() {
        "daily" => Profile::Daily,
        "max" => Profile::MaxPrivacy,
        _ => Profile::Developer,
    };

    let ocr = TesseractOcrEngine::default();
    let lines = ocr.recognize(sensitive.as_slice())?;
    let detector = Detector::new(core_profile).with_hide_amounts(hide_amounts);

    let mut boxes = Vec::new();
    for line in &lines {
        for f in &detector.scan(&line.text) {
            let r = line.bounds_for_span(f.start, f.end, 6);
            boxes.push(DetectedBox {
                x: r.x,
                y: r.y,
                width: r.width,
                height: r.height,
                category: format!("{:?}", f.category),
                confidence: format!("{:?}", f.confidence),
                masked_preview: f.masked_preview(),
            });
        }
    }

    drop(sensitive);
    Ok(boxes)
}

#[tauri::command]
fn save_png_bytes(png_base64: String) -> Result<String, String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(png_base64)
        .map_err(|e| format!("PNG verisi cozulemedi: {e}"))?;

    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let filename = format!("veilshot_{ts}.png");

    let candidates = [
        PathBuf::from("/storage/emulated/0/Download"),
        PathBuf::from("/storage/emulated/0/Pictures/VeilShot"),
    ];

    for dir in &candidates {
        if dir.exists() || fs::create_dir_all(dir).is_ok() {
            let target = dir.join(&filename);
            if fs::write(&target, &bytes).is_ok() {
                return Ok(target.to_string_lossy().into_owned());
            }
        }
    }

    Err("Cihaz depolama izni gerekiyor; Paylas menusu uzerinden kaydedin.".to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![auto_scan_image, save_png_bytes])
        .run(tauri::generate_context!())
        .expect("VeilShot uygulamasi baslatilamadi");
}
