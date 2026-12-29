import argparse
import asyncio
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import edge_tts

DEFAULT_VOICE = "en-US-AndrewNeural"
TICKS_PER_SECOND = 10_000_000.0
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
            "-show_streams",
            str(media_path),
        ],
        f"ffprobe {media_path}",
    )
    payload = json.loads(output)
    raw_duration = payload.get("format", {}).get("duration")
    if raw_duration is not None:
        return float(raw_duration)
    for stream in payload.get("streams", []):
        if stream.get("duration") is not None:
            return float(stream["duration"])
    raise RuntimeError(f"Could not determine duration for {media_path}")


def normalize_token(text):
    return NORMALIZE_WORD_RE.sub("", text.lower())


def align_word_punctuation(source_text, raw_words):
    tokens = [tok for tok in source_text.split() if tok.strip()]
    if not raw_words or not tokens:
        return raw_words
    aligned = []
    token_index = 0
    for item in raw_words:
        raw_text = str(item["word"]).strip()
        raw_norm = normalize_token(raw_text)
        chosen = raw_text
        if raw_norm:
            search_limit = min(len(tokens), token_index + 5)
            for candidate_idx in range(token_index, search_limit):
                cand_norm = normalize_token(tokens[candidate_idx])
                if cand_norm == raw_norm:
                    chosen = tokens[candidate_idx]
                    token_index = candidate_idx + 1
                    break
                if cand_norm.startswith(raw_norm) or raw_norm.startswith(cand_norm):
                    chosen = tokens[candidate_idx]
                    token_index = candidate_idx + 1
                    break
        aligned.append(
            {
                "word": chosen,
                "start": round(float(item["start"]), 4),
                "end": round(float(item["end"]), 4),
            }
        )
    return aligned


def estimate_words_from_span(text, start, end):
    tokens = [tok for tok in text.split() if tok.strip()]
    if not tokens:
        return []
    total_span = max(0.05, end - start)
    weights = [max(1, len(normalize_token(tok)) or 1) for tok in tokens]
    weight_sum = sum(weights)
    cursor = start
    words = []
    for idx, tok in enumerate(tokens):
        share = total_span * (weights[idx] / weight_sum)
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


def build_segments_from_words(words, max_words, scene_id=None):
    if not words:
        return []
    segments = []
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
            segments.append(segment)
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
        segments.append(segment)
    return segments


async def synthesize_with_edge_tts(text, out_mp3, voice, rate, volume, pitch):
    communicate = edge_tts.Communicate(
        text=text,
        voice=voice,
        rate=rate,
        volume=volume,
        pitch=pitch,
        boundary="WordBoundary",
    )
    word_events = []
    sentence_events = []
    audio_chunks = bytearray()
    async for chunk in communicate.stream():
        chunk_type = chunk.get("type")
        if chunk_type == "audio":
            data = chunk.get("data")
            if data:
                audio_chunks.extend(data)
        elif chunk_type == "WordBoundary":
            offset = float(chunk.get("offset", 0.0)) / TICKS_PER_SECOND
            duration = float(chunk.get("duration", 0.0)) / TICKS_PER_SECOND
            chunk_text = str(chunk.get("text", "")).strip()
            if chunk_text:
                word_events.append(
                    {
                        "word": chunk_text,
                        "start": offset,
                        "end": offset + max(0.02, duration),
                    }
                )
        elif chunk_type == "SentenceBoundary":
            offset = float(chunk.get("offset", 0.0)) / TICKS_PER_SECOND
            duration = float(chunk.get("duration", 0.0)) / TICKS_PER_SECOND
            chunk_text = str(chunk.get("text", "")).strip()
            if chunk_text:
                sentence_events.append(
                    {
                        "text": chunk_text,
                        "start": offset,
                        "end": offset + max(0.05, duration),
                    }
                )
    if not audio_chunks:
        raise RuntimeError(
            f"edge-tts returned no audio bytes for voice '{voice}' and text: {text[:80]}"
        )
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    out_mp3.write_bytes(bytes(audio_chunks))
    return word_events, sentence_events


