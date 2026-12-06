import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent

steps = [
    [sys.executable, str(HERE / "fetch_videos.py"), *sys.argv[1:]],
    [sys.executable, str(HERE / "normalize_trades.py")],
    [sys.executable, str(HERE / "build_stats.py")],
    [sys.executable, str(HERE / "fetch_prices.py")],
]
for step in steps:
    if subprocess.run(step).returncode != 0:
        sys.exit(1)
