# Blotter handoff

Unofficial archive of every trade Martin Luk takes, plans or reviews on YouTube (@martinlukkt).

## Current phase

Phase 1, collecting sources. Full fetch running.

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

- Cookies are at .secrets/cookies.txt (gitignored, this container only). Fetching worked with them; untested without.

## Rerun the pipeline

```
python3 -m venv .venv && source .venv/bin/activate
pip install -r scripts/requirements.txt
python scripts/update.py                     # list channel, fetch anything new
python scripts/update.py --limit 5           # try a few first
python scripts/update.py --only <videoId>    # refetch one video
python scripts/update.py --retry-missing     # retry videos that had no subtitles
```

Cookies: put the file at .secrets/cookies.txt or set BLOTTER_COOKIES=/path/to/cookies.txt. yt-dlp uses Node as its JS runtime.

Raw VTT files are cached in data/.cache/vtt (gitignored). A video is skipped on rerun once videos.json has a transcriptSource for it.
