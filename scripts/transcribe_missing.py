import argparse
import json
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fetch_videos import CACHE, TRANSCRIPTS, DEFAULT_COOKIES, load_videos, save_videos, ytdlp_base
from vtt_to_text import segment

AUDIO = CACHE / "audio"


def pick_device():
    try:
        import ctranslate2
        if ctranslate2.get_cuda_device_count() > 0:
            return "cuda", "float16", "large-v3"
    except Exception:
        pass
    return "cpu", "int8", "small.en"


def download_audio(vid, cookies):
    AUDIO.mkdir(parents=True, exist_ok=True)
    existing = list(AUDIO.glob(f"{vid}.*"))
    if existing:
        return existing[0]
    res = subprocess.run(ytdlp_base(cookies) + [
        "-f", "bestaudio", "-o", f"{AUDIO}/%(id)s.%(ext)s",
        f"https://www.youtube.com/watch?v={vid}",
    ])
    if res.returncode != 0:
        return None
    found = list(AUDIO.glob(f"{vid}.*"))
    return found[0] if found else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cookies", default=DEFAULT_COOKIES)
    ap.add_argument("--model")
    ap.add_argument("--only", nargs="*", default=[])
    ap.add_argument("--keep-audio", action="store_true")
    args = ap.parse_args()

    from faster_whisper import WhisperModel

    device, compute, default_model = pick_device()
    model_name = args.model or default_model
    print(f"model {model_name} on {device}")
    model = WhisperModel(model_name, device=device, compute_type=compute)

    videos = load_videos()
    if args.only:
        todo = [v for v in videos.values() if v["id"] in args.only]
    else:
        todo = [v for v in videos.values() if v.get("transcriptSource") == "none"]
    print(f"to transcribe: {len(todo)}")
    for i, v in enumerate(todo, 1):
        audio = download_audio(v["id"], args.cookies)
        if audio is None:
            print(f"[{i}/{len(todo)}] {v['id']} audio download failed")
            continue
        segments, _ = model.transcribe(str(audio), language="en", vad_filter=True)
        lines = []
        for seg in segments:
            text = seg.text.strip()
            if text:
                lines.append((int(seg.start), text))
            print(f"\r[{i}/{len(todo)}] {v['id']} {int(seg.end)}s / {v.get('duration')}s", end="", flush=True)
        out = segment(lines)
        (TRANSCRIPTS / f"{v['id']}.txt").write_text("\n".join(out) + "\n", encoding="utf-8")
        v.update({
            "transcript": f"data/transcripts/{v['id']}.txt",
            "transcriptSource": "whisper",
            "transcriptLang": "en",
            "transcriptModel": model_name,
            "transcriptSegments": len(out),
        })
        save_videos(videos)
        if not args.keep_audio:
            audio.unlink()
        print(f"\n[{i}/{len(todo)}] {v['id']} done, {len(out)} segments")


if __name__ == "__main__":
    main()
