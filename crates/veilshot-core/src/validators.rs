//! Algoritmik dogrulayicilar ve OCR hata duzeltme yardimcilari:
//! IBAN (Mod-97), Kredi Karti (Luhn) ve TCKN.

/// OCR'in sik karistirdigi harfleri rakama cevirir (O->0, I/l/|->1, S->5, B->8, Z->2).
pub fn normalize_ocr_digits(input: &str) -> String {
    input
        .chars()
        .filter_map(|c| match c {
            '0'..='9' => Some(c),
            'O' | 'o' => Some('0'),
            'I' | 'l' | '|' => Some('1'),
            'Z' | 'z' => Some('2'),
            'S' | 's' => Some('5'),
            'B' => Some('8'),
            _ => None,
        })
        .collect()
}

/// IBAN icin ilk 2 harf (ulke kodu) haricindeki kisimda OCR rakam hatalarini duzeltir.
pub fn normalize_ocr_iban(input: &str) -> String {
    let raw: String = input
        .chars()
        .filter(|c| !c.is_whitespace() && *c != '-')
        .collect();
    let chars: Vec<char> = raw.chars().collect();
    if chars.len() < 4 {
        return raw.to_ascii_uppercase();
    }

    let mut out = String::with_capacity(chars.len());
    out.push(chars[0].to_ascii_uppercase());
    out.push(chars[1].to_ascii_uppercase());

    for &c in &chars[2..4] {
        out.push(match c {
            'O' | 'o' => '0',
            'I' | 'l' | '|' => '1',
            'S' | 's' => '5',
            'B' => '8',
            'Z' | 'z' => '2',
            other => other.to_ascii_uppercase(),
        });
    }

    for &c in &chars[4..] {
        out.push(match c {
            'O' | 'o' => '0',
            'I' | 'l' | '|' => '1',
            other => other.to_ascii_uppercase(),
        });
    }
    out
}

/// T.C. Kimlik Numarasi (11 hane + 10. ve 11. hane algoritmik kontrolu).
pub fn is_valid_tckn(input: &str) -> bool {
    let digits: Vec<i32> = input
        .chars()
        .filter(|c| c.is_ascii_digit())
        .map(|c| (c as u8 - b'0') as i32)
        .collect();

    if digits.len() != 11 || digits[0] == 0 {
        return false;
    }

    let odd_sum = digits[0] + digits[2] + digits[4] + digits[6] + digits[8];
    let even_sum = digits[1] + digits[3] + digits[5] + digits[7];

    let d10 = (odd_sum * 7 - even_sum).rem_euclid(10);
    let d11 = digits[0..10].iter().sum::<i32>().rem_euclid(10);

    digits[9] == d10 && digits[10] == d11
}

/// Kredi / banka karti numarasi icin Luhn kontrol algoritmasi (13-19 hane).
pub fn is_valid_luhn(input: &str) -> bool {
    let digits: Vec<u32> = input
        .chars()
        .filter(|c| c.is_ascii_digit())
        .map(|c| (c as u8 - b'0') as u32)
        .collect();

    if !(13..=19).contains(&digits.len()) {
        return false;
    }

    let mut sum = 0u32;
    for (idx, &digit) in digits.iter().rev().enumerate() {
        let mut val = digit;
        if idx % 2 == 1 {
            val *= 2;
            if val > 9 {
                val -= 9;
            }
        }
        sum += val;
    }

    sum % 10 == 0
}

/// Uluslararasi IBAN numarasi icin ISO 13616 Mod-97 dogrulamasi.
pub fn is_valid_iban(input: &str) -> bool {
    let cleaned: String = input
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .map(|c| c.to_ascii_uppercase())
        .collect();

    if !(15..=34).contains(&cleaned.len()) {
        return false;
    }

    let bytes = cleaned.as_bytes();
    if !bytes[0].is_ascii_uppercase()
        || !bytes[1].is_ascii_uppercase()
        || !bytes[2].is_ascii_digit()
        || !bytes[3].is_ascii_digit()
    {
        return false;
    }

    let rearranged = format!("{}{}", &cleaned[4..], &cleaned[..4]);
    let mut rem: u32 = 0;

    for ch in rearranged.chars() {
        if ch.is_ascii_digit() {
            rem = (rem * 10 + (ch as u32 - '0' as u32)) % 97;
        } else if ch.is_ascii_uppercase() {
            let val = (ch as u32 - 'A' as u32) + 10;
            rem = (rem * 100 + val) % 97;
        } else {
            return false;
        }
    }

    rem == 1
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_valid_and_invalid_iban() {
        assert!(is_valid_iban("TR33 0006 1005 1978 6457 8413 26"));
        assert!(!is_valid_iban("TR00 0006 1005 1978 6457 8413 26"));
    }

    #[test]
    fn test_ocr_normalized_iban() {
        let ocr_garbled = "TR33 OOO6 l005 1978 6457 8413 26";
        let fixed = normalize_ocr_iban(ocr_garbled);
        assert!(is_valid_iban(&fixed));
    }

    #[test]
    fn test_valid_and_invalid_luhn() {
        assert!(is_valid_luhn("4532-0151-1283-0366"));
        assert!(!is_valid_luhn("4532-0151-1283-0367"));
    }

    #[test]
    fn test_valid_and_invalid_tckn() {
        assert!(is_valid_tckn("10000000146"));
        assert!(!is_valid_tckn("10000000145"));
        assert!(!is_valid_tckn("01234567890"));
    }
}