def synthesize_clip(text, out_mp3, voice, rate, volume, pitch):
    try:
        word_events, sentence_events = asyncio.run(
            synthesize_with_edge_tts(text, out_mp3, voice, rate, volume, pitch)
        )
    except Exception as exc:
        raise RuntimeError(
            f"edge-tts synthesis failed for voice '{voice}'. "
            f"Check internet access, voice name, and rate/pitch values. Details: {exc}"
        ) from exc
    duration = probe_duration(out_mp3)
    if word_events:
        words = align_word_punctuation(text, word_events)
        timing_source = "WordBoundary"
    elif sentence_events:
        words = []
        for sentence in sentence_events:
            words.extend(
                estimate_words_from_span(
                    sentence["text"], sentence["start"], sentence["end"]
                )
            )
        timing_source = "SentenceBoundary"
    else:
        words = estimate_words_from_span(text, 0.0, duration)
        timing_source = "Estimated"
    return words, duration, timing_source


def build_atempo_filter(speed):
    factors = []
    remaining = float(speed)
    while remaining > 2.0:
        factors.append(2.0)
        remaining /= 2.0
    while remaining < 0.5:
        factors.append(0.5)
        remaining /= 0.5
    factors.append(remaining)
    return ",".join(f"atempo={factor:.5f}" for factor in factors)


def apply_tempo_adjustment(input_mp3, output_mp3, speed):
    ffmpeg = require_binary("ffmpeg")
    filter_expr = build_atempo_filter(speed)
    run_command(
        [
            ffmpeg,
            "-y",
            "-i",
            str(input_mp3),
            "-filter:a",
            filter_expr,
            "-c:a",
            "libmp3lame",
            "-ar",
            "44100",
            "-ac",
            "2",
            "-b:a",
            "192k",
            str(output_mp3),
        ],
        f"ffmpeg tempo adjustment ({speed:.3f}x)",
    )


def mix_clips_onto_timeline(clips, total_duration, output_mp3):
    ffmpeg = require_binary("ffmpeg")
    output_mp3.parent.mkdir(parents=True, exist_ok=True)
    duration_str = f"{max(0.1, total_duration):.4f}"
    args = [
        ffmpeg,
        "-y",
        "-f",
        "lavfi",
        "-i",
        "anullsrc=channel_layout=stereo:sample_rate=44100",
    ]
    filter_parts = [f"[0:a]atrim=0:{duration_str},asetpts=PTS-STARTPTS[base]"]
    mix_labels = ["[base]"]
    for idx, clip in enumerate(clips, start=1):
        args.extend(["-i", str(clip["path"])])
        delay_ms = max(0, int(round(clip["offset"] * 1000.0)))
        label = f"[c{idx}]"
        filter_parts.append(
            f"[{idx}:a]aformat=sample_rates=44100:channel_layouts=stereo,"
            f"adelay={delay_ms}|{delay_ms}{label}"
        )
        mix_labels.append(label)
    mix_inputs = "".join(mix_labels)
    filter_parts.append(
        f"{mix_inputs}amix=inputs={len(mix_labels)}:duration=first:"
        f"dropout_transition=0:normalize=0,"
        f"atrim=0:{duration_str},asetpts=PTS-STARTPTS[out]"
    )
    args.extend(
        [
            "-filter_complex",
            ";".join(filter_parts),
            "-map",
            "[out]",
            "-c:a",
            "libmp3lame",
            "-ar",
            "44100",
            "-ac",
            "2",
            "-b:a",
            "192k",
            str(output_mp3),
        ]
    )
    run_command(args, "ffmpeg timeline voiceover mix")


def extract_voice_setting(spec, cli_value, key, default_value):
    if cli_value is not None:
        return cli_value
    if not spec:
        return default_value
    voice_cfg = spec.get("voiceover")
    if isinstance(voice_cfg, dict) and voice_cfg.get(key) is not None:
        return str(voice_cfg[key])
    audio_cfg = spec.get("audio")
    if isinstance(audio_cfg, dict) and audio_cfg.get(key) is not None:
        return str(audio_cfg[key])
    if spec.get(key) is not None:
        return str(spec[key])
    return default_value


