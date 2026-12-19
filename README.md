# Scholar OS (`O Level Scholar OS`)

An offline-first desktop study workspace built for **all boards, curricula, and universities worldwide** — combining cloud & on-device AI, a tabbed code IDE & integrated terminal, an in-OS browser with vertical tabs & downloads vault, universal offline document viewing, and interactive 2D/3D STEM labs inside a single browser OS shell.

Created by **Muhammad Aaliyan Adnan**.

---

## Key Features

### AI & Models
- **Multi-provider Cloud AI (server-proxied):** Gemini (including Gemini Helium & Gemini 4 Hydrogen via the Interactions API), Claude, Groq, OpenRouter, and OpenAI-compatible HTTPS endpoints.
- **Offline On-Device AI:** Runs quantized weights locally via WebGPU or CPU (WASM) with persistent, version-independent browser cache storage (`Qwen2.5-0.5B-Instruct`, `Florence-2-base-ft` OCR, `Florence-2-base` vision).
- **Custom Local PyTorch Server (optional):** Connect your own local inference endpoint via `ml/local_inference_server.py`.

### Scholar Code & Terminal
- **Tabbed IDE** supporting **Quanta (`.qnt`)**, **ScholarScript (`.ss`)**, **Rust (`.rs`)**, **Shell (`.sh`)**, and general code/markdown/JSON files with syntax highlighting and quick Rust delimiter checking.
- **Integrated Linux-Compat & Rust Terminal** with POSIX-style commands (`uname -a`, `whoami`, `hostname`, `env`, `df`, `mkdir`, `cp`, `mv`, `grep`, `head`, `tail`, `wc`, `find`), `downloads`, `wget`/`curl` (routed into OS `/Downloads`), `cargo new`/`cargo check`, `rustc`, `exe`/`wine`, `code <file>`, and `vscode`.
- **`.exe` (PE32 / PE32+) Header Inspector:** Read-only binary header parser displaying format, architecture, GUI/CLI subsystem, section names, and a copyable `wine` launch command (never executes untrusted binaries in the browser).
- **VS Code Web Launcher:** Quick drawer linking to `vscode.dev` / `github.dev` (Microsoft blocks embedding `vscode.dev` in iframes).

### Scholar Browser & In-OS Downloads Vault
- **Vertical & Horizontal Tabs**, pinning, tab filtering, persistent tab sessions, date-grouped history, bookmarks, and fuzzy omnibox autocomplete.
- **Privacy Shield:** Strips common tracking query parameters (`utm_*`, `fbclid`, `gclid`, `msclkid`, etc.) before navigation.
- **Structured Reader View:** Clean article extraction with theme controls, font switching, in-page find, and one-click AI Digest / Save to Finder.
- **Google & Microsoft Sign-In** via Firebase Authentication.
- **In-OS Downloads Vault (`/Downloads`):** Browser downloads (via the **Download** button or direct downloadable links) and terminal `wget`/`curl` calls route through `/api/browser/download` with SHA-256 checksums and stay inside Scholar OS IndexedDB storage — visible in **Finder**, **Scholar Browser** (**Files** tab), and **Scholar Code**.

