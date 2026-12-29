import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

function parseArgs(argv) {
  const options = {
    video: null,
    script: null,
    width: null,
    height: null,
    fps: null,
    duration: null,
    durationTolerance: 0.35,
    fpsTolerance: 0.25,
    expectAudio: "auto",
    frames: 6,
    framesDir: null,
    timestamps: [],
    includeTransitions: false,
    skipFrames: false,
    jsonOnly: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) {
      if (!options.video) {
        options.video = token;
      }
      continue;
    }
    const eqIndex = token.indexOf("=");
    const key = eqIndex >= 0 ? token.slice(2, eqIndex) : token.slice(2);
    const nextValue = () => {
      if (eqIndex >= 0) {
        return token.slice(eqIndex + 1);
      }
      i += 1;
      return argv[i];
    };
    if (key === "video") options.video = nextValue();
    else if (key === "script") options.script = nextValue();
    else if (key === "width") options.width = Number(nextValue());
    else if (key === "height") options.height = Number(nextValue());
    else if (key === "fps") options.fps = Number(nextValue());
    else if (key === "duration") options.duration = Number(nextValue());
    else if (key === "duration-tolerance") options.durationTolerance = Number(nextValue());
    else if (key === "fps-tolerance") options.fpsTolerance = Number(nextValue());
    else if (key === "expect-audio") options.expectAudio = String(nextValue()).toLowerCase();
    else if (key === "frames") options.frames = Number(nextValue());
    else if (key === "frames-dir") options.framesDir = nextValue();
    else if (key === "timestamps") {
      options.timestamps = String(nextValue())
        .split(",")
        .map((v) => Number(v.trim()))
        .filter((v) => Number.isFinite(v) && v >= 0);
    } else if (key === "include-transitions") options.includeTransitions = true;
    else if (key === "skip-frames") options.skipFrames = true;
    else if (key === "json-only") options.jsonOnly = true;
    else {
      throw new Error(`Unknown flag: --${key}`);
    }
  }
  return options;
}

function parseFrameRate(raw) {
  if (!raw || raw === "0/0") return null;
  const parts = String(raw).split("/");
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (Number.isFinite(num) && Number.isFinite(den) && den !== 0) {
      return num / den;
    }
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function runProcess(cmd, args, label) {
  const result = spawnSync(cmd, args, {
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error) {
    throw new Error(`${label} failed to start: ${result.error.message}`);
  }
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || "").trim();
    throw new Error(`${label} failed (exit ${result.status}): ${detail}`);
  }
  return result.stdout || "";
}

function loadScriptSpec(scriptPath, videoDir) {
  const candidate = scriptPath
    ? path.resolve(scriptPath)
    : path.join(videoDir, "script.json");
  if (!fs.existsSync(candidate)) {
    return { spec: null, path: null };
  }
  return {
    spec: JSON.parse(fs.readFileSync(candidate, "utf8").replace(/^\uFEFF/, "")),
    path: candidate,
  };
}

function getTransitionTimestamps(spec) {
  if (!spec || !Array.isArray(spec.scenes) || spec.scenes.length < 2) {
    return [];
  }
  const total = Number(spec.duration) || 0;
  const defaultLen = total > 0 ? total / spec.scenes.length : 4;
  let cursor = 0;
  const points = [];
  for (let i = 0; i < spec.scenes.length; i += 1) {
    const scene = spec.scenes[i];
    const start = Number.isFinite(Number(scene.start)) ? Number(scene.start) : cursor;
    const end = Number.isFinite(Number(scene.end))
      ? Number(scene.end)
      : Number.isFinite(Number(scene.duration))
      ? start + Number(scene.duration)
      : start + defaultLen;
    if (i > 0) {
      points.push(start);
    }
    cursor = Math.max(cursor, end);
  }
  return points;
}

function inferExpectAudio(mode, spec, videoDir) {
  if (mode === "true" || mode === "1" || mode === "yes") return true;
  if (mode === "false" || mode === "0" || mode === "no") return false;
  if (fs.existsSync(path.join(videoDir, "voiceover.mp3"))) return true;
  if (!spec) return false;
  if (typeof spec.audio === "string" && spec.audio.trim()) return true;
  if (spec.audio && typeof spec.audio === "object" && spec.audio.src) return true;
  if (typeof spec.narration === "string" && spec.narration.trim()) return true;
  if (Array.isArray(spec.scenes)) {
    return spec.scenes.some((scene) => {
      if (typeof scene.narration === "string" && scene.narration.trim()) return true;
      if (typeof scene.voiceover === "string" && scene.voiceover.trim()) return true;
      return false;
    });
  }
  return false;
}

