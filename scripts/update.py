import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent

steps = [[sys.executable, str(HERE / "fetch_videos.py"), *sys.argv[1:]]]
for step in steps:
    if subprocess.run(step).returncode != 0:
        sys.exit(1)
