import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, "..");
const HYPERFRAMES_BIN = path.join(PROJECT_ROOT, "node_modules", "hyperframes", "bin", "hyperframes.mjs");
const DEFAULT_CHROME_PATHS = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
];

function parseArgs(argv) {
  const options = {
    dir: null,
    composition: null,
    script: null,
    output: null,
    audio: null,
    fps: null,
    quality: "looks",
    crf: null,
    workers: 1,
    browserTimeout: 90,
    protocolTimeout: 300000,
    playerReadyTimeout: 90000,
    browserPath: null,
    downloadBrowser: false,
    lint: false,
    strict: false,
    json: false,
    skipNormalize: false,
    faststart: false,
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) {
      if (!options.dir) options.dir = token;
      continue;
    }
    const eqIndex = token.indexOf("=");
    const key = eqIndex >= 0 ? token.slice(2, eqIndex) : token.slice(2);
    const nextValue = () => {
      if (eqIndex >= 0) return token.slice(eqIndex + 1);
      i += 1;
      return argv[i];
    };
    if (key === "dir" || key === "video") options.dir = nextValue();
    else if (key === "composition" || key === "input") options.composition = nextValue();
    else if (key === "script") options.script = nextValue();
    else if (key === "output") options.output = nextValue();
    else if (key === "audio") options.audio = nextValue();
    else if (key === "fps") options.fps = Number(nextValue());
    else if (key === "quality") options.quality = nextValue();
    else if (key === "crf") options.crf = Number(nextValue());
    else if (key === "workers") options.workers = Number(nextValue());
    else if (key === "browser-timeout") options.browserTimeout = Number(nextValue());
    else if (key === "protocol-timeout") options.protocolTimeout = Number(nextValue());
    else if (key === "player-ready-timeout") options.playerReadyTimeout = Number(nextValue());
    else if (key === "browser-path") options.browserPath = nextValue();
    else if (key === "download-browser") options.downloadBrowser = true;
    else if (key === "lint") options.lint = true;
    else if (key === "strict") options.strict = true;
    else if (key === "json") options.json = true;
    else if (key === "skip-normalize") options.skipNormalize = true;
    else if (key === "faststart") options.faststart = true;
    else if (key === "dry-run") options.dryRun = true;
    else throw new Error(`Unknown flag: --${key}`);
  }
  return options;
}

function readJsonSafe(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, ""));
}

function toProjectRelative(absPath) {
  const rel = path.relative(PROJECT_ROOT, absPath);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`Path must live inside project root (${PROJECT_ROOT}): ${absPath}`);
  }
  return rel.split(path.sep).join("/");
}

