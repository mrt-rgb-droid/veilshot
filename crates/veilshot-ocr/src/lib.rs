//! Yerel Cevrimdisi OCR Motoru (`veilshot-ocr`)
//! Windows, macOS, Linux ve Android (Termux) uzerinde sifir gecici dosya ile calisir.

use std::collections::BTreeMap;
use std::io::Write;
use std::process::{Command, Stdio};
use veilshot_core::Rect;

#[derive(Debug, Clone)]
pub struct WordSpan {
    pub start_byte: usize,
    pub end_byte: usize,
    pub bounds: Rect,
}

#[derive(Debug, Clone)]
pub struct TextLine {
    pub text: String,
    pub bounds: Rect,
    pub words: Vec<WordSpan>,
}

impl TextLine {
    pub fn bounds_for_span(&self, start: usize, end: usize, padding: u32) -> Rect {
        let matching: Vec<&WordSpan> = self
            .words
            .iter()
            .filter(|w| w.end_byte > start && w.start_byte < end)
            .collect();

        let base = if matching.is_empty() {
            self.bounds
        } else {
            let min_x = matching.iter().map(|w| w.bounds.x).min().unwrap_or(0);
            let min_y = matching.iter().map(|w| w.bounds.y).min().unwrap_or(0);
            let max_r = matching
                .iter()
                .map(|w| w.bounds.x.saturating_add(w.bounds.width))
                .max()
                .unwrap_or(0);
            let max_b = matching
                .iter()
                .map(|w| w.bounds.y.saturating_add(w.bounds.height))
                .max()
                .unwrap_or(0);
            Rect {
                x: min_x,
                y: min_y,
                width: max_r.saturating_sub(min_x),
                height: max_b.saturating_sub(min_y),
            }
        };

        Rect {
            x: base.x.saturating_sub(padding),
            y: base.y.saturating_sub(padding),
            width: base.width.saturating_add(padding.saturating_mul(2)),
            height: base.height.saturating_add(padding.saturating_mul(2)),
        }
    }
}

pub trait OcrEngine {
    fn recognize(&self, image_bytes: &[u8]) -> Result<Vec<TextLine>, String>;
}

pub struct TesseractOcrEngine {
    pub languages: String,
}

impl Default for TesseractOcrEngine {
    fn default() -> Self {
        Self {
            languages: "tur+eng".to_string(),
        }
    }
}

impl TesseractOcrEngine {
    pub fn new(languages: impl Into<String>) -> Self {
        Self {
            languages: languages.into(),
        }
    }

    fn run_tesseract(image_bytes: &[u8], lang: &str) -> Result<String, String> {
        let mut child = Command::new("tesseract")
            .args(["stdin", "stdout", "-l", lang, "--psm", "6", "tsv"])
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|e| {
                format!(
                    "tesseract bulunamadi ({e}). Termux'ta kurmak icin: pkg install tesseract"
                )
            })?;

        if let Some(mut stdin) = child.stdin.take() {
            stdin
                .write_all(image_bytes)
                .map_err(|e| format!("Goruntu tesseract'a aktarilamadi: {e}"))?;
        }

        let output = child
            .wait_with_output()
            .map_err(|e| format!("tesseract calisma hatasi: {e}"))?;

        if !output.status.success() {
            let err_msg = String::from_utf8_lossy(&output.stderr);
            return Err(format!("tesseract hata dondurdu ({lang}): {err_msg}"));
        }

        Ok(String::from_utf8_lossy(&output.stdout).into_owned())
    }
}

impl OcrEngine for TesseractOcrEngine {
    fn recognize(&self, image_bytes: &[u8]) -> Result<Vec<TextLine>, String> {
        let tsv = match Self::run_tesseract(image_bytes, &self.languages) {
            Ok(out) => out,
            Err(_) if self.languages != "eng" => Self::run_tesseract(image_bytes, "eng")?,
            Err(e) => return Err(e),
        };

        Ok(parse_tesseract_tsv(&tsv))
    }
}

