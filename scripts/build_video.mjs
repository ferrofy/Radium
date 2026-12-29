import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, "..");
const HYPERFRAMES_BIN = path.join(PROJECT_ROOT, "node_modules", "hyperframes", "bin", "hyperframes.mjs");
const ENGINE_STYLES = ["core.css"];
const ENGINE_SCRIPTS = [
  "gsap.min.js",
  "backgrounds.js",
  "characters.js",
  "character-motion.js",
  "subtitles.js",
  "stage.js",
];

function parseArgs(argv) {
  const options = {
    script: null,
    output: null,
    subtitles: null,
    audio: null,
    engineDir: path.join(PROJECT_ROOT, "engine"),
    lint: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) {
      if (!options.script) options.script = token;
      continue;
    }
    const eqIndex = token.indexOf("=");
    const key = eqIndex >= 0 ? token.slice(2, eqIndex) : token.slice(2);
    const nextValue = () => {
      if (eqIndex >= 0) return token.slice(eqIndex + 1);
      i += 1;
      return argv[i];
    };
    if (key === "script" || key === "input") options.script = nextValue();
    else if (key === "output") options.output = nextValue();
    else if (key === "subtitles") options.subtitles = nextValue();
    else if (key === "audio") options.audio = nextValue();
    else if (key === "engine-dir") options.engineDir = nextValue();
    else if (key === "lint") options.lint = true;
    else throw new Error(`Unknown flag: --${key}`);
  }
  return options;
}

function readJsonSafe(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, ""));
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function serializeForScript(data) {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function toPosixRelative(fromDir, targetPath) {
  let rel = path.relative(fromDir, targetPath).split(path.sep).join("/");
  if (!rel.startsWith(".") && !rel.startsWith("/")) {
    rel = `./${rel}`;
  }
  return rel;
}

function validateSpec(spec) {
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
    throw new Error("script.json must be a JSON object.");
  }
  if (typeof spec.title !== "string" || !spec.title.trim()) {
    throw new Error("script.json missing required non-empty string field: title");
  }
  if (spec.format !== "vertical" && spec.format !== "landscape") {
    throw new Error("script.json field 'format' must be 'vertical' or 'landscape'.");
  }
  const fps = Number(spec.fps);
  if (!Number.isFinite(fps) || fps <= 0) {
    throw new Error("script.json field 'fps' must be a positive number.");
  }
  const duration = Number(spec.duration);
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error("script.json field 'duration' must be a positive number.");
  }
  if (!Array.isArray(spec.scenes) || spec.scenes.length === 0) {
    throw new Error("script.json field 'scenes' must be a non-empty array.");
  }
  for (let i = 0; i < spec.scenes.length; i += 1) {
    const scene = spec.scenes[i];
    if (!scene || typeof scene !== "object" || Array.isArray(scene)) {
      throw new Error(`script.json scenes[${i}] must be an object.`);
    }
  }
  const width =
    Number.isFinite(Number(spec.width)) && Number(spec.width) > 0
      ? Number(spec.width)
      : spec.format === "landscape"
      ? 1920
      : 1080;
  const height =
    Number.isFinite(Number(spec.height)) && Number(spec.height) > 0
      ? Number(spec.height)
      : spec.format === "landscape"
      ? 1080
      : 1920;
  const compositionId =
    typeof spec.compositionId === "string" && spec.compositionId.trim()
      ? spec.compositionId.trim()
      : "main";
  return { width, height, fps, duration, compositionId };
}

function probeAudioDuration(audioPath) {
  const result = spawnSync(
    "ffprobe",
    ["-v", "quiet", "-print_format", "json", "-show_format", audioPath],
    { encoding: "utf8", windowsHide: true }
  );
  if (result.error || result.status !== 0) return null;
  try {
    const payload = JSON.parse(result.stdout || "{}");
    const raw = Number(payload.format?.duration);
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  } catch {
    return null;
  }
}

