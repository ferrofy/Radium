import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

PUNCTUATION_BREAK_RE = re.compile(r"[.!?,;:—–]$")
NORMALIZE_WORD_RE = re.compile(r"[^a-z0-9]+", re.IGNORECASE)


def require_binary(name):
    found = shutil.which(name)
    if not found:
        raise RuntimeError(f"Required executable not found on PATH: {name}")
    return found


def run_command(args, description):
    result = subprocess.run(
        args,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        shell=False,
    )
    if result.returncode != 0:
        detail = (result.stderr or result.stdout or "").strip()
        raise RuntimeError(f"{description} failed (exit {result.returncode}): {detail}")
    return result.stdout


def probe_duration(media_path):
    ffprobe = require_binary("ffprobe")
    output = run_command(
        [
            ffprobe,
            "-v",
            "quiet",
            "-print_format",
            "json",
            "-show_format",
            str(media_path),
        ],
        f"ffprobe {media_path}",
    )
    payload = json.loads(output)
    raw = payload.get("format", {}).get("duration")
    return float(raw) if raw is not None else 0.0


def normalize_token(text):
    return NORMALIZE_WORD_RE.sub("", text.lower())


def estimate_words(text, start, end):
    tokens = [tok for tok in text.split() if tok.strip()]
    if not tokens:
        return []
    span = max(0.05, end - start)
    weights = [max(1, len(normalize_token(tok)) or 1) for tok in tokens]
    total_weight = sum(weights)
    cursor = start
    words = []
    for idx, tok in enumerate(tokens):
        share = span * (weights[idx] / total_weight)
        word_end = end if idx == len(tokens) - 1 else min(end, cursor + share)
        words.append(
            {
                "word": tok,
                "start": round(cursor, 4),
                "end": round(max(cursor + 0.02, word_end), 4),
            }
        )
        cursor = word_end
    return words


def chunk_words(words, max_words, scene_id=None):
    if not words:
        return []
    chunks = []
    bucket = []
    for idx, item in enumerate(words):
        bucket.append(item)
        reached_limit = len(bucket) >= max_words
        ends_phrase = bool(PUNCTUATION_BREAK_RE.search(item["word"]))
        long_pause = False
        if idx + 1 < len(words):
            long_pause = (words[idx + 1]["start"] - item["end"]) >= 0.35
        if reached_limit or (ends_phrase and len(bucket) >= 2) or long_pause:
            segment = {
                "text": " ".join(entry["word"] for entry in bucket).strip(),
                "start": round(bucket[0]["start"], 4),
                "end": round(bucket[-1]["end"], 4),
                "words": list(bucket),
            }
            if scene_id is not None:
                segment["sceneId"] = scene_id
            chunks.append(segment)
            bucket = []
    if bucket:
        segment = {
            "text": " ".join(entry["word"] for entry in bucket).strip(),
            "start": round(bucket[0]["start"], 4),
            "end": round(bucket[-1]["end"], 4),
            "words": list(bucket),
        }
        if scene_id is not None:
            segment["sceneId"] = scene_id
        chunks.append(segment)
    return chunks


def resolve_scene_ranges(script_path):
    if not script_path or not script_path.is_file():
        return [], None
    spec = json.loads(script_path.read_text(encoding="utf-8-sig"))
    scenes = spec.get("scenes") or []
    total_duration = float(spec["duration"]) if spec.get("duration") else None
    default_len = (total_duration / len(scenes)) if (total_duration and scenes) else 4.0
    cursor = 0.0
    ranges = []
    for idx, scene in enumerate(scenes):
        start = float(scene["start"]) if scene.get("start") is not None else cursor
        if scene.get("end") is not None:
            end = float(scene["end"])
        elif scene.get("duration") is not None:
            end = start + float(scene["duration"])
        else:
            end = start + default_len
        cursor = max(cursor, end)
        ranges.append(
            {
                "id": str(scene.get("id") or f"scene-{idx + 1}"),
                "start": start,
                "end": end,
            }
        )
    return ranges, total_duration


def find_scene_id(timestamp, scene_ranges):
    for item in scene_ranges:
        if item["start"] <= timestamp <= item["end"]:
            return item["id"]
    return None


