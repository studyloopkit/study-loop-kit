#!/usr/bin/env python3
"""Pauses (silencedetect) of a recording between two times.

Usage: python3 pauses.py <file.wav> <from> <to> [noise_dB=-40] [min_s=0.12]
Line boundaries sit in the long pauses (TTS leaves ~0.5-1.2 s between lines, ~0.2-0.4 s at commas).
"""
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path


def _find_ffmpeg() -> str:
    try:
        from common import find_ffmpeg
        found = find_ffmpeg()
        if found:
            return found
    except Exception:
        pass
    for c in (
        os.environ.get("FFMPEG"),
        shutil.which("ffmpeg"),
        "/opt/homebrew/bin/ffmpeg",
        "/usr/local/bin/ffmpeg",
        str(Path(__file__).resolve().parent.parent / "bin/ffmpeg"),
    ):
        if c and os.path.exists(c):
            return c
    return "ffmpeg"


def main() -> None:
    if len(sys.argv) < 4:
        raise SystemExit("Usage: python3 pauses.py <file.wav> <from> <to> [noise_dB=-40] [min_s=0.12]")
    ff = _find_ffmpeg()
    f, a, b = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
    nz = sys.argv[4] if len(sys.argv) > 4 else "-40"
    d = sys.argv[5] if len(sys.argv) > 5 else "0.12"
    log = subprocess.run(
        [ff, "-nostdin", "-i", f, "-af", f"silencedetect=noise={nz}dB:d={d}", "-f", "null", "-"],
        capture_output=True,
        text=True,
    ).stderr
    sil = [
        (float(x), float(y))
        for x, y in zip(re.findall(r"silence_start: ([\d.]+)", log), re.findall(r"silence_end: ([\d.]+)", log))
    ]
    print(" ".join(f"{s:.2f}-{e:.2f}({e - s:.2f})" for s, e in sil if e > a and s < b))


if __name__ == "__main__":
    main()