def extract_narration_text(item):
    raw = item.get("narration")
    if isinstance(raw, str) and raw.strip():
        return raw.strip()
    if isinstance(raw, dict) and isinstance(raw.get("text"), str) and raw["text"].strip():
        return raw["text"].strip()
    voiceover = item.get("voiceover")
    if isinstance(voiceover, str) and voiceover.strip():
        return voiceover.strip()
    if isinstance(voiceover, dict) and isinstance(voiceover.get("text"), str) and voiceover["text"].strip():
        return voiceover["text"].strip()
    return ""


def resolve_scene_windows(spec, lead_in):
    scenes = spec.get("scenes") or []
    total_duration = spec.get("duration")
    default_scene_len = (
        float(total_duration) / len(scenes) if total_duration and scenes else 4.0
    )
    cursor = 0.0
    resolved = []
    for idx, scene in enumerate(scenes):
        start_val = scene.get("start")
        end_val = scene.get("end")
        dur_val = scene.get("duration")
        if start_val is not None:
            start = float(start_val)
        else:
            start = cursor
        if end_val is not None:
            end = float(end_val)
        elif dur_val is not None:
            end = start + float(dur_val)
        else:
            end = start + default_scene_len
        cursor = max(cursor, end)
        narration_offset = scene.get("narrationOffset")
        if narration_offset is None:
            narration_offset = min(lead_in, max(0.0, (end - start) * 0.1))
        else:
            narration_offset = max(0.0, float(narration_offset))
        text = extract_narration_text(scene)
        scene_id = str(scene.get("id") or f"scene-{idx + 1}")
        resolved.append(
            {
                "index": idx,
                "id": scene_id,
                "start": start,
                "end": end,
                "offset": narration_offset,
                "text": text,
            }
        )
    computed_total = float(total_duration) if total_duration is not None else cursor
    return resolved, computed_total


def generate_from_scenes(
    scenes,
    total_duration,
    temp_dir,
    output_mp3,
    voice,
    rate,
    volume,
    pitch,
    max_words,
    strict_fit,
):
    spoken_scenes = [scene for scene in scenes if scene["text"]]
    if not spoken_scenes:
        return None
    clips = []
    all_words = []
    all_segments = []
    timing_sources = set()
    warnings = []
    for scene in spoken_scenes:
        raw_mp3 = temp_dir / f"scene_{scene['index'] + 1:02d}_raw.mp3"
        words, raw_duration, timing_source = synthesize_clip(
            scene["text"], raw_mp3, voice, rate, volume, pitch
        )
        timing_sources.add(timing_source)
        window_start = scene["start"] + scene["offset"]
        tail_pad = min(0.08, max(0.0, (scene["end"] - scene["start"]) * 0.04))
        max_window = max(0.2, scene["end"] - window_start - tail_pad)
        final_mp3 = raw_mp3
        scale = 1.0
        if raw_duration > max_window:
            speed = raw_duration / max_window
            if strict_fit and speed > 1.35:
                raise RuntimeError(
                    f"Scene '{scene['id']}' narration ({raw_duration:.2f}s) exceeds "
                    f"window ({max_window:.2f}s) by {speed:.2f}x (> 1.35x limit)."
                )
            if speed > 1.35:
                warnings.append(
                    f"Scene '{scene['id']}' sped up by {speed:.2f}x to fit {max_window:.2f}s window."
                )
            fit_mp3 = temp_dir / f"scene_{scene['index'] + 1:02d}_fit.mp3"
            apply_tempo_adjustment(raw_mp3, fit_mp3, speed)
            final_mp3 = fit_mp3
            measured_fit = probe_duration(final_mp3)
            scale = measured_fit / raw_duration if raw_duration > 0 else 1.0 / speed
            clip_duration = measured_fit
        else:
            clip_duration = raw_duration
        shifted_words = []
        max_end = min(total_duration, scene["end"]) if total_duration > 0 else scene["end"]
        for word in words:
            w_start = window_start + word["start"] * scale
            w_end = window_start + word["end"] * scale
            if max_end > window_start:
                w_start = min(w_start, max_end - 0.02)
                w_end = min(max(w_start + 0.02, w_end), max_end)
            shifted_words.append(
                {
                    "word": word["word"],
                    "start": round(w_start, 4),
                    "end": round(w_end, 4),
                }
            )
        scene_segments = build_segments_from_words(
            shifted_words, max_words=max_words, scene_id=scene["id"]
        )
        all_words.extend(shifted_words)
        all_segments.extend(scene_segments)
        clips.append(
            {
                "sceneId": scene["id"],
                "path": final_mp3,
                "offset": window_start,
                "duration": clip_duration,
            }
        )
    target_duration = max(
        total_duration,
        max(clip["offset"] + clip["duration"] for clip in clips),
    )
    mix_clips_onto_timeline(clips, target_duration, output_mp3)
    return {
        "duration": target_duration,
        "segments": all_segments,
        "words": all_words,
        "timingSources": sorted(timing_sources),
        "warnings": warnings,
        "sceneCount": len(clips),
    }


