//! Scholar OS Browser Core Engine (Rust -> WebAssembly)
//!
//! Compile to browser WASM with:
//!   wasm-pack build --target web --release
//!
//! Provides fast, memory-safe primitives for:
//! - URL normalization & safe protocol enforcement
//! - Tracking parameter stripping (Privacy Shield)
//! - Fuzzy omnibox scoring across history, bookmarks, and open tabs
//! - HTML metadata/title sanitization helpers

use serde::{Deserialize, Serialize};
use url::Url;
use wasm_bindgen::prelude::*;

const TRACKING_PARAMS: &[&str] = &[
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_term",
    "utm_content",
    "utm_id",
    "fbclid",
    "gclid",
    "gclsrc",
    "dclid",
    "msclkid",
    "mc_cid",
    "mc_eid",
    "yclid",
    "igshid",
    "mkt_tok",
    "_hsenc",
    "_hsmi",
    "ref_src",
    "ref_url",
];

#[derive(Serialize, Deserialize)]
pub struct CleanUrlResult {
    pub url: String,
    pub stripped_count: usize,
    pub stripped_params: Vec<String>,
}

#[derive(Serialize, Deserialize)]
pub struct RankedEntry {
    pub id: String,
    pub title: String,
    pub url: String,
    pub score: i32,
}

#[derive(Deserialize)]
pub struct CandidateEntry {
    pub id: String,
    pub title: String,
    pub url: String,
    pub visits: Option<u32>,
    pub pinned: Option<bool>,
}

/// Validates and strips known ad/analytics tracking query parameters from an HTTP/HTTPS URL.
#[wasm_bindgen]
pub fn strip_tracking_params(raw_url: &str) -> Result<JsValue, JsValue> {
    let mut parsed = Url::parse(raw_url.trim())
        .map_err(|e| JsValue::from_str(&format!("Invalid URL: {}", e)))?;

    match parsed.scheme() {
        "http" | "https" => {}
        other => {
            return Err(JsValue::from_str(&format!(
                "Blocked unsupported scheme: {}",
                other
            )));
        }
    }

    let original_pairs: Vec<(String, String)> = parsed
        .query_pairs()
        .map(|(k, v)| (k.into_owned(), v.into_owned()))
        .collect();

    let mut kept = Vec::with_capacity(original_pairs.len());
    let mut stripped_params = Vec::new();

    for (k, v) in original_pairs {
        let lower = k.to_ascii_lowercase();
        let is_tracker = lower.starts_with("utm_") || TRACKING_PARAMS.contains(&lower.as_str());
        if is_tracker {
            stripped_params.push(k);
        } else {
            kept.push((k, v));
        }
    }

    if !stripped_params.is_empty() {
        if kept.is_empty() {
            parsed.set_query(None);
        } else {
            let mut qp = parsed.query_pairs_mut();
            qp.clear();
            for (k, v) in kept {
                qp.append_pair(&k, &v);
            }
        }
    }

    let result = CleanUrlResult {
        url: parsed.to_string(),
        stripped_count: stripped_params.len(),
        stripped_params,
    };

    serde_wasm_bindgen::to_value(&result).map_err(|e| JsValue::from_str(&e.to_string()))
}

/// Normalizes user omnibox input into either a full safe URL or a search query string.
#[wasm_bindgen]
pub fn normalize_omnibox_input(raw_input: &str) -> String {
    let trimmed = raw_input.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    if trimmed.starts_with("scholar://") {
        return trimmed.to_string();
    }
    if let Ok(parsed) = Url::parse(trimmed) {
        if parsed.scheme() == "http" || parsed.scheme() == "https" {
            return parsed.to_string();
        }
    }
    let looks_like_domain = !trimmed.contains(' ')
        && trimmed.contains('.')
        && !trimmed.starts_with('.')
        && !trimmed.ends_with('.');
    if looks_like_domain {
        let candidate = format!("https://{}", trimmed);
        if let Ok(parsed) = Url::parse(&candidate) {
            return parsed.to_string();
        }
    }
    format!("scholar://search?q={}", trimmed)
}

/// Extracts a clean display hostname (stripping leading `www.`).
#[wasm_bindgen]
pub fn display_hostname(raw_url: &str) -> String {
    Url::parse(raw_url.trim())
        .ok()
        .and_then(|u| u.host_str().map(|h| h.trim_start_matches("www.").to_string()))
        .unwrap_or_else(|| raw_url.to_string())
}

/// Fuzzy-scores candidate bookmarks, history items, and tabs for instant omnibox autocomplete.
#[wasm_bindgen]
pub fn rank_omnibox_candidates(query: &str, candidates_js: JsValue, limit: usize) -> Result<JsValue, JsValue> {
    let candidates: Vec<CandidateEntry> = serde_wasm_bindgen::from_value(candidates_js)
        .map_err(|e| JsValue::from_str(&e.to_string()))?;

    let q = query.trim().to_ascii_lowercase();
    let mut scored: Vec<RankedEntry> = Vec::new();

    for c in candidates {
        let title_l = c.title.to_ascii_lowercase();
        let url_l = c.url.to_ascii_lowercase();
        let mut score: i32 = 0;

        if q.is_empty() {
            score = (c.visits.unwrap_or(0) as i32).min(40) + if c.pinned.unwrap_or(false) { 25 } else { 0 };
        } else {
            if url_l == q || title_l == q {
                score += 140;
            }
            if title_l.starts_with(&q) {
                score += 90;
            } else if title_l.contains(&q) {
                score += 55;
            }
            if url_l.contains(&q) {
                score += 45;
            }
            // Token prefix scoring
            let mut token_hits = 0;
            let tokens: Vec<&str> = q.split_whitespace().collect();
            for tok in &tokens {
                if title_l.contains(tok) || url_l.contains(tok) {
                    token_hits += 1;
                }
            }
            if tokens.len() > 1 && token_hits == tokens.len() {
                score += 40;
            } else {
                score += token_hits as i32 * 10;
            }
            if score == 0 {
                continue;
            }
            score += (c.visits.unwrap_or(0) as i32).min(30);
            if c.pinned.unwrap_or(false) {
                score += 15;
            }
        }

        scored.push(RankedEntry {
            id: c.id,
            title: c.title,
            url: c.url,
            score,
        });
    }

    scored.sort_by(|a, b| b.score.cmp(&a.score).then_with(|| a.title.cmp(&b.title)));
    scored.truncate(limit.max(1).min(50));

    serde_wasm_bindgen::to_value(&scored).map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
pub fn engine_version() -> String {
    "scholar-browser-engine 0.1.0 (rust/wasm)".to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_hostname_strips_www() {
        assert_eq!(display_hostname("https://www.wikipedia.org/wiki/Rust"), "wikipedia.org");
    }

    #[test]
    fn test_normalize_domain() {
        assert_eq!(normalize_omnibox_input("arxiv.org"), "https://arxiv.org/");
        assert_eq!(normalize_omnibox_input("quantum physics"), "scholar://search?q=quantum physics");
    }
}
