import argparse
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from vtt_to_text import convert

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
VIDEOS_JSON = DATA / "videos.json"
TRANSCRIPTS = DATA / "transcripts"
CACHE = DATA / ".cache"
VTT_DIR = CACHE / "vtt"
CHANNEL = "https://www.youtube.com/@martinlukkt"
TABS = {"streams": "stream", "videos": "upload", "shorts": "short"}
DEFAULT_COOKIES = ROOT / ".secrets" / "cookies.txt"


def ytdlp_base(cookies):
    cmd = ["yt-dlp", "--js-runtimes", "node", "--sleep-requests", "1", "--sleep-interval", "2"]
    if cookies and Path(cookies).exists():
        cmd += ["--cookies", str(cookies)]
    return cmd


def list_tab(tab, cookies):
    cmd = ytdlp_base(cookies) + ["--flat-playlist", "--print", "%(id)s\t%(title)s\t%(duration)s", f"{CHANNEL}/{tab}"]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0 and "does not have a" in res.stderr:
        return []
    if res.returncode != 0:
        raise RuntimeError(f"listing {tab} failed:\n{res.stderr[-2000:]}")
    rows = []
    for line in res.stdout.splitlines():
        parts = line.split("\t")
        if len(parts) == 3:
            rows.append(parts)
    return rows


def load_videos():
    if VIDEOS_JSON.exists():
        return {v["id"]: v for v in json.loads(VIDEOS_JSON.read_text())}
    return {}


def save_videos(videos):
    ordered = sorted(videos.values(), key=lambda v: (v.get("uploadDate") or "", v["id"]), reverse=True)
    VIDEOS_JSON.write_text(json.dumps(ordered, indent=2, ensure_ascii=False) + "\n")


def iso_date(yyyymmdd):
    if not yyyymmdd or len(yyyymmdd) != 8:
        return None
    return f"{yyyymmdd[:4]}-{yyyymmdd[4:6]}-{yyyymmdd[6:]}"


def choose_track(info):
    manual = info.get("subtitles") or {}
    auto = info.get("automatic_captions") or {}
    for lang in ("en", "en-US", "en-GB"):
        if lang in manual:
            return "manual", lang
    if "en-orig" in auto:
        return "auto", "en-orig"
    if "en" in auto and not any("tlang=" in (f.get("url") or "") for f in auto["en"]):
        return "auto", "en"
    return None, None


def fetch_one(video, cookies):
    vid = video["id"]
    tmp = CACHE / "tmp"
    tmp.mkdir(parents=True, exist_ok=True)
    VTT_DIR.mkdir(parents=True, exist_ok=True)
    info_path = tmp / f"{vid}.info.json"
    res = subprocess.run(ytdlp_base(cookies) + [
        "--skip-download", "--ignore-no-formats-error",
        "--no-write-subs", "--no-write-auto-subs",
        "--write-info-json", "--no-write-playlist-metafiles",
        "-o", f"infojson:{tmp}/%(id)s.%(ext)s",
        f"https://www.youtube.com/watch?v={vid}",
    ], capture_output=True, text=True)
    if res.returncode != 0 or not info_path.exists():
        err = res.stderr.strip().splitlines()
        video["fetchError"] = err[-1] if err else "unknown error"
        return False
    info = json.loads(info_path.read_text())
    video.update({
        "title": info.get("title") or video["title"],
        "uploadDate": iso_date(info.get("release_date") or info.get("upload_date")),
        "duration": info.get("duration") or video.get("duration"),
        "liveStatus": info.get("live_status"),
    })
    if info.get("live_status") in ("was_live", "is_live", "post_live"):
        video["type"] = "stream"

    source, lang = choose_track(info)
    if source is None:
        info_path.unlink()
        video.pop("fetchError", None)
        video.update({"transcript": None, "transcriptSource": "none", "transcriptLang": None})
        return True

    res = subprocess.run(ytdlp_base(cookies) + [
        "--load-info-json", str(info_path),
        "--skip-download", "--ignore-no-formats-error",
        "--write-subs" if source == "manual" else "--write-auto-subs",
        "--sub-langs", f"-all,^{lang}$", "--sub-format", "vtt",
        "-o", f"subtitle:{VTT_DIR}/%(id)s.%(ext)s",
    ], capture_output=True, text=True)
    info_path.unlink()
    vtt = VTT_DIR / f"{vid}.{lang}.vtt"
    if res.returncode != 0 or not vtt.exists():
        err = res.stderr.strip().splitlines()
        video["fetchError"] = err[-1] if err else "subtitle file missing"
        return False
    video.pop("fetchError", None)
    lines = convert(vtt, TRANSCRIPTS / f"{vid}.txt")
    video.update({
        "transcript": f"data/transcripts/{vid}.txt",
        "transcriptSource": source,
        "transcriptLang": lang,
        "transcriptSegments": lines,
    })
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cookies", default=os.environ.get("BLOTTER_COOKIES", DEFAULT_COOKIES))
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--only", nargs="*", default=[])
    ap.add_argument("--retry-missing", action="store_true")
    args = ap.parse_args()

    if not shutil.which("yt-dlp"):
        sys.exit("yt-dlp not found; pip install -r scripts/requirements.txt")
    DATA.mkdir(exist_ok=True)
    TRANSCRIPTS.mkdir(parents=True, exist_ok=True)

    videos = load_videos()
    for tab, vtype in TABS.items():
        rows = list_tab(tab, args.cookies)
        print(f"{tab}: {len(rows)}")
        for vid, title, duration in rows:
            if vid not in videos:
                videos[vid] = {
                    "id": vid,
                    "title": title,
                    "type": vtype,
                    "uploadDate": None,
                    "duration": int(float(duration)) if duration not in ("NA", "None", "") else None,
                    "url": f"https://www.youtube.com/watch?v={vid}",
                }
            elif vtype == "short":
                videos[vid]["type"] = "short"
    save_videos(videos)

    def needs(v):
        if args.only:
            return v["id"] in args.only
        if "transcriptSource" not in v:
            return True
        return args.retry_missing and v["transcriptSource"] == "none"

    todo = [v for v in videos.values() if needs(v)]
    if args.limit:
        todo = todo[: args.limit]
    print(f"to fetch: {len(todo)} of {len(videos)}")
    failures = 0
    for i, v in enumerate(todo, 1):
        ok = fetch_one(v, args.cookies)
        status = v.get("transcriptSource") if ok else f"FAILED: {v.get('fetchError')}"
        print(f"[{i}/{len(todo)}] {v['id']} {v.get('uploadDate')} {v['type']} {status}", flush=True)
        save_videos(videos)
        if not ok:
            failures += 1
            if "not a bot" in (v.get("fetchError") or "") or "429" in (v.get("fetchError") or ""):
                sys.exit("YouTube is blocking requests (bot check / rate limit). Stopping.")
        time.sleep(2)
    print(f"done. failures: {failures}")


if __name__ == "__main__":
    main()
