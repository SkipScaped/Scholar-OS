# Scholar OS Browser Engine (Rust / WebAssembly)

This crate holds the memory-safe Rust core engine for **Scholar OS Browser**:

- **URL Normalization & Safe Protocol Guard** (`normalize_omnibox_input`, `display_hostname`)
- **Privacy Shield Tracker Stripper** (`strip_tracking_params` — removes `utm_*`, `fbclid`, `gclid`, `msclkid`, `mc_eid`, etc.)
- **Fuzzy Omnibox Ranking** (`rank_omnibox_candidates` across history, bookmarks, and open tabs)

## Compile to WebAssembly

Install Rust + `wasm-pack` locally (this hosted preview container does not ship `rustc`):

```bash
cd rust/scholar-browser-engine
wasm-pack build --target web --release --out-dir ../../public/wasm/scholar-browser-engine
```

At runtime, `src/utils/browserEngine.ts` automatically mirrors the exact same contract in pure TypeScript until the compiled `.wasm` artifact is present.