function resolveBrowserPath(options) {
  if (options.downloadBrowser) return null;
  if (options.browserPath) {
    if (!fs.existsSync(options.browserPath)) {
      throw new Error(`Specified browser not found: ${options.browserPath}`);
    }
    return options.browserPath;
  }
  if (process.env.HYPERFRAMES_BROWSER_PATH) {
    return process.env.HYPERFRAMES_BROWSER_PATH;
  }
  for (const candidate of DEFAULT_CHROME_PATHS) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function runCommand(cmd, args, cwd, env, label, inheritStdio = false) {
  const result = spawnSync(cmd, args, {
    cwd,
    env,
    encoding: "utf8",
    stdio: inheritStdio ? "inherit" : "pipe",
    windowsHide: true,
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.error) {
    throw new Error(`${label} failed to start: ${result.error.message}`);
  }
  if (result.status !== 0) {
    const detail = inheritStdio ? "" : (result.stderr || result.stdout || "").trim();
    throw new Error(`${label} failed (exit ${result.status})${detail ? `: ${detail}` : ""}`);
  }
  return result.stdout || "";
}

function parseFrameRate(raw) {
  if (!raw || raw === "0/0") return null;
  const parts = String(raw).split("/");
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (Number.isFinite(num) && Number.isFinite(den) && den !== 0) return num / den;
  }
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function probeMedia(mediaPath) {
  const raw = runCommand(
    "ffprobe",
    ["-v", "quiet", "-print_format", "json", "-show_format", "-show_streams", mediaPath],
    PROJECT_ROOT,
    process.env,
    "ffprobe"
  );
  const info = JSON.parse(raw);
  const streams = Array.isArray(info.streams) ? info.streams : [];
  const video = streams.find((s) => s.codec_type === "video") || null;
  const audio = streams.find((s) => s.codec_type === "audio") || null;
  const fps = video
    ? parseFrameRate(video.avg_frame_rate) || parseFrameRate(video.r_frame_rate)
    : null;
  const duration = Number(info.format?.duration || video?.duration || 0);
  return { video, audio, fps, duration };
}

function normalizeOutput(outputPath, target, audioPath, faststart) {
  const probed = probeMedia(outputPath);
  if (!probed.video) {
    throw new Error(`Rendered output has no video stream: ${outputPath}`);
  }
  const needsVideoEncode =
    probed.video.codec_name !== "h264" ||
    probed.video.pix_fmt !== "yuv420p" ||
    Number(probed.video.width) !== target.width ||
    Number(probed.video.height) !== target.height ||
    probed.fps === null ||
    Math.abs(probed.fps - target.fps) > 0.25;
  const hasExpectedAudio = audioPath && fs.existsSync(audioPath);
  const needsAudioMux = Boolean(hasExpectedAudio && !probed.audio);
  const needsAudioEncode = Boolean(
    probed.audio && probed.audio.codec_name !== "aac"
  );
  if (!needsVideoEncode && !needsAudioMux && !needsAudioEncode && !faststart) {
    return { normalized: false, muxedAudio: false };
  }
  const tempPath = path.join(
    path.dirname(outputPath),
    `${path.basename(outputPath, path.extname(outputPath))}.tmp.mp4`
  );
  const ffmpegArgs = ["-y", "-i", outputPath];
  if (needsAudioMux) {
    ffmpegArgs.push("-i", audioPath);
  }
  ffmpegArgs.push("-map", "0:v:0");
  if (needsAudioMux) {
    ffmpegArgs.push("-map", "1:a:0");
  } else if (probed.audio) {
    ffmpegArgs.push("-map", "0:a:0");
  }
  if (needsVideoEncode) {
    ffmpegArgs.push(
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-crf",
      String(Number.isFinite(target.crf) ? target.crf : 18),
      "-pix_fmt",
      "yuv420p",
      "-r",
      String(target.fps),
      "-vf",
      `scale=${target.width}:${target.height}:force_original_aspect_ratio=decrease,pad=${target.width}:${target.height}:(ow-iw)/2:(oh-ih)/2`
    );
  } else {
    ffmpegArgs.push("-c:v", "copy");
  }
  if (needsAudioMux || needsAudioEncode) {
    ffmpegArgs.push("-c:a", "aac", "-ar", "44100", "-ac", "2", "-b:a", "192k");
  } else if (probed.audio) {
    ffmpegArgs.push("-c:a", "copy");
  }
  if (needsAudioMux) {
    ffmpegArgs.push("-shortest");
  }
  ffmpegArgs.push("-movflags", "+faststart", tempPath);
  runCommand("ffmpeg", ffmpegArgs, PROJECT_ROOT, process.env, "ffmpeg normalize");
  fs.renameSync(tempPath, outputPath);
  return {
    normalized: true,
    reencodedVideo: needsVideoEncode,
    muxedAudio: needsAudioMux,
  };
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (!options.dir && !options.composition) {
    throw new Error(
      "Usage: node scripts/render_video.mjs --dir <videos/name> [--output <out.mp4>] [--fps 30] [--quality looks]"
    );
  }
  if (!fs.existsSync(HYPERFRAMES_BIN)) {
    throw new Error(`HyperFrames CLI binary not found: ${HYPERFRAMES_BIN}`);
  }
  const compositionPath = options.composition
    ? path.resolve(options.composition)
    : path.resolve(options.dir, "index.html");
  if (!options.dryRun && !fs.existsSync(compositionPath)) {
    throw new Error(`Composition HTML not found: ${compositionPath}`);
  }
  const videoDir = options.dir ? path.resolve(options.dir) : path.dirname(compositionPath);
  const scriptPath = options.script
    ? path.resolve(options.script)
    : path.join(videoDir, "script.json");
  const spec = fs.existsSync(scriptPath) ? readJsonSafe(scriptPath) : null;
  const format = spec && spec.format === "landscape" ? "landscape" : "vertical";
  const targetWidth =
    spec && Number.isFinite(Number(spec.width)) && Number(spec.width) > 0
      ? Number(spec.width)
      : format === "landscape"
      ? 1920
      : 1080;
  const targetHeight =
    spec && Number.isFinite(Number(spec.height)) && Number(spec.height) > 0
      ? Number(spec.height)
      : format === "landscape"
      ? 1080
      : 1920;
  const targetFps =
    Number.isFinite(options.fps) && options.fps > 0
      ? options.fps
      : spec && Number.isFinite(Number(spec.fps)) && Number(spec.fps) > 0
      ? Number(spec.fps)
      : 30;
  const outputPath = options.output
    ? path.resolve(options.output)
    : path.join(videoDir, "output.mp4");
  const defaultAudio = path.join(videoDir, "voiceover.mp3");
  const audioPath = options.audio
    ? path.resolve(options.audio)
    : fs.existsSync(defaultAudio)
    ? defaultAudio
    : null;
  const relComposition = toProjectRelative(compositionPath);
  const relOutput = toProjectRelative(outputPath);
  const browserPath = resolveBrowserPath(options);
  const env = { ...process.env };
  if (browserPath) {
    env.HYPERFRAMES_BROWSER_PATH = browserPath;
  }
  const workers = Number.isFinite(options.workers) && options.workers >= 1 ? Math.floor(options.workers) : 1;
  const renderArgs = [
    HYPERFRAMES_BIN,
    "render",
    "-c",
    relComposition,
    "-o",
    relOutput,
    "--format",
    "mp4",
    "--fps",
    String(targetFps),
    "--workers",
    String(workers),
    "--no-browser-gpu",
    "--chroma-subsampling",
    "420",
    "--browser-timeout",
    String(options.browserTimeout),
    "--protocol-timeout",
    String(options.protocolTimeout),
    "--player-ready-timeout",
    String(options.playerReadyTimeout),
  ];
  if (workers === 1) {
    renderArgs.push("--low-memory-mode");
  }
  if (Number.isFinite(options.crf)) {
    renderArgs.push("--crf", String(options.crf));
  } else if (options.quality) {
    renderArgs.push("--quality", options.quality);
  }
  if (options.strict) renderArgs.push("--strict");
  if (options.json) renderArgs.push("--json");
  if (options.dryRun) {
    console.log(
      JSON.stringify(
        {
          dryRun: true,
          cwd: PROJECT_ROOT,
          command: process.execPath,
          args: renderArgs,
          browserPath,
          target: { width: targetWidth, height: targetHeight, fps: targetFps },
          audioPath,
        },
        null,
        2
      )
    );
    return;
  }
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  if (options.lint) {
    runCommand(
      process.execPath,
      [HYPERFRAMES_BIN, "lint", relComposition],
      PROJECT_ROOT,
      env,
      "hyperframes lint",
      true
    );
  }
  runCommand(
    process.execPath,
    renderArgs,
    PROJECT_ROOT,
    env,
    "hyperframes render",
    true
  );
  let normalizeResult = { normalized: false, muxedAudio: false };
  if (!options.skipNormalize) {
    normalizeResult = normalizeOutput(
      outputPath,
      { width: targetWidth, height: targetHeight, fps: targetFps, crf: options.crf },
      audioPath,
      options.faststart
    );
  }
  const summary = {
    ok: true,
    output: outputPath,
    composition: compositionPath,
    fps: targetFps,
    width: targetWidth,
    height: targetHeight,
    browserPath,
    ...normalizeResult,
  };
  console.log(JSON.stringify(summary, null, 2));
}

try {
  main();
} catch (error) {
  console.error(`Error: ${error.message}`);
  process.exit(1);
}