def generate_from_text(
    text,
    total_duration,
    temp_dir,
    output_mp3,
    voice,
    rate,
    volume,
    pitch,
    max_words,
    lead_in,
    strict_fit,
):
    raw_mp3 = temp_dir / "full_raw.mp3"
    words, raw_duration, timing_source = synthesize_clip(
        text, raw_mp3, voice, rate, volume, pitch
    )
    warnings = []
    final_mp3 = raw_mp3
    scale = 1.0
    offset = max(0.0, lead_in)
    if total_duration is not None and total_duration > 0:
        available = max(0.2, float(total_duration) - offset - 0.05)
        if raw_duration > available:
            speed = raw_duration / available
            if strict_fit and speed > 1.35:
                raise RuntimeError(
                    f"Narration ({raw_duration:.2f}s) exceeds target window ({available:.2f}s) by {speed:.2f}x."
                )
            if speed > 1.35:
                warnings.append(
                    f"Narration sped up by {speed:.2f}x to fit {available:.2f}s window."
                )
            fit_mp3 = temp_dir / "full_fit.mp3"
            apply_tempo_adjustment(raw_mp3, fit_mp3, speed)
            final_mp3 = fit_mp3
            measured_fit = probe_duration(final_mp3)
            scale = measured_fit / raw_duration if raw_duration > 0 else 1.0 / speed
            clip_duration = measured_fit
        else:
            clip_duration = raw_duration
        target_duration = float(total_duration)
    else:
        clip_duration = raw_duration
        target_duration = offset + clip_duration
    mix_clips_onto_timeline([{"path": final_mp3, "offset": offset}], target_duration, output_mp3)
    shifted_words = []
    for word in words:
        w_start = offset + word["start"] * scale
        w_end = offset + word["end"] * scale
        shifted_words.append(
            {
                "word": word["word"],
                "start": round(w_start, 4),
                "end": round(max(w_start + 0.02, w_end), 4),
            }
        )
    segments = build_segments_from_words(shifted_words, max_words=max_words)
    return {
        "duration": target_duration,
        "segments": segments,
        "words": shifted_words,
        "timingSources": [timing_source],
        "warnings": warnings,
        "sceneCount": 1,
    }


def parse_args():
    parser = argparse.ArgumentParser(
        description="Generate CPU-friendly edge-tts voiceover MP3 and deterministic subtitles.json."
    )
    parser.add_argument("--script", type=Path, help="Path to script.json spec file.")
    parser.add_argument("--text", type=str, help="Direct narration text override.")
    parser.add_argument("--output", type=Path, help="Output MP3 file path.")
    parser.add_argument("--subtitles", type=Path, help="Output subtitles.json path.")
    parser.add_argument("--voice", type=str, help=f"edge-tts voice (default: {DEFAULT_VOICE}).")
    parser.add_argument("--rate", type=str, help="Speech rate offset (e.g. +0%%, +10%%).")
    parser.add_argument("--pitch", type=str, help="Speech pitch offset (e.g. +0Hz).")
    parser.add_argument("--volume", type=str, help="Speech volume offset (e.g. +0%%).")
    parser.add_argument("--lead-in", type=float, default=0.15, help="Default lead-in seconds.")
    parser.add_argument("--max-words", type=int, default=5, help="Maximum words per caption segment.")
    parser.add_argument("--strict-fit", action="store_true", help="Fail if tempo fit exceeds 1.35x.")
    parser.add_argument("--keep-temp", action="store_true", help="Keep intermediate scene audio files.")
    return parser.parse_args()


