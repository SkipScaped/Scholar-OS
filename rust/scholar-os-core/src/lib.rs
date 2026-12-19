//! Scholar OS Core (Rust -> WebAssembly / Native Linux desktop)
//!
//! Compile for the browser:
//!   wasm-pack build --target web --release --out-dir ../../public/wasm/scholar-os-core
//!
//! Or run natively on Linux with Wine/Proton installed to launch real PE32/PE32+ .exe binaries.

use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

#[derive(Serialize, Deserialize)]
pub struct PeInfo {
    pub is_valid_pe: bool,
    pub format: String,
    pub architecture: String,
    pub subsystem: String,
    pub sections: Vec<String>,
    pub timestamp_unix: u32,
}

fn read_u16_le(bytes: &[u8], off: usize) -> Option<u16> {
    let slice = bytes.get(off..off + 2)?;
    Some(u16::from_le_bytes([slice[0], slice[1]]))
}

fn read_u32_le(bytes: &[u8], off: usize) -> Option<u32> {
    let slice = bytes.get(off..off + 4)?;
    Some(u32::from_le_bytes([slice[0], slice[1], slice[2], slice[3]]))
}

/// Safely parses Windows PE32 / PE32+ executable headers without executing code.
#[wasm_bindgen]
pub fn inspect_pe_header(bytes: &[u8]) -> Result<JsValue, JsValue> {
    if bytes.len() < 64 || bytes[0] != b'M' || bytes[1] != b'Z' {
        let out = PeInfo {
            is_valid_pe: false,
            format: "Not a PE binary".into(),
            architecture: "Unknown".into(),
            subsystem: "Unknown".into(),
            sections: vec![],
            timestamp_unix: 0,
        };
        return serde_wasm_bindgen::to_value(&out).map_err(|e| JsValue::from_str(&e.to_string()));
    }

    let pe_off = match read_u32_le(bytes, 0x3C) {
        Some(v) => v as usize,
        None => return Err(JsValue::from_str("Truncated DOS header")),
    };

    if bytes.get(pe_off..pe_off + 4) != Some(b"PE\0\0") {
        let out = PeInfo {
            is_valid_pe: false,
            format: "DOS MZ (no PE signature)".into(),
            architecture: "16-bit x86".into(),
            subsystem: "DOS".into(),
            sections: vec![],
            timestamp_unix: 0,
        };
        return serde_wasm_bindgen::to_value(&out).map_err(|e| JsValue::from_str(&e.to_string()));
    }

    let coff_off = pe_off + 4;
    let machine = read_u16_le(bytes, coff_off).unwrap_or(0);
    let num_sections = read_u16_le(bytes, coff_off + 2).unwrap_or(0) as usize;
    let timestamp_unix = read_u32_le(bytes, coff_off + 4).unwrap_or(0);
    let opt_size = read_u16_le(bytes, coff_off + 16).unwrap_or(0) as usize;

    let opt_off = coff_off + 20;
    let opt_magic = read_u16_le(bytes, opt_off).unwrap_or(0);
    let format = match opt_magic {
        0x10B => "PE32 (32-bit Windows)",
        0x20B => "PE32+ (64-bit Windows)",
        _ => "PE (Unknown optional header)",
    }
    .to_string();

    let architecture = match machine {
        0x014C => "x86 (i386)",
        0x8664 => "x86-64 (AMD64)",
        0xAA64 => "ARM64 (AArch64)",
        0x01C0 | 0x01C4 => "ARM",
        _ => "Unknown",
    }
    .to_string();

    let sub_raw = read_u16_le(bytes, opt_off + 68).unwrap_or(0);
    let subsystem = match sub_raw {
        2 => "Windows GUI",
        3 => "Windows Console (CLI)",
        10 => "EFI Application",
        _ => "Other",
    }
    .to_string();

    let mut sections = Vec::new();
    let sec_table = opt_off + opt_size;
    for i in 0..num_sections.min(16) {
        let entry = sec_table + i * 40;
        if let Some(name_bytes) = bytes.get(entry..entry + 8) {
            let name = String::from_utf8_lossy(name_bytes)
                .trim_end_matches('\0')
                .to_string();
            if !name.is_empty() {
                sections.push(name);
            }
        }
    }

    let out = PeInfo {
        is_valid_pe: true,
        format,
        architecture,
        subsystem,
        sections,
        timestamp_unix,
    };
    serde_wasm_bindgen::to_value(&out).map_err(|e| JsValue::from_str(&e.to_string()))
}

/// Normalizes a Linux POSIX path cleanly, eliminating traversal escapes.
#[wasm_bindgen]
pub fn normalize_posix_path(cwd: &str, target: &str) -> String {
    let base = if target.starts_with('/') {
        target.to_string()
    } else if cwd.is_empty() {
        format!("/{}", target)
    } else {
        format!("{}/{}", cwd.trim_end_matches('/'), target)
    };
    let mut stack: Vec<&str> = Vec::new();
    for seg in base.split('/') {
        if seg.is_empty() || seg == "." {
            continue;
        }
        if seg == ".." {
            stack.pop();
        } else {
            stack.push(seg);
        }
    }
    if stack.is_empty() {
        "/".to_string()
    } else {
        format!("/{}", stack.join("/"))
    }
}

#[wasm_bindgen]
pub fn os_core_version() -> String {
    "scholar-os-core 0.1.0 (linux-posix/rust-wasm)".to_string()
}