function resolveSubtitles(options, scriptDir, spec) {
  if (options.subtitles) {
    const subPath = path.resolve(options.subtitles);
    if (!fs.existsSync(subPath)) {
      throw new Error(`Subtitles file not found: ${subPath}`);
    }
    return { data: readJsonSafe(subPath), source: subPath };
  }
  const defaultSubPath = path.join(scriptDir, "subtitles.json");
  if (fs.existsSync(defaultSubPath)) {
    return { data: readJsonSafe(defaultSubPath), source: defaultSubPath };
  }
  if (Array.isArray(spec.subtitles) || (spec.subtitles && typeof spec.subtitles === "object")) {
    return { data: spec.subtitles, source: "script.json" };
  }
  return { data: null, source: null };
}

function resolveAudio(options, scriptDir, spec, totalDuration) {
  if (options.audio && options.audio.toLowerCase() === "none") {
    return null;
  }
  let audioPath = null;
  let audioMeta = {};
  if (spec.audio && typeof spec.audio === "object") {
    audioMeta = spec.audio;
  }
  if (options.audio) {
    audioPath = path.resolve(options.audio);
    if (!fs.existsSync(audioPath)) {
      throw new Error(`Audio file not found: ${audioPath}`);
    }
  } else if (typeof spec.audio === "string" && spec.audio.trim()) {
    const candidate = path.resolve(scriptDir, spec.audio.trim());
    if (fs.existsSync(candidate)) audioPath = candidate;
  } else if (typeof audioMeta.src === "string" && audioMeta.src.trim()) {
    const candidate = path.resolve(scriptDir, audioMeta.src.trim());
    if (fs.existsSync(candidate)) audioPath = candidate;
  } else {
    const defaultAudio = path.join(scriptDir, "voiceover.mp3");
    if (fs.existsSync(defaultAudio)) audioPath = defaultAudio;
  }
  if (!audioPath) return null;
  const probed = probeAudioDuration(audioPath);
  const resolvedDuration =
    Number.isFinite(Number(audioMeta.duration)) && Number(audioMeta.duration) > 0
      ? Math.min(Number(audioMeta.duration), totalDuration)
      : probed !== null
      ? Math.min(probed, totalDuration)
      : totalDuration;
  const volume =
    Number.isFinite(Number(audioMeta.volume)) ? Number(audioMeta.volume) : 1;
  const start =
    Number.isFinite(Number(audioMeta.start)) ? Number(audioMeta.start) : 0;
  return {
    path: audioPath,
    start,
    duration: Number(resolvedDuration.toFixed(4)),
    volume,
    mediaStart: Number.isFinite(Number(audioMeta.mediaStart)) ? Number(audioMeta.mediaStart) : null,
    fadeIn: Number.isFinite(Number(audioMeta.fadeIn)) ? Number(audioMeta.fadeIn) : null,
    fadeOut: Number.isFinite(Number(audioMeta.fadeOut)) ? Number(audioMeta.fadeOut) : null,
  };
}

function buildAudioTag(audio, outputDir) {
  if (!audio) return "";
  const relSrc = toPosixRelative(outputDir, audio.path);
  const attrs = [
    `id="voiceover"`,
    `src="${escapeHtml(relSrc)}"`,
    `data-start="${audio.start}"`,
    `data-duration="${audio.duration}"`,
    `data-track-index="0"`,
    `data-volume="${audio.volume}"`,
  ];
  if (audio.mediaStart !== null) attrs.push(`data-media-start="${audio.mediaStart}"`);
  if (audio.fadeIn !== null) attrs.push(`data-fade-in="${audio.fadeIn}"`);
  if (audio.fadeOut !== null) attrs.push(`data-fade-out="${audio.fadeOut}"`);
  return `    <audio ${attrs.join(" ")}></audio>`;
}

