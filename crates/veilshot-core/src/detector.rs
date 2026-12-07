//! Yuksek guvenlikli, OCR-hata toleransli hassas veri algilama motoru.
//! - Tum Regex desenleri `OnceLock` ile yalnizca bir kez derlenir.
//! - Algilanan hassas metinler `ZeroizeOnDrop` ile RAM'den otomatik silinir.
//! - Fail-Closed guvenlik + istege bagli Para Tutari / Bakiye gizleyici.

use crate::validators::{
    is_valid_iban, is_valid_luhn, is_valid_tckn, normalize_ocr_digits, normalize_ocr_iban,
};
use regex::{Regex, RegexBuilder};
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;
use zeroize::{Zeroize, ZeroizeOnDrop};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Profile {
    Daily,
    Developer,
    MaxPrivacy,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Category {
    Iban,
    CreditCard,
    Tckn,
    Email,
    Phone,
    CurrencyAmount,
    ApiKey,
    JwtToken,
    IpAddress,
    LocalPath,
    CustomKeyword,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Confidence {
    High,
    Suspected,
}

#[derive(Debug, Clone, Serialize, Zeroize, ZeroizeOnDrop)]
pub struct Finding {
    #[zeroize(skip)]
    pub category: Category,
    #[zeroize(skip)]
    pub confidence: Confidence,
    pub matched_text: String,
    pub start: usize,
    pub end: usize,
}

impl Finding {
    /// Bosluklari temizler ve Turkce UTF-8 karakterlerde guvenli maskeli ozet uretir.
    pub fn masked_preview(&self) -> String {
        let chars: Vec<char> = self
            .matched_text
            .chars()
            .filter(|c| !c.is_whitespace())
            .collect();
        let len = chars.len();
        if len <= 4 {
            return "*".repeat(len.max(4));
        }
        if len <= 8 {
            let head: String = chars[..2].iter().collect();
            let tail: String = chars[len - 2..].iter().collect();
            return format!("{head}****{tail}");
        }
        let head: String = chars[..4].iter().collect();
        let tail: String = chars[len - 4..].iter().collect();
        format!("{head}****{tail}")
    }
}

struct CompiledPatterns {
    iban: Regex,
    card: Regex,
    tckn: Regex,
    tckn_context: Regex,
    email: Regex,
    phone: Regex,
    currency: Regex,
    api_key: Regex,
    jwt: Regex,
    ip: Regex,
    local_path: Regex,
}

fn patterns() -> &'static CompiledPatterns {
    static PATTERNS: OnceLock<CompiledPatterns> = OnceLock::new();
    PATTERNS.get_or_init(|| CompiledPatterns {
        iban: Regex::new(
            r"\b[A-Z]{2}[0-9OolISBZ]{2}(?:[ \-]?[A-Z0-9ol]{4}){3,7}(?:[ \-]?[A-Z0-9ol]{1,4})?\b",
        )
        .expect("valid iban regex"),
        card: Regex::new(r"\b(?:[0-9OolI][ \-]?){13,19}\b").expect("valid card regex"),
        tckn: Regex::new(r"\b[1-9]\d{10}\b").expect("valid tckn regex"),
        tckn_context: Regex::new(
            r"(?i)\b(?:t\.?c\.?k?n?|kimlik(?:\s*no)?)\s*[:\-]?\s*([0-9OolISBZ]{11})\b",
        )
        .expect("valid tckn context regex"),
        email: Regex::new(r"\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b")
            .expect("valid email regex"),
        phone: Regex::new(
            r"(?:\+\d{1,3}[ \-]?)?(?:\(?0?\d{3}\)?[ \-]?\d{3}[ \-]?\d{2}[ \-]?\d{2})\b",
        )
        .expect("valid phone regex"),
        currency: Regex::new(
            r"(?:[₺$€£]\s*\d[\d.,]*|\b\d[\d.,]*\s*(?:TL|TRY|USD|EUR|GBP|₺|\$|€|£)\b)",
        )
        .expect("valid currency regex"),
        api_key: Regex::new(
            r"\b(?:sk-[A-Za-z0-9_\-]{20,}|ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16})\b",
        )
        .expect("valid api regex"),
        jwt: Regex::new(r"\beyJ[A-Za-z0-9_\-]+\.eyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\b")
            .expect("valid jwt regex"),
        ip: Regex::new(
            r"\b(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\b",
        )
        .expect("valid ip regex"),
        local_path: Regex::new(r"(?:C:\\Users\\[^\s]+|/home/[^\s]+|/Users/[^\s]+)")
            .expect("valid path regex"),
    })
}

pub struct Detector {
    profile: Profile,
    strict_only: bool,
    hide_amounts: bool,
    custom_regexes: Vec<Regex>,
}

impl Detector {
    pub fn new(profile: Profile) -> Self {
        Self {
            profile,
            strict_only: false,
            hide_amounts: matches!(profile, Profile::MaxPrivacy),
            custom_regexes: Vec::new(),
        }
    }

    pub fn with_strict_only(mut self, strict: bool) -> Self {
        self.strict_only = strict;
        self
    }

    /// Para tutarlarini / hesap bakiyelerini (TL, ₺, $, €) gizleme anahtari.
    pub fn with_hide_amounts(mut self, hide: bool) -> Self {
        self.hide_amounts = hide;
        self
    }

    pub fn with_custom_words(mut self, words: Vec<String>) -> Self {
        self.custom_regexes = words
            .into_iter()
            .filter(|w| !w.trim().is_empty())
            .filter_map(|w| {
                RegexBuilder::new(&regex::escape(w.trim()))
                    .case_insensitive(true)
                    .build()
                    .ok()
            })
            .collect();
        self
    }

    pub fn scan(&self, text: &str) -> Vec<Finding> {
        let p = patterns();
        let mut findings = Vec::new();

        // 1. IBAN
        for m in p.iban.find_iter(text) {
            let raw = m.as_str();
            let normalized = normalize_ocr_iban(raw);
            let digit_count = normalized.chars().filter(|c| c.is_ascii_digit()).count();
            if digit_count < 8 {
                continue;
            }

            if is_valid_iban(raw) || is_valid_iban(&normalized) {
                findings.push(Finding {
                    category: Category::Iban,
                    confidence: Confidence::High,
                    matched_text: raw.to_string(),
                    start: m.start(),
                    end: m.end(),
                });
            } else if !self.strict_only && normalized.len() >= 15 && digit_count >= 12 {
                findings.push(Finding {
                    category: Category::Iban,
                    confidence: Confidence::Suspected,
                    matched_text: raw.to_string(),
                    start: m.start(),
                    end: m.end(),
                });
            }
        }

        // 2. Kredi / Banka Karti
        for m in p.card.find_iter(text) {
            let raw = m.as_str();
            let raw_digit_count = raw.chars().filter(|c| c.is_ascii_digit()).count();
            if raw_digit_count < 10 {
                continue;
            }
            let norm_digits = normalize_ocr_digits(raw);

            if is_valid_luhn(raw) || is_valid_luhn(&norm_digits) {
                findings.push(Finding {
                    category: Category::CreditCard,
                    confidence: Confidence::High,
                    matched_text: raw.to_string(),
                    start: m.start(),
                    end: m.end(),
                });
            } else if !self.strict_only
                && (norm_digits.len() == 16
                    || (raw.contains(' ') || raw.contains('-'))
                        && (13..=19).contains(&norm_digits.len()))
            {
                findings.push(Finding {
                    category: Category::CreditCard,
                    confidence: Confidence::Suspected,
                    matched_text: raw.to_string(),
                    start: m.start(),
                    end: m.end(),
                });
            }
        }

        // 3. TCKN
        for m in p.tckn.find_iter(text) {
            if is_valid_tckn(m.as_str()) {
                findings.push(Finding {
                    category: Category::Tckn,
                    confidence: Confidence::High,
                    matched_text: m.as_str().to_string(),
                    start: m.start(),
                    end: m.end(),
                });
            }
        }

        for caps in p.tckn_context.captures_iter(text) {
            if let Some(num_match) = caps.get(1) {
                let already_found = findings
                    .iter()
                    .any(|f| f.category == Category::Tckn && f.start == num_match.start());
                if already_found {
                    continue;
                }
                let norm = normalize_ocr_digits(num_match.as_str());
                if is_valid_tckn(&norm) {
                    findings.push(Finding {
                        category: Category::Tckn,
                        confidence: Confidence::High,
                        matched_text: num_match.as_str().to_string(),
                        start: num_match.start(),
                        end: num_match.end(),
                    });
                } else if !self.strict_only {
                    findings.push(Finding {
                        category: Category::Tckn,
                        confidence: Confidence::Suspected,
                        matched_text: num_match.as_str().to_string(),
                        start: num_match.start(),
                        end: num_match.end(),
                    });
                }
            }
        }

        // 4. E-posta
        for m in p.email.find_iter(text) {
            findings.push(Finding {
                category: Category::Email,
                confidence: Confidence::High,
                matched_text: m.as_str().to_string(),
                start: m.start(),
                end: m.end(),
            });
        }

        // 5. Telefon
        for m in p.phone.find_iter(text) {
            findings.push(Finding {
                category: Category::Phone,
                confidence: Confidence::High,
                matched_text: m.as_str().to_string(),
                start: m.start(),
                end: m.end(),
            });
        }

        // 6. Para Tutari / Bakiye (istege bagli veya Maksimum Gizlilikte acik)
        if self.hide_amounts {
            for m in p.currency.find_iter(text) {
                findings.push(Finding {
                    category: Category::CurrencyAmount,
                    confidence: Confidence::High,
                    matched_text: m.as_str().to_string(),
                    start: m.start(),
                    end: m.end(),
                });
            }
        }

        // 7. Gelistirici Sirlari
        if matches!(self.profile, Profile::Developer | Profile::MaxPrivacy) {
            for m in p.api_key.find_iter(text) {
                findings.push(Finding {
                    category: Category::ApiKey,
                    confidence: Confidence::High,
                    matched_text: m.as_str().to_string(),
                    start: m.start(),
                    end: m.end(),
                });
            }

            for m in p.jwt.find_iter(text) {
                findings.push(Finding {
                    category: Category::JwtToken,
                    confidence: Confidence::High,
                    matched_text: m.as_str().to_string(),
                    start: m.start(),
                    end: m.end(),
                });
            }

            for m in p.ip.find_iter(text) {
                findings.push(Finding {
                    category: Category::IpAddress,
                    confidence: Confidence::High,
                    matched_text: m.as_str().to_string(),
                    start: m.start(),
                    end: m.end(),
                });
            }

            for m in p.local_path.find_iter(text) {
                findings.push(Finding {
                    category: Category::LocalPath,
                    confidence: Confidence::High,
                    matched_text: m.as_str().to_string(),
                    start: m.start(),
                    end: m.end(),
                });
            }
        }

        // 8. Ozel Yasakli Kelimeler
        for re in &self.custom_regexes {
            for m in re.find_iter(text) {
                findings.push(Finding {
                    category: Category::CustomKeyword,
                    confidence: Confidence::High,
                    matched_text: m.as_str().to_string(),
                    start: m.start(),
                    end: m.end(),
                });
            }
        }

        findings
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_scan_daily_and_masked_preview() {
        let detector = Detector::new(Profile::Daily);
        let sample =
            "IBAN: TR33 0006 1005 1978 6457 8413 26, Mail: test@example.com, TCKN: 10000000146";
        let results = detector.scan(sample);

        let iban = results
            .iter()
            .find(|f| f.category == Category::Iban)
            .expect("iban found");
        assert_eq!(iban.confidence, Confidence::High);
        assert_eq!(iban.masked_preview(), "TR33****1326");
        assert!(results.iter().any(|f| f.category == Category::Email));
        assert!(results.iter().any(|f| f.category == Category::Tckn));
    }

    #[test]
    fn test_currency_amount_redaction() {
        let detector = Detector::new(Profile::Daily).with_hide_amounts(true);
        let sample = "Bakiye: 12.450,00 TL | Dolar: $1,250.50 | Euro: €499,99 | ₺8.500";
        let results = detector.scan(sample);
        let count = results
            .iter()
            .filter(|f| f.category == Category::CurrencyAmount)
            .count();
        assert_eq!(count, 4);
    }

    #[test]
    fn test_ocr_typo_and_broken_sensitive_data_still_caught() {
        let detector = Detector::new(Profile::Daily);

        let ocr_iban = detector.scan("Hesap: TR33 OOO6 l005 1978 6457 8413 26");
        assert!(ocr_iban
            .iter()
            .any(|f| f.category == Category::Iban && f.confidence == Confidence::High));

        let typo_iban = detector.scan("Hesap: TR99 0006 1005 1978 6457 8413 26");
        assert!(typo_iban
            .iter()
            .any(|f| f.category == Category::Iban && f.confidence == Confidence::Suspected));

        let typo_card = detector.scan("Kart: 4532-0151-1283-0367");
        assert!(typo_card
            .iter()
            .any(|f| f.category == Category::CreditCard && f.confidence == Confidence::Suspected));

        let typo_tckn = detector.scan("TC Kimlik: 10000000145");
        assert!(typo_tckn
            .iter()
            .any(|f| f.category == Category::Tckn && f.confidence == Confidence::Suspected));
    }

    #[test]
    fn test_turkish_unicode_custom_word() {
        let detector = Detector::new(Profile::Daily)
            .with_custom_words(vec!["İstanbulŞirket".to_string()]);
        let sample = "Müşteri adı: İstanbulŞirket LTD";
        let results = detector.scan(sample);
        assert_eq!(results.len(), 1);
        assert_eq!(results[0].category, Category::CustomKeyword);
        assert_eq!(results[0].masked_preview(), "İsta****rket");
    }

    #[test]
    fn test_scan_developer_secrets() {
        let detector = Detector::new(Profile::Developer);
        let sample = "AWS=AKIAIOSFODNN7EXAMPLE path=/home/ahmet/proje ip=192.168.1.42";
        let results = detector.scan(sample);

        assert!(results.iter().any(|f| f.category == Category::ApiKey));
        assert!(results.iter().any(|f| f.category == Category::LocalPath));
        assert!(results.iter().any(|f| f.category == Category::IpAddress));
    }
}
