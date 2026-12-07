//! TOML kural dosyasi yukleyici (`rules/default-patterns.toml`).

use serde::Deserialize;
use std::fs;
use std::path::Path;

#[derive(Debug, Clone, Default, Deserialize)]
pub struct RulesConfig {
    #[serde(default)]
    pub custom: CustomRules,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct CustomRules {
    #[serde(default)]
    pub banned_words: Vec<String>,
}

impl RulesConfig {
    pub fn from_toml_str(content: &str) -> Result<Self, String> {
        toml::from_str(content).map_err(|e| format!("TOML kural dosyasi okunamadi: {e}"))
    }

    pub fn from_file(path: &Path) -> Result<Self, String> {
        let content = fs::read_to_string(path)
            .map_err(|e| format!("Kural dosyasi acilamadi ({}): {e}", path.display()))?;
        Self::from_toml_str(&content)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_rules_toml() {
        let raw = r#"
            [custom]
            banned_words = ["AcmeCorp", "GizliMusteri"]
        "#;
        let cfg = RulesConfig::from_toml_str(raw).expect("valid toml");
        assert_eq!(cfg.custom.banned_words.len(), 2);
        assert_eq!(cfg.custom.banned_words[0], "AcmeCorp");
    }
}