function buildCheck(name, ok, expected, actual) {
  return { name, ok, expected, actual };
}

function extractFrames(videoPath, duration, count, extraTimestamps, framesDir) {
  const safeDuration = Math.max(0.2, duration);
  const targets = [];
  if (count > 0) {
    for (let i = 0; i < count; i += 1) {
      const ratio = count === 1 ? 0.5 : i / (count - 1);
      const raw =
        i === 0
          ? Math.min(0.15, safeDuration * 0.1)
          : i === count - 1
          ? Math.max(0, safeDuration - 0.15)
          : ratio * safeDuration;
      targets.push({ tag: "even", time: Number(raw.toFixed(3)) });
    }
  }
  for (const ts of extraTimestamps) {
    if (ts >= 0 && ts <= safeDuration) {
      const clamped = Math.min(ts, Math.max(0, safeDuration - 0.05));
      targets.push({ tag: "transition", time: Number(clamped.toFixed(3)) });
    }
  }
  if (targets.length === 0) return [];
  fs.mkdirSync(framesDir, { recursive: true });
  const extracted = [];
  for (let i = 0; i < targets.length; i += 1) {
    const target = targets[i];
    const indexText = String(i + 1).padStart(2, "0");
    const fileName = `frame_${indexText}.png`;
    const outPath = path.join(framesDir, fileName);
    runProcess(
      "ffmpeg",
      [
        "-y",
        "-ss",
        String(target.time),
        "-i",
        videoPath,
        "-frames:v",
        "1",
        "-q:v",
        "2",
        outPath,
      ],
      `ffmpeg extract frame ${fileName}`
    );
    const stat = fs.statSync(outPath);
    if (stat.size <= 0) {
      throw new Error(`Extracted frame is empty: ${outPath}`);
    }
    extracted.push({
      file: outPath,
      time: target.time,
      tag: target.tag,
      sizeBytes: stat.size,
    });
  }
  return extracted;
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (!options.video) {
    throw new Error("Usage: node scripts/verify_video.mjs --video <path.mp4> [--script <script.json>]");
  }
  const videoPath = path.resolve(options.video);
  const videoDir = path.dirname(videoPath);
  const checks = [];
  const fileExists = fs.existsSync(videoPath);
  const fileSize = fileExists ? fs.statSync(videoPath).size : 0;
  checks.push(buildCheck("fileExists", fileExists, true, fileExists));
  checks.push(buildCheck("nonZeroSize", fileSize > 0, "> 0 bytes", fileSize));
  if (!fileExists || fileSize <= 0) {
    const failedReport = { ok: false, video: videoPath, checks, frames: [] };
    console.log(JSON.stringify(failedReport, null, 2));
    process.exit(1);
  }
  const { spec, path: resolvedScript } = loadScriptSpec(options.script, videoDir);
  const format = spec && spec.format === "landscape" ? "landscape" : "vertical";
  const specWidth = spec && Number.isFinite(Number(spec.width)) && Number(spec.width) > 0 ? Number(spec.width) : null;
  const specHeight = spec && Number.isFinite(Number(spec.height)) && Number(spec.height) > 0 ? Number(spec.height) : null;
  const specFps = spec && Number.isFinite(Number(spec.fps)) && Number(spec.fps) > 0 ? Number(spec.fps) : null;
  const expectedWidth =
    (Number.isFinite(options.width) && options.width > 0 ? options.width : null) ??
    specWidth ??
    (format === "landscape" ? 1920 : 1080);
  const expectedHeight =
    (Number.isFinite(options.height) && options.height > 0 ? options.height : null) ??
    specHeight ??
    (format === "landscape" ? 1080 : 1920);
  const expectedFps =
    (Number.isFinite(options.fps) && options.fps > 0 ? options.fps : null) ??
    specFps ??
    30;
  const expectedDuration =
    (Number.isFinite(options.duration) && options.duration > 0 ? options.duration : null) ??
    (spec && Number.isFinite(Number(spec.duration)) && Number(spec.duration) > 0 ? Number(spec.duration) : null);
  const expectAudio = inferExpectAudio(options.expectAudio, spec, videoDir);
  const probeRaw = runProcess(
    "ffprobe",
    [
      "-v",
      "quiet",
      "-print_format",
      "json",
      "-show_format",
      "-show_streams",
      videoPath,
    ],
    "ffprobe video"
  );
  const probe = JSON.parse(probeRaw);
  const streams = Array.isArray(probe.streams) ? probe.streams : [];
  const videoStream = streams.find((s) => s.codec_type === "video") || null;
  const audioStream = streams.find((s) => s.codec_type === "audio") || null;
  const formatDuration = probe.format && probe.format.duration ? Number(probe.format.duration) : 0;
  const videoDuration =
    videoStream && videoStream.duration ? Number(videoStream.duration) : formatDuration;
  const audioDuration =
    audioStream && audioStream.duration ? Number(audioStream.duration) : null;
  const fps = videoStream
    ? parseFrameRate(videoStream.avg_frame_rate) || parseFrameRate(videoStream.r_frame_rate)
    : null;
  checks.push(buildCheck("videoStream", Boolean(videoStream), true, Boolean(videoStream)));
  if (videoStream) {
    checks.push(
      buildCheck("videoCodec", videoStream.codec_name === "h264", "h264", videoStream.codec_name)
    );
    checks.push(
      buildCheck("pixelFormat", videoStream.pix_fmt === "yuv420p", "yuv420p", videoStream.pix_fmt)
    );
    checks.push(
      buildCheck("width", Number(videoStream.width) === expectedWidth, expectedWidth, Number(videoStream.width))
    );
    checks.push(
      buildCheck("height", Number(videoStream.height) === expectedHeight, expectedHeight, Number(videoStream.height))
    );
    checks.push(
      buildCheck(
        "fps",
        fps !== null && Math.abs(fps - expectedFps) <= options.fpsTolerance,
        `${expectedFps} +/- ${options.fpsTolerance}`,
        fps !== null ? Number(fps.toFixed(3)) : null
      )
    );
  }
  checks.push(
    buildCheck("positiveDuration", videoDuration > 0, "> 0s", Number(videoDuration.toFixed(3)))
  );
  if (expectedDuration !== null) {
    checks.push(
      buildCheck(
        "duration",
        Math.abs(videoDuration - expectedDuration) <= options.durationTolerance,
        `${expectedDuration} +/- ${options.durationTolerance}s`,
        Number(videoDuration.toFixed(3))
      )
    );
  }
  if (expectAudio) {
    checks.push(buildCheck("audioStream", Boolean(audioStream), true, Boolean(audioStream)));
    if (audioStream && audioDuration !== null) {
      const tolerance = Math.max(options.durationTolerance, 0.5);
      checks.push(
        buildCheck(
          "audioDuration",
          Math.abs(audioDuration - videoDuration) <= tolerance,
          `${Number(videoDuration.toFixed(3))} +/- ${tolerance}s`,
          Number(audioDuration.toFixed(3))
        )
      );
    }
  }
  const extraTimestamps = [...options.timestamps];
  if (options.includeTransitions && spec) {
    extraTimestamps.push(...getTransitionTimestamps(spec));
  }
  const framesDir = options.framesDir
    ? path.resolve(options.framesDir)
    : path.join(videoDir, "frames");
  const extractedFrames =
    options.skipFrames || options.frames < 0
      ? []
      : extractFrames(videoPath, videoDuration, options.frames, extraTimestamps, framesDir);
  const ok = checks.every((c) => c.ok);
  const report = {
    ok,
    video: videoPath,
    script: resolvedScript,
    sizeBytes: fileSize,
    format: probe.format ? probe.format.format_name : null,
    duration: Number(videoDuration.toFixed(3)),
    videoCodec: videoStream ? videoStream.codec_name : null,
    pixelFormat: videoStream ? videoStream.pix_fmt : null,
    width: videoStream ? Number(videoStream.width) : null,
    height: videoStream ? Number(videoStream.height) : null,
    fps: fps !== null ? Number(fps.toFixed(3)) : null,
    audioCodec: audioStream ? audioStream.codec_name : null,
    audioDuration: audioDuration !== null ? Number(audioDuration.toFixed(3)) : null,
    checks,
    frames: extractedFrames,
  };
  console.log(JSON.stringify(report, null, 2));
  if (!options.jsonOnly) {
    const failed = checks.filter((c) => !c.ok);
    const statusLabel = ok ? "PASS" : `FAIL (${failed.map((c) => c.name).join(", ")})`;
    console.error(`Verify ${statusLabel}: ${videoPath}`);
  }
  process.exit(ok ? 0 : 1);
}

try {
  main();
} catch (error) {
  console.error(`Error: ${error.message}`);
  process.exit(1);
}
