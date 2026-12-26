# Scholar OS

**A free, offline-first web OS and installable mobile PWA built by students, for students — and ready for teachers and classrooms.**

![Access](https://img.shields.io/badge/Access-100%25%20Free-2BA676?style=flat-square)
![Platform](https://img.shields.io/badge/Platform-Web%20OS%20%2B%20Mobile%20PWA-2370E8?style=flat-square)
![Audience](https://img.shields.io/badge/Built%20For-Students%20%26%20Teachers-D9531E?style=flat-square)
![Offline](https://img.shields.io/badge/Storage-IndexedDB%20Offline--First-0A0A0A?style=flat-square)
![Stack](https://img.shields.io/badge/Stack-React%2019%20%C2%B7%20TypeScript%20%C2%B7%20Vite%20%C2%B7%20Express-6366F1?style=flat-square)

> Created by **Muhammad Aaliyan Adnan** · **Zero paywalls. No license keys required. Works offline after load.**

---

## Why Scholar OS?

Students bounce between scattered PDFs, broken links, chat groups, note apps, simulators, and coding tools. Teachers juggle attendance sheets, rubrics, unmoderated group chats, and shared resources.

**Scholar OS** brings everything into one calm, fast, **free** workspace that automatically adapts to your screen:

- **On Desktop & Laptop (`≥ 768px`):** A full macOS-style **Web OS** with windowed apps, Spotlight search, Dock, Control Center, and an optional single-window **Desktop App Rail**.
- **On Phones (`< 768px`):** **Scholar Pocket** — a completely separate, touch-first **5-tab mobile PWA** (`Today`, `Papers`, `AI Tutor`, `Campus`, `More`) designed to install right onto your Android or iOS home screen.

---

## Built for Students

- **All 9 Core Exam Tracks + 103 Global Boards & 10,000+ Universities**
  - **O Level (CAIE)** · **Matric (SSC / BISE & FBISE)** · **FSc (HSSC)** · **ICom** · **Pakistani Universities (VU, NUST NET, MDCAT, FAST, COMSATS)** · **AS & A Level** · **IAL (Edexcel)** · **IGCSE** · **Pearson Edexcel**
- **Past Papers Hub & Instant PDF Finder:** Subject-code quick links, Pakistani BISE/FBISE portals, bookmarked archives, and one-tap PDF search.
- **Multi-Model & Offline AI Tutor:**
  - Server-proxied Cloud AI: **Gemini**, **Claude**, **Groq**, **OpenRouter**, and OpenAI-compatible endpoints.
  - On-Device Offline AI: **WebGPU / WASM** local inference (`Qwen2.5-0.5B-Instruct`, `Florence-2-base-ft` OCR, `Florence-2-base` vision) cached permanently by model ID.
- **AI Datasets & Fine-Tune Studio:**
  - 47 curated mark-scheme Q&A pairs across all 9 exam boards with custom row editing.
  - Direct downloads in **ChatML `.jsonl`**, **Alpaca `.jsonl`**, and **ShareGPT `.json`** formats.
  - 6 verified open-weight **Unsloth 4-bit Hugging Face** base models + a ready-to-run **Kaggle QLoRA `.ipynb`** notebook.
- **Scholar Code & Integrated Terminal:** Tabbed IDE for **Quanta (`.qnt`)**, **ScholarScript (`.ss`)**, **Rust (`.rs`)**, and web/code files, plus POSIX-style terminal commands and a read-only PE32/PE32+ `.exe` header inspector.
- **2D & 3D STEM Labs:** Three.js 3D Lab Studio, 2D Motion & Optics Lab, Desmos-style Graphing Calculator, STEM Tools, STEM Shorts, and Scholar Arcade.
- **Universal Offline Finder & Downloads Vault (`/Downloads`):** Preview PDF, DOCX, PPTX, XLSX, CSV, JSON, code, images, audio, video, and ZIP archives locally in IndexedDB — zero uploads required.
- **Notes Vault, Workbook & Study-Maxer:** Markdown notes, mistake logs, flashcards, Pomodoro timer, exam calendar, Compass, and Health tracker.

---

## Suitable for Teachers & Classrooms

- **Prebuilt Teacher LMS Studio:** Create classes per board/section, record daily attendance, publish assignments with grading rubrics, and review student scores.
- **Teacher-Moderated Class Chat:** Built-in safety filters, phone-number/link flagging, approve/hide/pin controls, lock-chat switch, and student mute tools.
- **Student Books & Stationery Campus Market:** Students list, swap, or sell textbooks, past papers, calculators, notes, and stationery with teacher approval before listings go live.
- **Timetable, Polls & Resources:** Share weekly class schedules, live polls, worksheets, videos, and bookmarked PDF links — synced seamlessly with **Scholar Pocket** on mobile.
- **School Pilot Ready:** Manage free educator cohorts, boards, and seat counts directly inside the **Admin Panel**.

---

## Install as a Mobile PWA

Scholar OS ships with full **`vite-plugin-pwa`** compliance (`manifest`, standalone display mode, `any` + padded `maskable` 192/512 PNG icons, iOS `apple-touch-icon.png`, Workbox offline caching, and an in-app **Install App** prompt).

| Device | How to Install |
| --- | --- |
| **Android (Chrome / Edge)** | Tap **Install App** in the Scholar Pocket top bar, or open browser menu → **Add to Home screen / Install app**. |
| **iPhone / iPad (Safari)** | Tap **Share** → **Add to Home Screen** to launch **Scholar Pocket** full-screen with offline support. |
| **Desktop (Chrome / Edge)** | Click the **Install Scholar OS** icon in the address bar or top menu bar. |

---

## Owner & Developer Admin Panel (`/admin`)

The `/admin` console shares the exact **Neo-Swiss Pixel-Brutalist** visual system as the public tour page (`sodium #F3ACF0`, `paper #FFFFFF`, `ink #0A0A0A`, sharp hairline rules, tabular mono metrics) and includes four tabs:

1. **Growth & Redirects:** Free adoption overview, optional school sponsorship simulator, and live `/r/:slug` redirect tracking with hit counters.
2. **Pitch Deck (Admin Only):** Built-in 1080p MP4 pitch video player with instant download plus interactive presentation slides.
3. **Teacher Admin:** Add educators, assign boards/seat quotas, toggle `active`/`pilot` status, and jump straight into Teacher LMS.
4. **Developer & Backend:** Live Node.js runtime stats, memory/uptime, AI provider & service matrix, API endpoint catalog, and a safe live endpoint tester.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS v4, GSAP, Motion, Lucide & Hugeicons |
| Mobile PWA | `ScholarPocketApp` (5-tab touch UI) + `vite-plugin-pwa` + Workbox |
| 3D / Docs / Media | Three.js, PDF.js, Mammoth (DOCX), `read-excel-file`, JSZip |
| Backend | Express (`server.ts`) with SSRF-guarded proxy, downloads vault, `/r/:slug` redirects & AI proxy routes |
| Auth & Sync (Optional) | Firebase Auth (Google / Email) & Cloud Firestore; IndexedDB local-first storage |
| Datasets & Fine-Tuning | Static JSONL/JSON exports in `public/datasets/` + Kaggle QLoRA `.ipynb` notebook |
| Rust / WASM (Optional) | `rust/scholar-os-core` & `rust/scholar-browser-engine` (`wasm-bindgen`) |

---

## Project Structure

```text
.
├── server.ts                         # Express backend + Vite dev middleware + /api/* & /r/:slug
├── index.html                        # Entry HTML, SEO & JSON-LD metadata (free access)
├── vite.config.ts                    # Vite + PWA manifest & Workbox offline caching
├── public/
│   ├── datasets/                     # All-9-boards ChatML, Alpaca, ShareGPT & Kaggle .ipynb
│   ├── assets/                       # Pitch media & static visual assets
│   └── pwa-*.png / apple-touch-icon.png
├── rust/
│   ├── scholar-os-core/              # PE32/PE32+ header parser & POSIX path helpers
│   └── scholar-browser-engine/       # URL normalization, tracker stripping & omnibox ranking
└── src/
    ├── App.tsx                       # OS shell, window manager & responsive mode switcher
    ├── components/
    │   ├── AdminDashboard.tsx        # Neo-Swiss Owner & Developer Command Center (/admin)
    │   ├── AdminUnlockPage.tsx       # Neo-Swiss password gate for /admin
    │   ├── LandingPricingView.tsx    # Free open-access tour page (Neo-Swiss template)
    │   ├── PWAInstallButton.tsx      # Cross-platform PWA install prompt & offline indicator
    │   ├── mobile/ScholarPocketApp.tsx # Dedicated 5-tab mobile PWA app
    │   └── apps/                     # Teacher LMS, AI Datasets, Past Papers, Labs, Code, Finder
    ├── data/                         # Multi-board dataset, paper catalogs & seed content
    └── utils/                        # Local LLM, storage, security & pure unit tests (*.test.ts)
```

---

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables (optional)
Copy `.env.example` to `.env` and add only the services you want to enable. Never commit `.env` or prefix server secrets with `VITE_`.

```bash
cp .env.example .env
```

- `GEMINI_API_KEY` — Gemini server-side AI proxy routes.
- `GROQ_API_KEY`, `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY`, `OPENAI_COMPAT_BASE_URL`, `OPENAI_COMPAT_API_KEY` — Optional extra AI providers.
- `VITE_GOOGLE_MAPS_API_KEY` — Optional Google Maps key (restrict by HTTP referrer).
- `ADMIN_UNLOCK_PASSWORD` — Password for the `/admin` Owner & Developer panel.

### 3. Run locally
```bash
npm run dev
```
Runs at **`http://localhost:3000`** with Express API routes and Vite frontend.

---

## Scripts & Verification

```bash
npm run dev                              # Full-stack dev server (tsx server.ts) on port 3000
npm run build                            # Production build (vite build)
npm run start                            # Production server (node server.ts)
npm run lint                             # TypeScript type-check (tsc --noEmit)
npx tsx --test src/utils/*.test.ts       # Pure logic unit tests
npx tsx scripts/export-datasets.ts       # Regenerate public/datasets/* files & Kaggle notebook
```

### Optional: Compile Rust / WASM Crates
```bash
cd rust/scholar-os-core && wasm-pack build --target web
cd rust/scholar-browser-engine && wasm-pack build --target web
```

---

## Pre-Trained Models Ready to Fine-Tune

All exported datasets in `public/datasets/` pair directly with verified **Unsloth 4-bit** models in **AI Datasets & Fine-Tune Studio**:

| Model | Best For | Suggested Tier |
| --- | --- | --- |
| `unsloth/Qwen2.5-1.5B-Instruct-bnb-4bit` | Fast mobile/low-VRAM tutoring | Scholar AI Lite |
| `unsloth/Llama-3.2-3B-Instruct-bnb-4bit` | Balanced speed & reasoning | Scholar AI Lite / Pro |
| `unsloth/Qwen2.5-7B-Instruct-bnb-4bit` | Best all-around multi-board tutor | Scholar AI Pro |
| `unsloth/DeepSeek-R1-Distill-Qwen-7B-bnb-4bit` | Step-by-step math & physics proofs | Scholar AI Pro |
| `unsloth/Qwen2.5-Coder-7B-Instruct-bnb-4bit` | CS / pseudocode / Python tutoring | Scholar AI Pro |
| `unsloth/Qwen2.5-14B-Instruct-bnb-4bit` | Deep analytical & university tasks | Scholar AI Max |

---

## Security & Privacy

- **Local-First by Default:** Notes, flashcards, files, LMS classes, and custom datasets live in your browser's IndexedDB / `localStorage` unless you choose to sync.
- **No Exposed Secrets:** All AI provider keys and admin credentials stay strictly server-side in `process.env`.
- **Safe Fetching & Sandboxing:** `/api/browser/*` enforces SSRF guards, redirect validation, and size caps. `.exe` inspection is strictly read-only.

---

## Community, School Pilots & Support

- **Founder:** Muhammad Aaliyan Adnan
- **WhatsApp (School Pilots, Feedback & Partnerships):** `0370 537 5016` (`+92 370 537 5016`)

*Built by students, for students and teachers — free for every classroom.*
