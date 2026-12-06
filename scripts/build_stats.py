import json
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
trades = json.loads((ROOT / "data/trades.json").read_text())
basis = [t for t in trades if t["status"] == "taken" and t["outcomeStated"]]


def summarize(rows):
    c = Counter(t["outcome"] for t in rows)
    decided = c["win"] + c["loss"]
    rs = [t["rMultiple"] for t in rows if isinstance(t.get("rMultiple"), (int, float))]
    return {
        "trades": len(rows),
        "wins": c["win"],
        "losses": c["loss"],
        "scratches": c["scratch"],
        "winRate": round(c["win"] / decided, 4) if decided else None,
        "tradesWithR": len(rs),
        "avgR": round(sum(rs) / len(rs), 2) if rs else None,
        "totalR": round(sum(rs), 2) if rs else None,
    }


def grouped(key):
    g = defaultdict(list)
    for t in basis:
        g[key(t)].append(t)
    return {k: summarize(v) for k, v in sorted(g.items(), key=lambda kv: str(kv[0]))}


def month(t):
    d = t.get("entryDate") or next((e["date"] for e in t["exits"] if e.get("date")), None)
    return d[:7] if d else "undated"


stats = {
    "basis": "status taken and outcomeStated true",
    "allTrades": len(trades),
    "byStatus": dict(Counter(t["status"] for t in trades)),
    "takenByOutcome": dict(Counter(t["outcome"] for t in trades if t["status"] == "taken")),
    "caveat": "He names stop-outs far more often than wins. Most exits into strength or weakness carry no stated result, so those trades sit under unknown and the stated-outcome win rate understates his real one.",
    "overall": summarize(basis),
    "byDirection": grouped(lambda t: t["direction"]),
    "byMonth": grouped(month),
    "byTicker": {k: v for k, v in grouped(lambda t: t["ticker"]).items() if v["trades"] >= 3},
}
(ROOT / "data/stats.json").write_text(json.dumps(stats, indent=2) + "\n")
o = stats["overall"]
print(f"{o['trades']} trades in stats: {o['wins']} wins, {o['losses']} losses, {o['scratches']} scratches, win rate {o['winRate']}")
