import html
import re
import sys
from pathlib import Path

CUE_TIME = re.compile(r"^(\d{2}):(\d{2}):(\d{2})\.(\d{3})\s+-->\s+")
TAG = re.compile(r"<[^>]+>")
SEGMENT_SECONDS = 20


def parse_cues(text):
    cues = []
    lines = [l.rstrip("\r") for l in text.splitlines()]
    i = 0
    while i < len(lines):
        m = CUE_TIME.match(lines[i])
        if not m:
            i += 1
            continue
        h, mnt, s, _ = (int(x) for x in m.groups())
        start = h * 3600 + mnt * 60 + s
        i += 1
        body = []
        while i < len(lines) and lines[i] != "":
            body.append(lines[i])
            i += 1
        cues.append((start, body))
    return cues


def clean_line(line):
    line = TAG.sub("", line)
    line = html.unescape(line).replace(" ", " ")
    return re.sub(r"\s+", " ", line).strip()


def dedupe(cues):
    out = []
    last = None
    for start, body in cues:
        for raw in body:
            line = clean_line(raw)
            if not line or line == last:
                continue
            if last and line.startswith(last):
                line = line[len(last):].strip()
                if not line:
                    continue
            out.append((start, line))
            last = clean_line(raw)
    return out


def fmt(seconds):
    return f"{seconds // 3600:02d}:{seconds % 3600 // 60:02d}:{seconds % 60:02d}"


def segment(lines):
    segments = []
    for start, line in lines:
        if segments and start - segments[-1][0] < SEGMENT_SECONDS:
            segments[-1][1].append(line)
        else:
            segments.append((start, [line]))
    return [f"[{fmt(s)}] {' '.join(words)}" for s, words in segments]


def convert(vtt_path, txt_path):
    text = Path(vtt_path).read_text(encoding="utf-8", errors="replace")
    out = segment(dedupe(parse_cues(text)))
    Path(txt_path).write_text("\n".join(out) + "\n", encoding="utf-8")
    return len(out)


if __name__ == "__main__":
    print(convert(sys.argv[1], sys.argv[2]))
