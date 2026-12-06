import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TRADES = ROOT / "data" / "trades.json"
VIDEOS = ROOT / "data" / "videos.json"

STATUS = {"taken", "planned", "reviewed"}
OUTCOME = {"win", "loss", "scratch", "open", "not-taken", "unknown"}
CONFIDENCE = {"stated", "partial", "inferred"}
DIRECTION = {"long", "short"}
FIELDS = ["id", "ticker", "market", "direction", "status", "trader", "entryDate", "entryPrice",
          "stopPrice", "triggerLevel", "exits", "positionSize", "riskPercent", "setup", "thesis",
          "outcome", "outcomeStated", "rMultiple", "pnlStated", "sources", "confidence", "notes", "priceCheck"]


def main():
    videos = {v["id"]: v for v in json.loads(VIDEOS.read_text())}
    trades = json.loads(TRADES.read_text())
    errors = []
    seen = set()
    for t in trades:
        tid = t.get("id")
        if tid in seen:
            errors.append(f"{tid}: duplicate id")
        seen.add(tid)
        for key, allowed in (("status", STATUS), ("outcome", OUTCOME), ("confidence", CONFIDENCE), ("direction", DIRECTION)):
            if t.get(key) not in allowed:
                errors.append(f"{tid}: bad {key} {t.get(key)!r}")
        if t.get("status") != "reviewed":
            t["trader"] = "Martin Luk"
        if not t.get("sources"):
            errors.append(f"{tid}: no sources")
        for s in t.get("sources", []):
            v = videos.get(s["videoId"])
            if v is None:
                errors.append(f"{tid}: unknown video {s['videoId']}")
                continue
            ts = int(s["timestampSeconds"])
            s.update({
                "videoTitle": v["title"],
                "videoType": v["type"],
                "date": v["uploadDate"],
                "timestampSeconds": ts,
                "url": f"https://www.youtube.com/watch?v={v['id']}&t={ts}s",
            })
        t["sources"].sort(key=lambda s: (s["date"] or "", s["timestampSeconds"]))
        for k in FIELDS:
            t.setdefault(k, None)
    trades.sort(key=lambda t: (t["entryDate"] or t["sources"][0]["date"] or "", t["id"]))
    ordered = [{k: t[k] for k in FIELDS} for t in trades]
    TRADES.write_text(json.dumps(ordered, indent=2, ensure_ascii=False) + "\n")
    for e in errors:
        print(e)
    print(f"{len(trades)} trades, {len(errors)} errors")
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