function verifyEngineAssets(engineDir) {
  for (const fileName of [...ENGINE_STYLES, ...ENGINE_SCRIPTS]) {
    const fullPath = path.join(engineDir, fileName);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Missing required engine asset: ${fullPath}`);
    }
  }
}

function buildHtml({ spec, meta, subtitles, audio, engineDir, outputDir }) {
  const styleLinks = ENGINE_STYLES.map(
    (name) => `  <link rel="stylesheet" href="${escapeHtml(toPosixRelative(outputDir, path.join(engineDir, name)))}">`
  ).join("\n");
  const scriptTags = ENGINE_SCRIPTS.map(
    (name) => `  <script src="${escapeHtml(toPosixRelative(outputDir, path.join(engineDir, name)))}"></script>`
  ).join("\n");
  const audioTag = buildAudioTag(audio, outputDir);
  const rootInner = audioTag ? `\n${audioTag}\n  ` : "";
  const embeddedSpec = serializeForScript({
    ...spec,
    compositionId: meta.compositionId,
    width: meta.width,
    height: meta.height,
    fps: meta.fps,
    duration: meta.duration,
  });
  const embeddedSubtitles = serializeForScript(subtitles);
  const embeddedCompositionId = serializeForScript(meta.compositionId);
  const stageBg = spec.backgroundColor || "#070b14";
  return [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1">',
    '  <link rel="icon" href="data:,">',
    `  <title>${escapeHtml(spec.title)}</title>`,
    styleLinks,
    `  <style>html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:${escapeHtml(stageBg)};}</style>`,
    "</head>",
    "<body>",
    `  <div id="root" data-composition-id="${escapeHtml(meta.compositionId)}" data-start="0" data-duration="${meta.duration}" data-width="${meta.width}" data-height="${meta.height}" data-fps="${meta.fps}">${rootInner}</div>`,
    scriptTags,
    "  <script>",
    `    const SPEC = ${embeddedSpec};`,
    `    const SUBTITLES = ${embeddedSubtitles};`,
    '    const STAGE = window.AIVideoEngine.stage.renderStage(document.getElementById("root"), SPEC, { subtitles: SUBTITLES });',
    "    window.__timelines = window.__timelines || {};",
    `    window.__timelines[${embeddedCompositionId}] = STAGE.timeline;`,
    "  </script>",
    "</body>",
    "</html>",
    "",
  ].join("\n");
}

function runLint(outputPath) {
  if (!fs.existsSync(HYPERFRAMES_BIN)) {
    throw new Error(`HyperFrames CLI binary not found: ${HYPERFRAMES_BIN}`);
  }
  const rel = path.relative(PROJECT_ROOT, outputPath).split(path.sep).join("/");
  const result = spawnSync(
    process.execPath,
    [HYPERFRAMES_BIN, "lint", rel],
    {
      cwd: PROJECT_ROOT,
      encoding: "utf8",
      stdio: "inherit",
      windowsHide: true,
    }
  );
  if (result.error) {
    throw new Error(`hyperframes lint failed to start: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(`hyperframes lint failed (exit ${result.status})`);
  }
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (!options.script) {
    throw new Error(
      "Usage: node scripts/build_video.mjs --script <videos/name/script.json> [--output <index.html>] [--lint]"
    );
  }
  const scriptPath = path.resolve(options.script);
  if (!fs.existsSync(scriptPath)) {
    throw new Error(`Script file not found: ${scriptPath}`);
  }
  const scriptDir = path.dirname(scriptPath);
  const engineDir = path.resolve(options.engineDir);
  verifyEngineAssets(engineDir);
  const spec = readJsonSafe(scriptPath);
  const meta = validateSpec(spec);
  const outputPath = options.output
    ? path.resolve(options.output)
    : path.join(scriptDir, "index.html");
  const outputDir = path.dirname(outputPath);
  const subtitlesInfo = resolveSubtitles(options, scriptDir, spec);
  const audioInfo = resolveAudio(options, scriptDir, spec, meta.duration);
  const html = buildHtml({
    spec,
    meta,
    subtitles: subtitlesInfo.data,
    audio: audioInfo,
    engineDir,
    outputDir,
  });
  fs.mkdirSync(outputDir, { recursive: true });
  fs.writeFileSync(outputPath, html, "utf8");
  if (options.lint) {
    runLint(outputPath);
  }
  console.log(
    JSON.stringify(
      {
        ok: true,
        output: outputPath,
        script: scriptPath,
        compositionId: meta.compositionId,
        format: spec.format,
        width: meta.width,
        height: meta.height,
        fps: meta.fps,
        duration: meta.duration,
        scenes: spec.scenes.length,
        subtitles: subtitlesInfo.source,
        audio: audioInfo ? audioInfo.path : null,
      },
      null,
      2
    )
  );
}

try {
  main();
} catch (error) {
  console.error(`Error: ${error.message}`);
  process.exit(1);
}