pub fn parse_tesseract_tsv(tsv: &str) -> Vec<TextLine> {
    type LineKey = (u32, u32, u32, u32);
    let mut grouped: BTreeMap<LineKey, Vec<(String, Rect)>> = BTreeMap::new();

    for line in tsv.lines().skip(1) {
        let cols: Vec<&str> = line.split('\t').collect();
        if cols.len() < 12 || cols[0] != "5" {
            continue;
        }
        let word_text = cols[11].trim();
        if word_text.is_empty() {
            continue;
        }

        let page: u32 = cols[1].parse().unwrap_or(0);
        let block: u32 = cols[2].parse().unwrap_or(0);
        let par: u32 = cols[3].parse().unwrap_or(0);
        let line_no: u32 = cols[4].parse().unwrap_or(0);

        let x: u32 = cols[6].parse().unwrap_or(0);
        let y: u32 = cols[7].parse().unwrap_or(0);
        let width: u32 = cols[8].parse().unwrap_or(0);
        let height: u32 = cols[9].parse().unwrap_or(0);

        if width == 0 || height == 0 {
            continue;
        }

        grouped
            .entry((page, block, par, line_no))
            .or_default()
            .push((
                word_text.to_string(),
                Rect {
                    x,
                    y,
                    width,
                    height,
                },
            ));
    }

    let mut lines = Vec::new();
    for (_key, items) in grouped {
        let mut joined = String::new();
        let mut word_spans = Vec::new();
        let mut min_x = u32::MAX;
        let mut min_y = u32::MAX;
        let mut max_r = 0u32;
        let mut max_b = 0u32;

        for (idx, (word, rect)) in items.into_iter().enumerate() {
            if idx > 0 {
                joined.push(' ');
            }
            let start_byte = joined.len();
            joined.push_str(&word);
            let end_byte = joined.len();

            min_x = min_x.min(rect.x);
            min_y = min_y.min(rect.y);
            max_r = max_r.max(rect.x.saturating_add(rect.width));
            max_b = max_b.max(rect.y.saturating_add(rect.height));

            word_spans.push(WordSpan {
                start_byte,
                end_byte,
                bounds: rect,
            });
        }

        if !joined.is_empty() && min_x != u32::MAX {
            lines.push(TextLine {
                text: joined,
                bounds: Rect {
                    x: min_x,
                    y: min_y,
                    width: max_r.saturating_sub(min_x),
                    height: max_b.saturating_sub(min_y),
                },
                words: word_spans,
            });
        }
    }

    lines
}

pub struct DemoOcrEngine;

impl OcrEngine for DemoOcrEngine {
    fn recognize(&self, _image_bytes: &[u8]) -> Result<Vec<TextLine>, String> {
        let iban_rect = Rect {
            x: 60,
            y: 80,
            width: 480,
            height: 50,
        };
        let mail_rect = Rect {
            x: 60,
            y: 180,
            width: 360,
            height: 50,
        };
        let iban_text = "TR33 0006 1005 1978 6457 8413 26".to_string();
        let mail_text = "gizli@ornek.com".to_string();

        Ok(vec![
            TextLine {
                words: vec![WordSpan {
                    start_byte: 0,
                    end_byte: iban_text.len(),
                    bounds: iban_rect,
                }],
                text: iban_text,
                bounds: iban_rect,
            },
            TextLine {
                words: vec![WordSpan {
                    start_byte: 0,
                    end_byte: mail_text.len(),
                    bounds: mail_rect,
                }],
                text: mail_text,
                bounds: mail_rect,
            },
        ])
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_tesseract_tsv_groups_iban_line_and_span() {
        let sample_tsv = concat!(
            "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext\n",
            "5\t1\t1\t1\t1\t1\t10\t50\t40\t20\t95\tIBAN:\n",
            "5\t1\t1\t1\t1\t2\t60\t50\t50\t20\t95\tTR33\n",
            "5\t1\t1\t1\t1\t3\t120\t50\t50\t20\t95\t0006\n",
            "5\t1\t1\t1\t1\t4\t180\t50\t50\t20\t95\t1005\n"
        );

        let lines = parse_tesseract_tsv(sample_tsv);
        assert_eq!(lines.len(), 1);
        assert_eq!(lines[0].text, "IBAN: TR33 0006 1005");

        let span_start = "IBAN: ".len();
        let span_end = lines[0].text.len();
        let rect = lines[0].bounds_for_span(span_start, span_end, 4);
        assert_eq!(rect.x, 56);
        assert_eq!(rect.y, 46);
        assert_eq!(rect.width, 178);
        assert_eq!(rect.height, 28);
    }
}
