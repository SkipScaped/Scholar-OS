# Scholar OS — Antigravity Multi-Platform Blueprint

Turn this single React + Vite + TypeScript + Rust repository into a **Desktop App**, **Mobile App**, **Bootable Linux + Rust OS**, and **All-AI Plugin Platform** inside **Antigravity**.

> **Already built into this repo**
> - **Workspace Experience Modes (`src/components/WorkspaceModeShells.tsx`)**: Users can switch anytime between **Auto**, **Full OS Mode**, **Desktop App Mode**, and **Mobile App Mode** from **Settings → Appearance** or the **Scholar OS** menu.
> - **Rust/WASM Cores**: `/rust/scholar-os-core` (PE32/PE32+ header parser & POSIX paths) and `/rust/scholar-browser-engine` (URL normalization, tracker stripping, omnibox ranking).
> - **Multi-AI Engine Layer**: `auto`, `cloud-gemini`, `groq`, `claude`, `openrouter`, `openai-compat`, `local-hf` (WebGPU/WASM ONNX), and `pytorch-server` (`ml/local_inference_server.py`).
> - **Offline Caching**: `vite-plugin-pwa` in `vite.config.ts` already caches assets, WASM, ONNX Runtime, and Hugging Face model shards.
> - **Plugin Foundation**: ScholarScript (`.ss`) App Store packages (`state.appStoreApps`, `state.installedAppIds`).

---

## 1. Open & Prepare the Repo in Antigravity

```bash
# 1. Sync from GitHub / AI Studio export into your local Antigravity workspace
git clone <your-repo-url>
cd o-level-scholar-os

# 2. Install JS dependencies and create local .env (never commit secrets)
npm install
cp .env.example .env

# 3. Verify web production build
npm run build
```

For full-stack features (like `/api/promo/voiceover` or AI proxy routes) when running locally as a web server, use `npm run dev`. When packaging with Tauri or Capacitor, move server-only secrets to either:
1. A hosted API backend (`https://api.yourdomain.com`), or
2. User-provided **BYOK** keys stored in native OS keychain storage (`tauri-plugin-stronghold` / Capacitor Secure Storage) + local AI models (Ollama, LM Studio, WebGPU ONNX).

---

## 2. Build the Desktop App (Tauri v2 → `.exe`, `.dmg`, `.AppImage`/`.deb`)

Tauri v2 wraps `dist/` with a ~10 MB native Rust shell instead of bundling Chromium (Electron), and lets you reuse your existing `/rust/*` crates directly.

### Setup inside Antigravity
```bash
# Prerequisites: Rust (rustup), Node 20+, platform build tools (MSVC on Windows, Xcode CLT on macOS, webkit2gtk on Linux)
npm install -D @tauri-apps/cli
npm install @tauri-apps/api @tauri-apps/plugin-fs @tauri-apps/plugin-dialog @tauri-apps/plugin-shell @tauri-apps/plugin-notification
npx tauri init
```

In `src-tauri/tauri.conf.json`:
- `build.beforeDevCommand`: `"npm run dev"` (or a static Vite dev command if packaging pure client mode)
- `build.devUrl`: `"http://localhost:3000"`
- `build.beforeBuildCommand`: `"npm run build"`
- `build.frontendDist`: `"../dist"`
- Set `app.windows[0].title`: `"O Level Scholar OS"`

### Wire Existing Rust Crates into Tauri
Add workspace dependencies in `src-tauri/Cargo.toml`:
```toml
[dependencies]
scholar-os-core = { path = "../rust/scholar-os-core" }
scholar-browser-engine = { path = "../rust/scholar-browser-engine" }
```
Expose Tauri `#[tauri::command]` handlers for:
- Real local filesystem access (real past paper PDFs, offline video lectures, backups).
- Local model discovery (auto-detect Ollama on `http://127.0.0.1:11434`, LM Studio on `:1234`, vLLM on `:8000`, and `ml/local_inference_server.py` on `:8008`).
- Native process launcher (optional Wine/Box64 wrapper for educational Windows binaries checked by `scholar-os-core`).
- OS keychain secret storage for user API keys.

### Default Mode Hint for Desktop App Builds
Set the default experience mode on native desktop builds to `'desktop'` if you want a classic single-window app on launch, while letting users switch to **Full OS Mode** in Settings anytime.

### Build Installers
```bash
npx tauri dev      # live desktop window
npx tauri build    # outputs .msi/.exe, .dmg/.app, or .deb/.AppImage
```

---

## 3. Build the Mobile App (Capacitor 7 or Tauri v2 Mobile → `.apk`/`.aab`/`.ipa`)

### Option A (Fastest to Play Store / App Store): Capacitor 7
```bash
npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
npm install @capacitor/filesystem @capacitor/camera @capacitor/haptics @capacitor/status-bar @capacitor/network
npx cap init "O Level Scholar OS" "com.scholaros.app" --web-dir=dist
npm run build
npx cap add android
npx cap add ios     # macOS + Xcode required
npx cap sync
npx cap open android
```

