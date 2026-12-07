import json
from datetime import date, timedelta
from pathlib import Path

import yfinance as yf

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data/prices"
OUT.mkdir(exist_ok=True)
trades = json.loads((ROOT / "data/trades.json").read_text())


def dates(t):
    ds = [t.get("entryDate")] + [e.get("date") for e in t["exits"]] + [s.get("date") for s in t["sources"]]
    return [d for d in ds if d]


spans = {}
for t in trades:
    if not t["ticker"] or t["ticker"] == "UNKNOWN" or not dates(t):
        continue
    lo, hi = min(dates(t)), max(dates(t))
    a, b = spans.get(t["ticker"], (lo, hi))
    spans[t["ticker"]] = (min(a, lo), max(b, hi))

today = date.today()
for tk, (lo, hi) in sorted(spans.items()):
    start = date.fromisoformat(lo) - timedelta(days=400)
    end = min(date.fromisoformat(hi) + timedelta(days=45), today)
    try:
        h = yf.Ticker(tk).history(start=start.isoformat(), end=end.isoformat(), auto_adjust=False)
    except Exception as e:
        print("fail", tk, e)
        continue
    if h.empty:
        print("empty", tk)
        continue
    bars = [
        {"time": i.strftime("%Y-%m-%d"), "open": round(r.Open, 4), "high": round(r.High, 4), "low": round(r.Low, 4), "close": round(r.Close, 4), "volume": int(r.Volume)}
        for i, r in h.iterrows()
    ]
    (OUT / f"{tk}.json").write_text(json.dumps(bars, separators=(",", ":")))
    print(tk, len(bars))