def main():
    args = parse_args()
    if not args.script and not args.text:
        print("Error: Provide --script <script.json> or --text <narration>.", file=sys.stderr)
        sys.exit(1)
    require_binary("ffmpeg")
    require_binary("ffprobe")
    spec = None
    base_dir = Path.cwd()
    if args.script:
        script_path = args.script.resolve()
        if not script_path.is_file():
            print(f"Error: Script file not found: {script_path}", file=sys.stderr)
            sys.exit(1)
        spec = json.loads(script_path.read_text(encoding="utf-8-sig"))
        base_dir = script_path.parent
    output_mp3 = args.output.resolve() if args.output else (base_dir / "voiceover.mp3").resolve()
    subtitles_path = (
        args.subtitles.resolve() if args.subtitles else (base_dir / "subtitles.json").resolve()
    )
    voice = extract_voice_setting(spec, args.voice, "voice", DEFAULT_VOICE)
    rate = extract_voice_setting(spec, args.rate, "rate", "+0%")
    pitch = extract_voice_setting(spec, args.pitch, "pitch", "+0Hz")
    volume = extract_voice_setting(spec, args.volume, "volume", "+0%")
    max_words = max(1, args.max_words)
    if args.keep_temp:
        temp_dir = output_mp3.parent / ".voice_tmp"
        temp_dir.mkdir(parents=True, exist_ok=True)
        temp_ctx = None
    else:
        temp_ctx = tempfile.TemporaryDirectory(prefix="aivideo_voice_")
        temp_dir = Path(temp_ctx.name)
    try:
        result = None
        if args.text:
            total_duration = float(spec["duration"]) if spec and spec.get("duration") else None
            result = generate_from_text(
                args.text.strip(),
                total_duration,
                temp_dir,
                output_mp3,
                voice,
                rate,
                volume,
                pitch,
                max_words,
                args.lead_in,
                args.strict_fit,
            )
        elif spec:
            scenes, total_duration = resolve_scene_windows(spec, args.lead_in)
            result = generate_from_scenes(
                scenes,
                total_duration,
                temp_dir,
                output_mp3,
                voice,
                rate,
                volume,
                pitch,
                max_words,
                args.strict_fit,
            )
            if result is None:
                full_text = extract_narration_text(spec)
                if not full_text:
                    raise RuntimeError(
                        "No narration text found in script.json scenes or top-level narration/voiceover field."
                    )
                result = generate_from_text(
                    full_text,
                    total_duration if total_duration > 0 else None,
                    temp_dir,
                    output_mp3,
                    voice,
                    rate,
                    volume,
                    pitch,
                    max_words,
                    args.lead_in,
                    args.strict_fit,
                )
        final_duration = probe_duration(output_mp3)
        subtitles_payload = {
            "source": "edge-tts",
            "timingSources": result["timingSources"],
            "voice": voice,
            "rate": rate,
            "pitch": pitch,
            "duration": round(final_duration, 4),
            "segments": result["segments"],
            "words": result["words"],
        }
        subtitles_path.parent.mkdir(parents=True, exist_ok=True)
        subtitles_path.write_text(
            json.dumps(subtitles_payload, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        summary = {
            "ok": True,
            "audio": str(output_mp3),
            "subtitles": str(subtitles_path),
            "voice": voice,
            "duration": round(final_duration, 4),
            "scenes": result["sceneCount"],
            "segments": len(result["segments"]),
            "words": len(result["words"]),
            "timingSources": result["timingSources"],
            "warnings": result["warnings"],
        }
        print(json.dumps(summary, indent=2))
        if result["warnings"]:
            for warning in result["warnings"]:
                print(f"Warning: {warning}", file=sys.stderr)
    finally:
        if temp_ctx is not None:
            temp_ctx.cleanup()


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"Error: {exc}", file=sys.stderr)
        sys.exit(1)
