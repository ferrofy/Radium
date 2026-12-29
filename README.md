<p align="center">
  <img src="Images/Logo/radium-mark.svg" width="84" alt="Radium logo" />
</p>

<h1 align="center">Radium</h1>

<p align="center">
  Local multi-account AI video studio built on HyperFrames, React, and GSAP.
</p>

<p align="center">
  <a href="https://github.com/ferrofy/Radium/actions/workflows/ci.yml">
    <img src="https://github.com/ferrofy/Radium/actions/workflows/ci.yml/badge.svg" alt="CI" />
  </a>
  <img src="https://img.shields.io/badge/version-1.0.0-4AF6A8?labelColor=0B1113" alt="Version 1.0.0" />
  <img src="https://img.shields.io/badge/node-%3E%3D22.19.0-339933?labelColor=0B1113" alt="Node >= 22.19.0" />
  <img src="https://img.shields.io/badge/platform-Windows-0078D4?labelColor=0B1113" alt="Platform Windows" />
</p>

## Features

- **Multi-account workspaces** — Isolated folders per channel with custom avatar, accent color, voice mode, and optional `scrypt` password lock.
- **Script queue & link groups** — Ordered queues supporting `.md`, `.txt`, `.srt`, `.vtt`, `.json`, `.csv`, and `.rtf`, with linked multi-part series.
- **Custom instructions** — Per-account rules synced to `Instructions/INSTRUCTIONS.md`, `GUIDE.md`, and Create Video prompts.
- **Skills library** — Bundles 6 HyperFrames video skills in `.agents/skills/` plus per-account custom skills.
- **References** — Add links or videos to generate comprehensive `*_Ref.md` breakdowns. Styles, colors, typography, characters, and backgrounds come from references (or an AI-created cohesive look) and can be changed anytime.
- **Local rendering pipeline** — Generates `9:16` vertical or `16:9` landscape videos with `edge-tts` narration, word-level subtitles, GSAP animation, and FFmpeg encoding.
- **Loopback studio UI** — React 19 + Vite workspace served from `127.0.0.1:47821` with dark/light themes, video preview, image attachments, and Antigravity / ChatGPT launchers.

## Requirements

- **Node.js** `>= 22.19.0`
- **Python 3** with `edge-tts` (`pip install edge-tts`) for voiceover synthesis
- **FFmpeg** & **FFprobe** on `PATH`
- **Google Chrome** or **Microsoft Edge** for local HyperFrames rendering
- **Optional**: OpenAI Whisper CLI for `scripts/transcribe_whisper.py`

## Quick Start

```powershell
git clone https://github.com/ferrofy/Radium.git
cd Radium
npm install
npm run gui:build
npm start
```

`npm start` launches the loopback server at `http://127.0.0.1:47821/` and opens Radium in an app window. On first run, `Accounts/` and `Data/` are created locally and stay excluded from Git.

For frontend development with hot reload, run the server and Vite dev server in separate terminals:

```powershell
npm run server
npm run gui:dev
```

Vite serves on `http://localhost:5173` and proxies `/api` and `/media` to `127.0.0.1:47821`.

### Windows Desktop Launcher

```powershell
npm run launcher
npm run shortcut
```

Compiles `Radium.exe` using the system .NET C# compiler (`csc.exe`) and creates `Radium.lnk` shortcuts on the Desktop and workspace root.

## Video Pipeline

```powershell
Copy-Item templates/short-vertical.json videos/my-video/script.json
python scripts/generate_voice.py --script videos/my-video/script.json --strict-fit
node scripts/build_video.mjs --script videos/my-video/script.json
node scripts/render_video.mjs --dir videos/my-video --quality looks --faststart
node scripts/verify_video.mjs --video videos/my-video/output.mp4 --script videos/my-video/script.json --frames 9 --include-transitions
```

See [docs/PIPELINE.md](docs/PIPELINE.md) for all flags, Whisper fallback, and hardware tuning.

## Scripts

| Command | Description |
| :--- | :--- |
| `npm start` | Start local server and open studio window |
| `npm run server` | Start loopback server on `127.0.0.1:47821` |
| `npm run gui:dev` | Run Vite dev server on port `5173` |
| `npm run gui:build` | Type-check and build `GUI/` into `dist/` |
| `npm test` | Run backend tests (`tests/*.test.cjs`) |
| `npm run doctor` | Run `hyperframes doctor` |
| `npm run build` | Build composition HTML (`scripts/build_video.mjs`) |
| `npm run render` | Render composition to MP4 (`scripts/render_video.mjs`) |
| `npm run verify` | Verify codecs, timing, audio, and frames |
| `npm run icon` | Regenerate logo PNGs and `radium.ico` |
| `npm run avatars` | Regenerate default account avatars |
| `npm run launcher` | Build Windows `Radium.exe` launcher |
| `npm run shortcut` | Create Windows Desktop and root `.lnk` shortcuts |

## Project Layout

| Path | Purpose |
| :--- | :--- |
| `Backend/` | Loopback HTTP server, storage layer, launcher service, build scripts |
| `GUI/` | React 19 + TypeScript frontend |
| `engine/` | HyperFrames stage, backgrounds, characters, motion, and subtitles |
| `scripts/` | Voiceover, build, render, Whisper, and verification CLI scripts |
| `templates/` | Starter `short-vertical.json`, `landscape-wide.json`, and HTML template |
| `.agents/skills/` | Built-in HyperFrames video skills |
| `Images/`, `public/` | Logo marks, icons, and default avatars |
| `tests/` | Node test suite for backend stores and HTTP API |
| `docs/` | Pipeline and engine asset references |

Local runtime directories (`Accounts/`, `Data/`, `videos/`, `dist/`, `.hyperframes/`) are ignored by Git.

## Documentation

- [Workspace Guide](GUIDE.md)
- [Video Pipeline](docs/PIPELINE.md)
- [Engine Assets](docs/ASSETS.md)
- [Contributing](CONTRIBUTING.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Security](SECURITY.md)