def convert_whisper_payload(payload, max_words, model_name, duration, scene_ranges):
    raw_segments = payload.get("segments") or []
    all_words = []
    output_segments = []
    for seg in raw_segments:
        seg_start = float(seg.get("start", 0.0))
        seg_end = float(seg.get("end", seg_start + 0.1))
        seg_text = str(seg.get("text", "")).strip()
        raw_words = seg.get("words") or []
        seg_words = []
        if raw_words:
            for item in raw_words:
                word_text = str(item.get("word", "")).strip()
                if not word_text:
                    continue
                w_start = float(item.get("start", seg_start))
                w_end = float(item.get("end", max(w_start + 0.02, seg_end)))
                seg_words.append(
                    {
                        "word": word_text,
                        "start": round(w_start, 4),
                        "end": round(max(w_start + 0.02, w_end), 4),
                    }
                )
        elif seg_text:
            seg_words = estimate_words(seg_text, seg_start, seg_end)
        if not seg_words:
            continue
        all_words.extend(seg_words)
        midpoint = (seg_words[0]["start"] + seg_words[-1]["end"]) / 2.0
        scene_id = find_scene_id(midpoint, scene_ranges) if scene_ranges else None
        output_segments.extend(chunk_words(seg_words, max_words, scene_id=scene_id))
    resolved_duration = duration
    if (resolved_duration is None or resolved_duration <= 0) and all_words:
        resolved_duration = all_words[-1]["end"]
    return {
        "source": "whisper",
        "model": model_name,
        "duration": round(float(resolved_duration or 0.0), 4),
        "segments": output_segments,
        "words": all_words,
    }


def run_whisper_cli(input_path, model, language, temp_dir):
    whisper_bin = require_binary("whisper")
    args = [
        whisper_bin,
        str(input_path),
        "--model",
        model,
        "--device",
        "cpu",
        "--fp16",
        "False",
        "--word_timestamps",
        "True",
        "--output_format",
        "json",
        "--output_dir",
        str(temp_dir),
    ]
    if language and language.lower() != "auto":
        args.extend(["--language", language])
    run_command(args, f"whisper CLI ({model}, cpu)")
    expected_json = temp_dir / f"{input_path.stem}.json"
    if not expected_json.is_file():
        candidates = list(temp_dir.glob("*.json"))
        if not candidates:
            raise RuntimeError("Whisper completed but did not emit a JSON transcript file.")
        expected_json = candidates[0]
    return json.loads(expected_json.read_text(encoding="utf-8-sig"))


def parse_args():
    parser = argparse.ArgumentParser(
        description="Optional CPU-friendly OpenAI Whisper transcription to subtitles.json."
    )
    parser.add_argument("--input", type=Path, help="Input audio or video file to transcribe.")
    parser.add_argument(
        "--whisper-json",
        type=Path,
        help="Convert an existing Whisper JSON output without invoking Whisper.",
    )
    parser.add_argument("--output", type=Path, help="Output subtitles.json path.")
    parser.add_argument("--script", type=Path, help="Optional script.json for scene mapping.")
    parser.add_argument(
        "--model",
        type=str,
        default="tiny",
        help="Whisper model name (default: tiny, smallest CPU-friendly model).",
    )
    parser.add_argument(
        "--language",
        type=str,
        default="en",
        help="Spoken language code or 'auto' (default: en).",
    )
    parser.add_argument(
        "--max-words",
        type=int,
        default=5,
        help="Maximum words per subtitle segment.",
    )
    return parser.parse_args()


def main():
    args = parse_args()
    if not args.input and not args.whisper_json:
        print(
            "Error: Provide --input <audio/video> or --whisper-json <transcript.json>.",
            file=sys.stderr,
        )
        sys.exit(1)
    scene_ranges, script_duration = resolve_scene_ranges(
        args.script.resolve() if args.script else None
    )
    duration = script_duration
    if args.whisper_json:
        json_path = args.whisper_json.resolve()
        if not json_path.is_file():
            print(f"Error: Whisper JSON not found: {json_path}", file=sys.stderr)
            sys.exit(1)
        payload = json.loads(json_path.read_text(encoding="utf-8-sig"))
        default_out = json_path.parent / "subtitles.json"
    else:
        input_path = args.input.resolve()
        if not input_path.is_file():
            print(f"Error: Input file not found: {input_path}", file=sys.stderr)
            sys.exit(1)
        if duration is None:
            duration = probe_duration(input_path)
        default_out = input_path.parent / "subtitles.json"
        print(
            f"Running Whisper on CPU with model '{args.model}' "
            f"(first run downloads the model if not cached locally)...",
            file=sys.stderr,
        )
        with tempfile.TemporaryDirectory(prefix="aivideo_whisper_") as tmp:
            payload = run_whisper_cli(input_path, args.model, args.language, Path(tmp))
    output_path = args.output.resolve() if args.output else default_out.resolve()
    subtitles = convert_whisper_payload(
        payload,
        max(1, args.max_words),
        args.model,
        duration,
        scene_ranges,
    )
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(
        json.dumps(subtitles, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    print(
        json.dumps(
            {
                "ok": True,
                "subtitles": str(output_path),
                "model": args.model,
                "duration": subtitles["duration"],
                "segments": len(subtitles["segments"]),
                "words": len(subtitles["words"]),
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"Error: {exc}", file=sys.stderr)
        sys.exit(1)
