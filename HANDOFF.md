# Blotter handoff

Unofficial archive of every trade Martin Luk takes, plans or reviews on YouTube (@martinlukkt).

## Current phase

Phase 3 in progress. Pilot approved. Videos are processed oldest first in batches of about 10; `python3 scripts/trade_ops.py todo` lists what's left. After the 98 captioned streams, the 18 without captions get Whisper transcripts on the user's PC (`scripts/transcribe_missing.py`) and are extracted last.

## Decisions (Phase 0)

- Deploy: GitHub Pages at kaorii-ako.github.io/blotter.
- Stack: Astro with React islands. TanStack Table for the log, lightweight-charts for candles and the R equity curve, hand-rolled SVG calendar heatmap. Prices are fetched at build time into static JSON.
- Look: dark terminal layout with old-money materials. Warm near-black with a green/brown tint, ivory text, brass/amber as the only accent, a restrained serif only for page titles and methodology prose. Mono and grotesk for data.
- Trade extraction runs in a Claude Code session, not through the API. The update script fetches videos and transcripts; then ask Claude Code to extract trades from the new transcripts.
- The repo is private, so transcripts are committed.
- Cloud environment `blotter` allows www.youtube.com and Yahoo Finance hosts.

## Done

- Channel listing works: 114 streams, 2 uploads, no Shorts tab.
- scripts/fetch_videos.py: lists tabs, then per video makes two yt-dlp passes: metadata first, then one caption track. It takes manual English subs if present, else the original English auto-captions (`en-orig`). The plain `en` auto track is usually a machine translation, and YouTube's translation endpoint answers with HTTP 429, so it is never requested. The method comes from bradautomates/claude-video. VTT is converted to data/transcripts/<id>.txt, and progress is cached in data/videos.json.
- scripts/vtt_to_text.py: merges rolling auto-caption lines and groups them into 20-second timestamped segments.

## Open questions

- Extraction rules (approved): `outcomeStated` is true only when he says the result for that trade, and stats use only these. Each attempt on a name is its own row. Setups he points out but didn't trade are recorded as status `reviewed`, trader `example`, with his reasoning in the thesis.
- Per-video ops go through `python3 scripts/trade_ops.py apply ops.json` (add, update, addSources, addExits, appendNotes), then `normalize_trades.py` and `check_prices.py`. `trade_ops.py open` lists trades still open.
- `data/period_stats.json` holds account-level figures he states (monthly and yearly returns, drawdowns, trade counts) that don't belong to one trade.
- 18 of 116 videos have no usable English captions:
  - 15 have no auto-captions at all: 7NKlKaRIW9g, FZkEYHznIKM, LcGmyo5ASt4, j-aVxAC5bWo, DkTMrA2_9Ts, 5bvxZzfFS3Q, f6w0PgDU8Rk, 0txFOZX96Hg, oaftA_3Hsu4, DaHgSqj8AWA, G3oc-Dv6Izs, EhTGyU44w9M, ghIBr65FY_I, I8QnaZwg7Qw, D6QDpPb2Pvg.
  - 3 were captioned in the wrong language because YouTube misdetected his speech: cxh5np47P9w (Filipino), soTk48wKouE and xZ5LigAsWec (Russian).
  - Fixing them means transcribing the audio (e.g. Whisper). Audio comes from *.googlevideo.com, which the cloud environment cannot allow (no wildcards), so that would run on a home machine.
- Cookies are at .secrets/cookies.txt (gitignored, this container only). Fetching worked with them; untested without.

## Pilot (Phase 2)

Videos: 56ECvN_79n0 (Oct trades, 25 Nov 2025), oxkdLQZoef0 (CAR short, 8 Apr 2026), px4qapfqQ9E (CAR absolute cinema, 21 Apr 2026).

## Trade extraction

Trades are written by hand in a Claude Code session into data/trades.json. Sources only need videoId and timestampSeconds. Then:

```
python scripts/normalize_trades.py   # validates, fills video title/type/date/url, sorts
python scripts/check_prices.py       # flags entry/exit prices outside the day's high-low (0.5% tolerance)
```

## Rerun the pipeline

```
python3 -m venv .venv && source .venv/bin/activate
pip install -r scripts/requirements.txt
python scripts/update.py                     # list channel, fetch anything new
python scripts/update.py --limit 5           # try a few first
python scripts/update.py --only <videoId>    # refetch one video
python scripts/update.py --retry-missing     # retry videos that had no subtitles
```

Missing transcripts (home machine with a GPU or patience):

```
pip install -r scripts/requirements-whisper.txt
python scripts/transcribe_missing.py
```

Cookies: put the file at .secrets/cookies.txt or set BLOTTER_COOKIES=/path/to/cookies.txt. yt-dlp uses Node as its JS runtime.

Raw VTT files are cached in data/.cache/vtt (gitignored). A video is skipped on rerun once videos.json has a transcriptSource for it.
