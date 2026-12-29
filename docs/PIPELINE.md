# Video Production Pipeline

Local CPU-friendly workflow for generating animated Shorts and landscape videos using HyperFrames `0.10.75`, GSAP `3.15.1`, `edge-tts`, and FFmpeg.

All commands run from `C:\Users\FerroFy\Desktop\AI Videos`.

## Workflow

1. Copy a starter template (`templates/short-vertical.json` or `templates/landscape-wide.json`) to `videos/<name>/script.json`.
2. Edit `scenes[]`, narration lines, characters, expressions, props, and transitions.
3. Generate voiceover MP3 + word-level subtitles JSON via `edge-tts`.
4. Build `videos/<name>/index.html` from `script.json`, `subtitles.json`, and `voiceover.mp3`.
5. Render `videos/<name>/output.mp4` locally with 1 worker and system Chrome/Edge.
6. Verify codecs, resolution, FPS, duration, audio, and extracted PNG frames.

```powershell
Copy-Item templates/short-vertical.json videos/my-video/script.json

python scripts/generate_voice.py --script videos/my-video/script.json --strict-fit

node scripts/build_video.mjs --script videos/my-video/script.json

node scripts/render_video.mjs --dir videos/my-video --quality looks --faststart

node scripts/verify_video.mjs --video videos/my-video/output.mp4 --script videos/my-video/script.json --frames 9 --include-transitions
```

## Scripts Reference

### `scripts/generate_voice.py`
Synthesizes per-scene narration with `edge-tts` (`WordBoundary` timing), tempo-fits clips via FFmpeg `atempo` if longer than the scene window, mixes onto an exact stereo 44.1 kHz MP3, and emits `subtitles.json`.

Flags:
- `--script <script.json>` (or `--text <narration>`)
- `--output <voiceover.mp3>` (default: `<script dir>/voiceover.mp3`)
- `--subtitles <subtitles.json>` (default: `<script dir>/subtitles.json`)
- `--voice <name>` (default: `en-US-AndrewNeural`)
- `--rate <+0%>`, `--pitch <+0Hz>`, `--volume <+0%>`
- `--lead-in <sec>` (default: `0.15`)
- `--max-words <n>` (default: `5`)
- `--strict-fit` (fails if tempo speedup exceeds `1.35x`)
- `--keep-temp` (retains `.voice_tmp/` clips)

Target roughly 5–7 spoken words per 3-second scene for natural pacing without speedup.

### `scripts/transcribe_whisper.py`
Optional CPU-only Whisper fallback for external audio/video or existing Whisper JSON transcripts.

Flags:
- `--input <audio/video>` (runs `whisper --device cpu --fp16 False --word_timestamps True`)
- `--whisper-json <transcript.json>` (offline conversion)
- `--output <subtitles.json>`, `--script <script.json>`
- `--model <name>` (default: `tiny`), `--language <en|auto>`, `--max-words <n>` (default: `5`)

### `scripts/build_video.mjs`
Validates `script.json` (`title`, `format`, `fps`, `duration`, `scenes[]`), embeds `SPEC` and `SUBTITLES`, probes audio duration with `ffprobe`, emits `<audio id="voiceover">` inside `#root`, references relative `../../engine/*` assets, and registers `window.__timelines[compositionId]`.

Flags:
- `--script <script.json>` (required)
- `--output <index.html>` (default: `<script dir>/index.html`)
- `--subtitles <path>` (default: auto-loads sibling `subtitles.json` or `spec.subtitles`)
- `--audio <path|none>` (default: auto-loads sibling `voiceover.mp3`)
- `--engine-dir <dir>` (default: `engine/`)
- `--lint` (invokes `hyperframes lint`; see caveat below)

### `scripts/render_video.mjs`
Invokes `node node_modules/hyperframes/bin/hyperframes.mjs render -c <composition>` from the project root (avoiding `npx.cmd` quoting issues with spaces in `"AI Videos"`), then probes and normalizes with FFmpeg (`h264`, `yuv420p`, `aac`, `+faststart`) when needed.

Flags:
- `--dir <videos/name>` or `--composition <index.html>`
- `--script <script.json>`, `--output <output.mp4>`, `--audio <path>`
- `--fps <n>` (default: `script.fps` or `30`)
- `--quality <draft|looks|delivery|high>` (default: `looks`, CRF 16)
- `--crf <n>` (overrides `--quality`)
- `--workers <n>` (default: `1`; pins `--low-memory-mode` when `1`)
- `--browser-path <exe>`, `--download-browser`
- `--browser-timeout <sec>` (default: `90`)
- `--protocol-timeout <ms>` (default: `300000`)
- `--player-ready-timeout <ms>` (default: `90000`)
- `--lint`, `--strict`, `--json`, `--faststart`, `--skip-normalize`, `--dry-run`

### `scripts/verify_video.mjs`
Runs `ffprobe` checks for file size, `h264`, `yuv420p`, width, height, FPS, duration, and audio stream/duration, then extracts PNG frames (`frame_XX.png`) for visual review.

Flags:
- `--video <output.mp4>` (required)
- `--script <script.json>` (auto-loads sibling `script.json` if present)
- `--width <px>`, `--height <px>`, `--fps <n>`, `--duration <sec>`
- `--duration-tolerance <sec>` (default: `0.35`), `--fps-tolerance <n>` (default: `0.25`)
- `--expect-audio <auto|true|false>` (default: `auto`)
- `--frames <n>` (default: `6`), `--frames-dir <dir>` (default: `<video dir>/frames`)
- `--timestamps <t1,t2,...>`, `--include-transitions`
- `--skip-frames`, `--json-only`

## Hardware Tuning (Intel i3-10110U / 12 GB RAM / Intel UHD)

- Keep `--workers 1` (enables `--low-memory-mode` screenshot capture and prevents RAM exhaustion).
- `--no-browser-gpu` and `--chroma-subsampling 420` are enabled automatically by `render_video.mjs`.
- Use `--quality draft` for quick timing previews and `--quality looks` (or `--crf 18`) for final output.
- Avoid CSS `filter: blur()` or `backdrop-filter` in custom compositions; software rendering slows sharply.
- HyperFrames config lives in `hyperframes.json` (`$schema`, `registry`, `paths`, `media.autoProxy`). FPS, dimensions, workers, and codecs are set via HTML root attributes and CLI flags.

## Troubleshooting

- **`HYPERFRAMES_BROWSER_PATH`**: `render_video.mjs` auto-detects system Chrome (`C:\Program Files\Google\Chrome\Application\chrome.exe`) or Edge and skips downloading `chrome-headless-shell`. If running `hyperframes` directly on Windows or hitting exit code `0xC0000409`, set:
  ```powershell
  $env:HYPERFRAMES_BROWSER_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"
  ```
- **`hyperframes lint` parent-path error**: Standalone `hyperframes lint videos/<name>/index.html` treats `videos/<name>/` as the root directory and flags `../../engine/` as `invalid_parent_traversal_in_asset_path`. Run `render_video.mjs` (or `hyperframes render -c videos/<name>/index.html`) from the project root so `../../engine/` resolves cleanly.
- **Audio missing or silent**: Ensure `<audio id="voiceover" src="./voiceover.mp3" ...>` sits inside `#root` without `crossorigin`, and run `ffmpeg -i output.mp4 -af volumedetect -f null NUL` to confirm levels.
- **PowerShell 5.1 syntax**: Use `;` and check `$LASTEXITCODE` instead of `&&` or `||`, and quote paths containing `"AI Videos"`.