### Option B (Single Rust Codebase): Tauri v2 Mobile
```bash
npx tauri android init
npx tauri ios init
npx tauri android dev
npx tauri android build --apk
```

### Mobile-Native Enhancements Worth Adding in Antigravity
- **Auto-detect native mobile shell** and default `experienceMode` to `'mobile'` (users can still switch to `'desktop'` or `'os'` on tablets/foldables).
- **Camera OCR → Mistake Log**: Snap a photo of a handwritten past-paper question → run on-device OCR or vision model → log mistake + generate flashcards.
- **Offline Pack Downloads**: Download subject syllabus + past paper bundles to native app storage (not browser IndexedDB quotas).
- **Biometric App Lock**: Replace/supplement passcode lock in `SystemOverlays` with Face ID / Fingerprint.
- **Safe-area padding**: Already wired via `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)` in `MobileAppShell`.

---

## 4. Build a Real Bootable OS (Immutable Linux + Rust Wayland Shell)

Don't write a kernel from scratch — ship a **rock-solid immutable Linux base** with Scholar OS as the session shell:

1. **Base OS**: Fedora Atomic / Silverblue (OSTree), Debian Live, or NixOS (reproducible builds for school computer labs).
2. **Display Server / Compositor**: Rust Wayland compositor (`smithay` or `COSMIC` / `niri`) running your **Tauri v2 Scholar OS shell** full-screen on boot as the primary session (`scholar-session`).
3. **Offline-First AI Daemon**: Bundle `llama.cpp` / `ollama` as a `systemd` user service preloaded with quantized small study models (e.g., `Qwen2.5-1.5B` or `3B` GGUF) so it works with zero Wi-Fi on 4–8 GB RAM laptops.
4. **System Updates & Rollback**: Atomic A/B image updates (`rpm-ostree` or `bootc`) so broken school lab machines can roll back in one reboot.
5. **ISO Builder**: Use `bootc-image-builder` or `nixos-generators` (`format = "iso"`) to output a USB-bootable `.iso` for schools and pilot classrooms.

---

## 5. All-AI Compatibility & Plugin Ecosystem

### Universal AI Provider Adapter
Your app already supports:
- `auto`, `cloud-gemini`, `groq`, `claude`, `openrouter`, `openai-compat`, `local-hf` (WebGPU/WASM), and `pytorch-server`.

To support **every AI backend cleanly**:
1. **Local Runtimes via OpenAI-Compatible URL**: Point `openai-compat` at:
   - Ollama: `http://localhost:11434/v1`
   - LM Studio: `http://localhost:1234/v1`
   - llama.cpp server: `http://localhost:8080/v1`
   - vLLM / Jan / LocalAI: any `/v1/chat/completions` endpoint
2. **Unified Adapter Interface (`AiAdapter`)**: Normalize `chat()`, `stream()`, `embed()`, `vision()`, and `toolCall()` across every provider so apps (Tutor, Notes, Code, Mistake Log) stay provider-agnostic.
3. **Model Context Protocol (MCP) Bridge** (in Tauri/backend): Let Scholar AI attach MCP servers (filesystem, calculator, past-paper search, Python sandbox, Git, calendar) with explicit user permission prompts per tool.

### Typed Plugin Manifest (Extending `.ss` App Store Apps)
Define a `scholar-plugin.json` manifest for installable plugins (sandboxing UI inside an iframe or Tauri capability scope):

```json
{
  "id": "com.example.past-paper-ocr",
  "name": "Past Paper OCR Solver",
  "version": "1.0.0",
  "entry": "index.html",
  "permissions": ["ai:chat", "notes:write", "fs:read-picked"],
  "contributes": {
    "apps": [{ "id": "ocr-solver", "title": "OCR Solver" }],
    "aiTools": [{ "name": "extract_question_text", "description": "OCR an image" }],
    "commands": [{ "id": "ocr.scan", "title": "Scan Worksheet" }]
  }
}
```

### Suggested Antigravity Workflow Prompts
- *"Add `@tauri-apps/cli`, configure `src-tauri/tauri.conf.json` for `dist/`, and link `rust/scholar-os-core` and `rust/scholar-browser-engine`."*
- *"Add a Tauri command `discover_local_ai_servers` that probes Ollama (11434), LM Studio (1234), llama.cpp (8080), and `ml/local_inference_server.py` (8008)."*
- *"Initialize Capacitor Android with `@capacitor/camera` and `@capacitor/filesystem` and add a Capture Question button to Workbook & Mistake Log."*
- *"Create an `AiAdapter` interface with provider health checks and an MCP tool registry gated by per-plugin permissions."*
