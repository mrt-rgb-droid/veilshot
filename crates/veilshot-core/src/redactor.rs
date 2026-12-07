//! Yuksek guvenlikli bellek ici (In-Memory) sekil bazli sansurleme ve EXIF temizleme motoru.
//! - Dikdortgen (`Rect`), Yuvarlak/Elips (`Ellipse`) ve Serbest Cizim (`Lasso`) destekler.
//! - Ters Sansur (`KeepOnlySelected` / Spotlight) modu ile yalnizca secili alani acik birakir.
//! - `SensitiveBytes` ile ham goruntu baytlari islem bitince RAM'de sifirlanir.

use image::{DynamicImage, ImageFormat, Rgb, RgbImage};
use std::io::Cursor;
use zeroize::{Zeroize, ZeroizeOnDrop};

#[derive(Zeroize, ZeroizeOnDrop)]
pub struct SensitiveBytes {
    data: Vec<u8>,
}

impl SensitiveBytes {
    pub fn new(data: Vec<u8>) -> Self {
        Self { data }
    }

    pub fn as_slice(&self) -> &[u8] {
        &self.data
    }

    pub fn len(&self) -> usize {
        self.data.len()
    }

    pub fn is_empty(&self) -> bool {
        self.data.is_empty()
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Rect {
    pub x: u32,
    pub y: u32,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone)]
pub enum RedactionShape {
    /// Klasik dikdortgen kutu (otomatik OCR veya manuel kutu)
    Rect(Rect),
    /// Yuvarlak veya oval secim (merkez cx, cy ve yaricaplar rx, ry)
    Ellipse { cx: f32, cy: f32, rx: f32, ry: f32 },
    /// Kullanicinin parmakla/fareyle cizdigi serbest kapali alan (Lasso)
    Lasso(Vec<(f32, f32)>),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RedactionMode {
    /// Varsayilan: Secili sekilleri sansurler.
    HideSelected,
    /// Ters Sansur (Spotlight): Sadece secili sekilleri acik birakir, geri kalan her yeri kapatir.
    KeepOnlySelected,
}

#[derive(Debug, Clone, Copy)]
pub enum RedactionStyle {
    /// Yapay zeka destekli metin kurtarma saldirilarina karsi en guvenli yontem.
    Solid { r: u8, g: u8, b: u8 },
    /// Metnin cevresindeki arka plan rengini otomatik alip kapatir.
    SmartFill,
    /// Klasik mozaik / piksellestirme.
    Mosaic { block_size: u32 },
}

pub fn redact_image_bytes(
    input_bytes: &[u8],
    rects: &[Rect],
    style: RedactionStyle,
) -> Result<Vec<u8>, String> {
    let shapes: Vec<RedactionShape> = rects.iter().copied().map(RedactionShape::Rect).collect();
    redact_shapes_bytes(input_bytes, &shapes, RedactionMode::HideSelected, style)
}

pub fn redact_and_zeroize(
    raw_input: SensitiveBytes,
    rects: &[Rect],
    style: RedactionStyle,
) -> Result<Vec<u8>, String> {
    let result = redact_image_bytes(raw_input.as_slice(), rects, style);
    drop(raw_input);
    result
}

/// Dikdortgen, yuvarlak/elips ve serbest cizim (lasso) sekillerini `HideSelected` veya
/// `KeepOnlySelected` (Spotlight) modunda sansurler ve ham goruntuyu RAM'den sifirlar.
pub fn redact_shapes_and_zeroize(
    raw_input: SensitiveBytes,
    shapes: &[RedactionShape],
    mode: RedactionMode,
    style: RedactionStyle,
) -> Result<Vec<u8>, String> {
    let result = redact_shapes_bytes(raw_input.as_slice(), shapes, mode, style);
    drop(raw_input);
    result
}

pub fn redact_shapes_bytes(
    input_bytes: &[u8],
    shapes: &[RedactionShape],
    mode: RedactionMode,
    style: RedactionStyle,
) -> Result<Vec<u8>, String> {
    let decoded = image::load_from_memory(input_bytes)
        .map_err(|e| format!("Gorsel okunamadi: {e}"))?;

    // Rgb8'e donusturmek tum EXIF, cihaz modeli ve GPS metadata bilgisini otomatik siler.
    let mut rgb: RgbImage = decoded.to_rgb8();

    match mode {
        RedactionMode::HideSelected => {
            for shape in shapes {
                apply_shape_redaction(&mut rgb, shape, style);
            }
        }
        RedactionMode::KeepOnlySelected => {
            apply_spotlight_redaction(&mut rgb, shapes, style);
        }
    }

    let mut out_buf = Cursor::new(Vec::new());
    DynamicImage::ImageRgb8(rgb)
        .write_to(&mut out_buf, ImageFormat::Png)
        .map_err(|e| format!("Temiz PNG yazilamadi: {e}"))?;

    Ok(out_buf.into_inner())
}

fn shape_bounds(shape: &RedactionShape, img_w: u32, img_h: u32) -> Option<(u32, u32, u32, u32)> {
    let (x0, y0, x1, y1) = match shape {
        RedactionShape::Rect(r) => {
            if r.width == 0 || r.height == 0 {
                return None;
            }
            (
                r.x,
                r.y,
                r.x.saturating_add(r.width),
                r.y.saturating_add(r.height),
            )
        }
        RedactionShape::Ellipse { cx, cy, rx, ry } => {
            if *rx <= 0.0 || *ry <= 0.0 {
                return None;
            }
            (
                (cx - rx).floor().max(0.0) as u32,
                (cy - ry).floor().max(0.0) as u32,
                (cx + rx).ceil().max(0.0) as u32,
                (cy + ry).ceil().max(0.0) as u32,
            )
        }
        RedactionShape::Lasso(pts) => {
            if pts.len() < 3 {
                return None;
            }
            let mut min_x = f32::INFINITY;
            let mut min_y = f32::INFINITY;
            let mut max_x = f32::NEG_INFINITY;
            let mut max_y = f32::NEG_INFINITY;
            for &(x, y) in pts {
                min_x = min_x.min(x);
                min_y = min_y.min(y);
                max_x = max_x.max(x);
                max_y = max_y.max(y);
            }
            (
                min_x.floor().max(0.0) as u32,
                min_y.floor().max(0.0) as u32,
                max_x.ceil().max(0.0) as u32,
                max_y.ceil().max(0.0) as u32,
            )
        }
    };

    let cx0 = x0.min(img_w);
    let cy0 = y0.min(img_h);
    let cx1 = x1.min(img_w);
    let cy1 = y1.min(img_h);
    if cx0 >= cx1 || cy0 >= cy1 {
        None
    } else {
        Some((cx0, cy0, cx1, cy1))
    }
}

fn point_in_shape(px: f32, py: f32, shape: &RedactionShape) -> bool {
    match shape {
        RedactionShape::Rect(r) => {
            px >= r.x as f32
                && px < r.x.saturating_add(r.width) as f32
                && py >= r.y as f32
                && py < r.y.saturating_add(r.height) as f32
        }
        RedactionShape::Ellipse { cx, cy, rx, ry } => {
            if *rx <= 0.0 || *ry <= 0.0 {
                return false;
            }
            let dx = (px - cx) / rx;
            let dy = (py - cy) / ry;
            dx * dx + dy * dy <= 1.0
        }
        RedactionShape::Lasso(pts) => {
            if pts.len() < 3 {
                return false;
            }
            let mut inside = false;
            let mut j = pts.len() - 1;
            for i in 0..pts.len() {
                let (xi, yi) = pts[i];
                let (xj, yj) = pts[j];
                let denom = yj - yi;
                if ((yi > py) != (yj > py)) && denom.abs() > 1e-6 {
                    let x_cross = (xj - xi) * (py - yi) / denom + xi;
                    if px < x_cross {
                        inside = !inside;
                    }
                }
                j = i;
            }
            inside
        }
    }
}

fn apply_shape_redaction(img: &mut RgbImage, shape: &RedactionShape, style: RedactionStyle) {
    let Some((x0, y0, x1, y1)) = shape_bounds(shape, img.width(), img.height()) else {
        return;
    };

    match style {
        RedactionStyle::Solid { r, g, b } => {
            let color = Rgb([r, g, b]);
            for y in y0..y1 {
                for x in x0..x1 {
                    if point_in_shape(x as f32, y as f32, shape) {
                        img.put_pixel(x, y, color);
                    }
                }
            }
        }
        RedactionStyle::SmartFill => {
            let bg = sample_border_color(img, x0, y0, x1, y1);
            for y in y0..y1 {
                for x in x0..x1 {
                    if point_in_shape(x as f32, y as f32, shape) {
                        img.put_pixel(x, y, bg);
                    }
                }
            }
        }
        RedactionStyle::Mosaic { block_size } => {
            let step = block_size.max(4);
            let mut y = y0;
            while y < y1 {
                let mut x = x0;
                while x < x1 {
                    let bx_end = (x + step).min(x1);
                    let by_end = (y + step).min(y1);
                    let avg = average_block_color(img, x, y, bx_end, by_end);
                    for py in y..by_end {
                        for px in x..bx_end {
                            if point_in_shape(px as f32, py as f32, shape) {
                                img.put_pixel(px, py, avg);
                            }
                        }
                    }
                    x += step;
                }
                y += step;
            }
        }
    }
}

fn apply_spotlight_redaction(
    img: &mut RgbImage,
    keep_shapes: &[RedactionShape],
    style: RedactionStyle,
) {
    let veil = match style {
        RedactionStyle::Solid { r, g, b } => Rgb([r, g, b]),
        _ => Rgb([15, 23, 42]),
    };

    let w = img.width();
    let h = img.height();
    for y in 0..h {
        for x in 0..w {
            let keep = keep_shapes
                .iter()
                .any(|s| point_in_shape(x as f32, y as f32, s));
            if !keep {
                img.put_pixel(x, y, veil);
            }
        }
    }
}

fn sample_border_color(img: &RgbImage, x0: u32, y0: u32, x1: u32, y1: u32) -> Rgb<u8> {
    let mut r_sum = 0u64;
    let mut g_sum = 0u64;
    let mut b_sum = 0u64;
    let mut count = 0u64;

    let top_y = y0.saturating_sub(1);
    let bot_y = y1.min(img.height().saturating_sub(1));

    for x in x0..x1 {
        for &y in &[top_y, bot_y] {
            let p = img.get_pixel(x, y);
            r_sum += p[0] as u64;
            g_sum += p[1] as u64;
            b_sum += p[2] as u64;
            count += 1;
        }
    }

    if count == 0 {
        return Rgb([20, 20, 24]);
    }
    Rgb([
        (r_sum / count) as u8,
        (g_sum / count) as u8,
        (b_sum / count) as u8,
    ])
}

fn average_block_color(img: &RgbImage, x0: u32, y0: u32, x1: u32, y1: u32) -> Rgb<u8> {
    let mut r_sum = 0u64;
    let mut g_sum = 0u64;
    let mut b_sum = 0u64;
    let mut count = 0u64;

    for y in y0..y1 {
        for x in x0..x1 {
            let p = img.get_pixel(x, y);
            r_sum += p[0] as u64;
            g_sum += p[1] as u64;
            b_sum += p[2] as u64;
            count += 1;
        }
    }

    if count == 0 {
        return Rgb([0, 0, 0]);
    }
    Rgb([
        (r_sum / count) as u8,
        (g_sum / count) as u8,
        (b_sum / count) as u8,
    ])
}

pub fn generate_demo_png() -> Result<Vec<u8>, String> {
    let mut img = RgbImage::from_pixel(800, 400, Rgb([245, 247, 250]));
    for y in 80..130 {
        for x in 60..540 {
            img.put_pixel(x, y, Rgb([30, 64, 175]));
        }
    }
    for y in 180..230 {
        for x in 60..420 {
            img.put_pixel(x, y, Rgb([185, 28, 28]));
        }
    }
    let mut buf = Cursor::new(Vec::new());
    DynamicImage::ImageRgb8(img)
        .write_to(&mut buf, ImageFormat::Png)
        .map_err(|e| format!("Demo PNG uretilemedi: {e}"))?;
    Ok(buf.into_inner())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_ellipse_and_lasso_redaction() {
        let demo = generate_demo_png().expect("demo png");
        let shapes = vec![
            RedactionShape::Ellipse {
                cx: 100.0,
                cy: 100.0,
                rx: 25.0,
                ry: 25.0,
            },
            RedactionShape::Lasso(vec![
                (200.0, 180.0),
                (260.0, 180.0),
                (260.0, 220.0),
                (200.0, 220.0),
            ]),
        ];
        let clean = redact_shapes_and_zeroize(
            SensitiveBytes::new(demo),
            &shapes,
            RedactionMode::HideSelected,
            RedactionStyle::Solid { r: 0, g: 0, b: 0 },
        )
        .expect("redacted");

        let img = image::load_from_memory(&clean).expect("reload").to_rgb8();
        assert_eq!(*img.get_pixel(100, 100), Rgb([0, 0, 0]));
        assert_eq!(*img.get_pixel(230, 200), Rgb([0, 0, 0]));
        assert_eq!(*img.get_pixel(10, 10), Rgb([245, 247, 250]));
    }

    #[test]
    fn test_spotlight_keep_only_selected() {
        let demo = generate_demo_png().expect("demo png");
        let shapes = vec![RedactionShape::Ellipse {
            cx: 100.0,
            cy: 100.0,
            rx: 20.0,
            ry: 20.0,
        }];
        let clean = redact_shapes_and_zeroize(
            SensitiveBytes::new(demo),
            &shapes,
            RedactionMode::KeepOnlySelected,
            RedactionStyle::Solid { r: 10, g: 10, b: 10 },
        )
        .expect("spotlight");

        let img = image::load_from_memory(&clean).expect("reload").to_rgb8();
        // Secili daire icindeki mavi piksel acik kalmali
        assert_eq!(*img.get_pixel(100, 100), Rgb([30, 64, 175]));
        // Disaridaki piksel kararmis olmali
        assert_eq!(*img.get_pixel(10, 10), Rgb([10, 10, 10]));
    }
}
