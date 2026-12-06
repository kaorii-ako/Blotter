import json
from datetime import date, timedelta
from pathlib import Path

import yfinance as yf

ROOT = Path(__file__).resolve().parent.parent
TRADES = ROOT / "data" / "trades.json"


_splits = {}


def split_factor(ticker, day):
    if ticker not in _splits:
        s = yf.Ticker(ticker).splits
        _splits[ticker] = [(idx.date(), float(r)) for idx, r in s.items()]
    factor = 1.0
    for d, ratio in _splits[ticker]:
        if d > date.fromisoformat(day):
            factor *= ratio
    return factor


def day_range(ticker, day):
    d = date.fromisoformat(day)
    df = yf.download(ticker, start=d.isoformat(), end=(d + timedelta(days=1)).isoformat(),
                     progress=False, auto_adjust=False, multi_level_index=False)
    if df.empty:
        return None
    row = df.iloc[0]
    f = split_factor(ticker, day)
    return float(row["Low"]) * f, float(row["High"]) * f


def main():
    trades = json.loads(TRADES.read_text())
    flagged = 0
    for t in trades:
        checks = []
        if t["ticker"] and t["entryDate"] and t["entryPrice"] is not None:
            checks.append(("entry", t["entryDate"], t["entryPrice"]))
        for i, x in enumerate(t["exits"] or []):
            if t["ticker"] and x.get("date") and x.get("price") is not None:
                checks.append((f"exit{i + 1}", x["date"], x["price"]))
        if not checks:
            t["priceCheck"] = None
            continue
        results = []
        for label, day, price in checks:
            rng = day_range(t["ticker"], day)
            if rng is None:
                results.append({"field": label, "date": day, "price": price, "low": None, "high": None, "ok": None})
                continue
            low, high = rng
            ok = low * 0.995 <= price <= high * 1.005
            results.append({"field": label, "date": day, "price": price, "low": round(low, 4), "high": round(high, 4), "ok": ok})
            if not ok:
                flagged += 1
        t["priceCheck"] = results
        for r in results:
            mark = "OK " if r["ok"] else ("?? " if r["ok"] is None else "OUT")
            print(f"{mark} {t['id']} {r['field']} {r['date']} {r['price']} range {r['low']}-{r['high']}")
    TRADES.write_text(json.dumps(trades, indent=2, ensure_ascii=False) + "\n")
    print(f"flagged: {flagged}")


if __name__ == "__main__":
    main()
