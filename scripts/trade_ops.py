import json
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TRADES = ROOT / "data" / "trades.json"
VIDEOS = ROOT / "data" / "videos.json"
LOG = ROOT / "data" / "extracted.json"


def load(p, default):
    return json.loads(p.read_text()) if p.exists() else default


def save(p, data):
    p.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")


def unclear_notes(items):
    out = []
    for u in items:
        sec = u["timestampSeconds"]
        ts = f"{sec // 3600}:{sec % 3600 // 60:02d}:{sec % 60:02d}"
        url = f"https://www.youtube.com/watch?v={u['videoId']}&t={sec}s"
        out.append(f"{url}, {ts}: '{u['said']}' unclear.")
    return " ".join(out)


def add_note(t, text):
    if text:
        t["notes"] = ((t.get("notes") or "") + " " + text).strip()


def apply(ops_path):
    ops = json.loads(Path(ops_path).read_text())
    trades = load(TRADES, [])
    by_id = {t["id"]: t for t in trades}
    for t in ops.get("add", []):
        if t["id"] in by_id:
            sys.exit(f"duplicate id {t['id']}")
        t.setdefault("exits", [])
        t.setdefault("trader", "Martin Luk")
        t.setdefault("market", "US")
        add_note(t, unclear_notes(t.pop("unclear", [])))
        trades.append(t)
        by_id[t["id"]] = t
    for u in ops.get("update", []):
        t = by_id.get(u["id"])
        if t is None:
            sys.exit(f"unknown id {u['id']}")
        t.update(u.get("set", {}))
        t["sources"] = t.get("sources", []) + u.get("addSources", [])
        t["exits"] = (t.get("exits") or []) + u.get("addExits", [])
        add_note(t, u.get("appendNotes"))
        add_note(t, unclear_notes(u.get("unclear", [])))
    save(TRADES, trades)
    log = load(LOG, {})
    for vid in ops.get("videos", []):
        added = sum(1 for t in ops.get("add", []) if any(s["videoId"] == vid for s in t["sources"]))
        updated = sum(1 for u in ops.get("update", []) if any(s["videoId"] == vid for s in u.get("addSources", [])))
        log[vid] = {"extractedOn": date.today().isoformat(), "added": added, "updated": updated}
    save(LOG, log)
    print(f"added {len(ops.get('add', []))}, updated {len(ops.get('update', []))}, total {len(trades)}")


def show_open():
    for t in load(TRADES, []):
        if t["status"] == "reviewed":
            continue
        if t["outcome"] in ("open", "unknown") or t["status"] == "planned":
            last = max((s.get("date") or "") for s in t["sources"])
            print(f"{t['id']:<34} {t['status']:<8} {t['outcome']:<9} entry={t.get('entryPrice')} stop={t.get('stopPrice')} last={last}")


def todo():
    log = load(LOG, {})
    vids = sorted(load(VIDEOS, []), key=lambda v: v.get("uploadDate") or "")
    for v in vids:
        if v.get("transcript") and v["id"] not in log:
            print(v["id"], v["uploadDate"], v.get("duration"), v["title"])


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "apply":
        apply(sys.argv[2])
    elif cmd == "open":
        show_open()
    elif cmd == "todo":
        todo()