### STEM Labs, Study Tools & Universal Finder
- **3D Lab Studio** (Three.js PBR lighting, presets, dust motes, bloom) and **2D Motion Lab** (kinematics, optics, Snell's law, vector fields, keyframed timeline).
- **Graphing Calculator**, **STEM Tools**, **STEM Shorts**, **Scholar Arcade**, and **Scholar App Store** (`.ss` mini-apps).
- **Notes Vault**, **Workbook / Mistake Log**, **Study-Maxer** (spaced repetition / focus), **Compass**, **Health**, **Google Maps**, and **Scholar Hub**.
- **Universal Offline Finder** previewing PDF, DOCX, PPTX, XLSX, CSV, JSON, code, images, audio, video, and ZIP archives directly in local IndexedDB storage.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS v4, GSAP, Motion, Lucide Icons |
| 3D / Docs / Media | Three.js, PDF.js, Mammoth (DOCX), `read-excel-file`, JSZip |
| Backend | Express (`server.ts`) with SSRF-guarded proxy, download vault, license & AI routes |
| Auth & Cloud Sync | Firebase Auth (Google / Microsoft / Email) & Cloud Firestore (optional) |
| Rust / WASM Crates | `rust/scholar-os-core` & `rust/scholar-browser-engine` (`wasm-bindgen`) |
| PWA | `vite-plugin-pwa` for offline installation & asset caching |

---

## Project Structure

```text
.
├── server.ts                      # Express backend + Vite dev middleware + /api/* routes
├── index.html                     # HTML entry point & SEO metadata
├── firestore.rules                # Firestore security rules
├── firebase-blueprint.json        # Firestore schema blueprint
├── ml/                            # Optional dataset builder, Colab notebook & local PyTorch server
├── rust/
│   ├── scholar-os-core/           # Rust/WASM crate: PE32/PE32+ header parser & POSIX path utils
│   └── scholar-browser-engine/    # Rust/WASM crate: URL normalization, tracker stripping, omnibox ranking
└── src/
    ├── components/apps/           # Built-in OS apps (Browser, Scholar Code, Labs, Finder, AI, etc.)
    ├── lib/firebase.ts            # Firebase client initialization & auth helpers
    └── utils/                     # Pure logic modules & Node test suites (*.test.ts)
```

---

## Quick Start (Local / Antigravity)

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env` and fill in only the keys you need (never commit `.env` or prefix server secrets with `VITE_`):

```bash
cp .env.example .env
```

Common variables:
- `GEMINI_API_KEY` — Required for Gemini AI server proxy routes.
- `GROQ_API_KEY`, `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY`, `OPENAI_COMPAT_BASE_URL`, `OPENAI_COMPAT_API_KEY` — Optional additional AI providers.
- `VITE_GOOGLE_MAPS_API_KEY` — Optional Google Maps Platform browser key (restrict by HTTP referrer).
- `LICENSE_SIGNING_SECRET`, `LICENSE_KEYS`, `LICENSE_ALLOWED_ORIGIN`, `ADMIN_UNLOCK_PASSWORD` — Server-side license verification & `/admin` unlock configuration.
- `PATREON_CLIENT_ID`, `PATREON_CLIENT_SECRET`, `PATREON_REDIRECT_URI`, `PATREON_CAMPAIGN_ID` — Optional Patreon OAuth v2 verification.

### 3. Run the development server
```bash
npm run dev
```
The app serves on **`http://localhost:3000`** (Express API + Vite middleware).

---

## Scripts & Verification

```bash
npm run dev       # Start full-stack dev server (tsx server.ts) on port 3000
npm run build     # Build production frontend bundle (vite build)
npm run start     # Start production server (node server.ts)
npm run lint      # Type-check with TypeScript (tsc --noEmit)
npx tsx --test src/utils/*.test.ts   # Run pure logic unit test suite
```

---

## Compiling the Rust / WebAssembly Crates (Optional)

The web runtime includes matching TypeScript mirrors (`src/utils/osRuntime.ts` and `src/utils/browserEngine.ts`) so Scholar OS runs cleanly in environments without a Rust toolchain. On a local machine with Rust & `wasm-pack` installed, you can compile both crates directly:

```bash
# OS core primitives (PE32/PE32+ header inspector & POSIX path normalization)
cd rust/scholar-os-core && wasm-pack build --target web

# Browser engine (URL normalization, tracker stripping & fuzzy omnibox ranking)
cd rust/scholar-browser-engine && wasm-pack build --target web
```

> **Note on browser sandbox limits:** Running as a web app means raw Windows `.exe` binaries cannot execute natively inside a browser tab, and the web host cannot swap your machine's kernel to Linux. For native terminal access, real filesystem sandboxing, and launching `.exe` apps via Wine/Proton, wrap this repository in a desktop shell such as **Tauri (Rust)**.

---

## Contact & Access

- **License Keys & Support (WhatsApp):** `0370 537 5016` (`+92 370 537 5016`)
- **Investments & Partnerships:** Contact Muhammad Aaliyan Adnan via WhatsApp at `0370 537 5016`.

---

## Security Notes

- Never commit `.env`, API keys, service account files, or real license keys.
- All external fetches in `/api/browser/*` run behind SSRF guards (`http`/`https` only, safe redirect validation, size caps).
- Server secrets remain strictly in `process.env` inside `server.ts` and are never exposed to the client bundle.
