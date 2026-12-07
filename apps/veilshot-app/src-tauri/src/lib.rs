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

#[derive(Debug, Serialize)]
pub struct TextRegionBox {
    pub x: u32,
    pub y: u32,
    pub width: u32,
    pub height: u32,
    pub text: String,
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
fn detect_text_regions(image_base64: String) -> Result<Vec<TextRegionBox>, String> {
    let raw_bytes = base64::engine::general_purpose::STANDARD
        .decode(image_base64)
        .map_err(|e| format!("Gorsel base64 cozulemedi: {e}"))?;
    let sensitive = SensitiveBytes::new(raw_bytes);

    let ocr = TesseractOcrEngine::default();
    let lines = ocr.recognize(sensitive.as_slice())?;

    let mut regions = Vec::with_capacity(lines.len());
    for line in lines {
        if line.text.trim().is_empty() || line.bounds.width < 4 || line.bounds.height < 4 {
            continue;
        }
        regions.push(TextRegionBox {
            x: line.bounds.x,
            y: line.bounds.y,
            width: line.bounds.width,
            height: line.bounds.height,
            text: line.text,
        });
    }

    drop(sensitive);
    Ok(regions)
}

fn sanitize_filename(raw: &str) -> String {
    let cleaned: String = raw
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
        .collect();
    if cleaned.is_empty() || cleaned.starts_with('.') {
        let ts = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        format!("veilshot_{ts}.png")
    } else {
        cleaned
    }
}

#[tauri::command]
fn save_image_bytes(image_base64: String, filename: String) -> Result<String, String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(image_base64)
        .map_err(|e| format!("Gorsel verisi cozulemedi: {e}"))?;

    let safe_name = sanitize_filename(&filename);

    let mut candidates = Vec::new();
    if let Ok(home) = std::env::var("HOME") {
        candidates.push(PathBuf::from(&home).join("Pictures").join("VeilShot"));
        candidates.push(PathBuf::from(&home).join("Downloads"));
    }
    if let Ok(userprofile) = std::env::var("USERPROFILE") {
        candidates.push(PathBuf::from(&userprofile).join("Pictures").join("VeilShot"));
        candidates.push(PathBuf::from(&userprofile).join("Downloads"));
    }
    candidates.push(PathBuf::from("/storage/emulated/0/Pictures/VeilShot"));
    candidates.push(PathBuf::from("/storage/emulated/0/Download"));

    for dir in &candidates {
        if dir.exists() || fs::create_dir_all(dir).is_ok() {
            let target = dir.join(&safe_name);
            if fs::write(&target, &bytes).is_ok() {
                return Ok(target.to_string_lossy().into_owned());
            }
        }
    }

    Err("Cihaz depolama izni gerekiyor; Paylas menusu uzerinden kaydedin.".to_string())
}

#[tauri::command]
fn save_png_bytes(png_base64: String) -> Result<String, String> {
    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    save_image_bytes(png_base64, format!("veilshot_{ts}.png"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            auto_scan_image,
            detect_text_regions,
            save_image_bytes,
            save_png_bytes
        ])
        .run(tauri::generate_context!())
        .expect("VeilShot uygulamasi baslatilamadi");
}
