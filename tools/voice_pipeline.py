#!/usr/bin/env python3
"""Voiceover orchestration & QC wrapper around gemini_tts.mjs + edgeloud.py.

Usage:
  python3 tools/voice_pipeline.py <dir> [--step all|tts|qa|align|build|qc]
                                        [--env PATH/.env] [--only a,b]
                                        [--force] [--dry-run] [--allow-digits]

Workflow:
  1. Pre-check script.json (schema, speaker limits, duplicate IDs, and Arabic TTS
     raw-digit guard so numbers/years are written as vowelled Arabic words).
  2. Delegate tts / qa / align / build / all to tools/gemini_tts.mjs.
  3. After build (or on --step qc), run tools/edgeloud.py on timing.json + voice/
     to flag any cut edge that clips a first or last syllable.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

try:
    from common import find_ffmpeg, find_node, has_arabic_with_raw_digits
except ImportError:
    import shutil

    _ARABIC_RE = re.compile(r"[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]")
    _DIGIT_RE = re.compile(r"[0-9٠-٩۰-۹]+")

    def has_arabic_with_raw_digits(text: str) -> list[str]:
        if not isinstance(text, str) or not _ARABIC_RE.search(text):
            return []
        return _DIGIT_RE.findall(text)

    def find_node(required: bool = False):
        found = os.environ.get("NODE") or shutil.which("node")
        if not found and required:
            raise FileNotFoundError("Node.js not found")
        return found

    def find_ffmpeg(required: bool = False):
        found = os.environ.get("FFMPEG") or shutil.which("ffmpeg")
        if not found and required:
            raise FileNotFoundError("ffmpeg not found")
        return found


def precheck_script(project_dir: Path, allow_digits: bool = False) -> tuple[list[str], list[str]]:
    """Validate script.json and flag raw digits inside Arabic TTS lines."""
    errors: list[str] = []
    warnings: list[str] = []

    script_path = project_dir / "script.json"
    if not script_path.is_file():
        errors.append(f"Missing script.json in {project_dir}")
        return errors, warnings

    try:
        data = json.loads(script_path.read_text(encoding="utf-8"))
    except Exception as exc:
        errors.append(f"Invalid JSON in {script_path}: {exc}")
        return errors, warnings

    voices = data.get("voices")
    requests = data.get("requests")
    if not isinstance(voices, dict) or not voices:
        errors.append("script.json: 'voices' must be a non-empty object mapping speaker -> {voice, style}.")
    if not isinstance(requests, list) or not requests:
        errors.append("script.json: 'requests' must be a non-empty list of TTS batches.")
        return errors, warnings

    seen_ids: set[str] = set()
    digit_hits: list[str] = []

    for ri, req in enumerate(requests):
        req_id = str(req.get("id") or f"req-{ri}")
        lines = req.get("lines")
        if not isinstance(lines, list) or not lines:
            errors.append(f"request '{req_id}': missing non-empty 'lines' array.")
            continue

        speakers = set()
        for li, line in enumerate(lines):
            lid = str(line.get("id") or f"{req_id}_L{li}")
            who = line.get("who")
            text = line.get("text", "")
            if lid in seen_ids:
                errors.append(f"Duplicate line id '{lid}' in request '{req_id}'.")
            seen_ids.add(lid)

            if isinstance(voices, dict) and who not in voices:
                errors.append(f"Line '{lid}' (request '{req_id}'): unknown speaker '{who}'.")
            if who:
                speakers.add(who)

            if not isinstance(text, str) or not text.strip():
                errors.append(f"Line '{lid}' (request '{req_id}'): empty text.")
                continue

            raw_digits = has_arabic_with_raw_digits(text)
            if raw_digits:
                digit_hits.append(
                    f"  - [{req_id}/{lid}] digits {raw_digits} in: \"{text[:72]}\""
                )

        if len(speakers) > 2:
            errors.append(
                f"request '{req_id}': {len(speakers)} speakers ({sorted(speakers)}). "
                "Gemini multi-speaker TTS supports at most 2 speakers per request — split it."
            )

    if digit_hits:
        msg = (
            "Raw digits detected in Arabic TTS line(s)! Gemini Arabic TTS frequently misreads digits/years.\n"
            + "\n".join(digit_hits)
            + "\n  Fix: rewrite digits in script.json as vowelled Arabic words "
            "(e.g. '1954' -> 'ألفٍ وتسعمِئةٍ وأربعٍ وخمسين', '3' -> 'الثّالِثة').\n"
            "  (Keep Western 0-9 digits on-screen in video_plan.json / captions; pass --allow-digits to bypass.)"
        )
        if allow_digits:
            warnings.append(msg)
        else:
            errors.append(msg)

    return errors, warnings


def run_edgeloud(project_dir: Path) -> int:
    """Run tools/edgeloud.py on <dir>/timing.json and <dir>/voice/ to detect clipped cut edges."""
    timing_path = project_dir / "timing.json"
    voice_dir = project_dir / "voice"
    edgeloud_py = TOOLS_DIR / "edgeloud.py"

    if not timing_path.is_file():
        print(f"[qc] No timing.json in {project_dir}; skipping edgeloud check.")
        return 0
    if not voice_dir.is_dir():
        print(f"[qc] No voice/ directory in {project_dir}; skipping edgeloud check.")
        return 0

    print(f"[qc] Running edgeloud.py on {timing_path} ...")
    res = subprocess.run(
        [sys.executable, str(edgeloud_py), str(timing_path), str(voice_dir)],
        capture_output=True,
        text=True,
    )
    if res.stdout:
        print(res.stdout.rstrip())
    if res.stderr:
        print(res.stderr.rstrip(), file=sys.stderr)

    if res.returncode != 0:
        return res.returncode

    m = re.search(r"(\d+)\s+loud at a cut", res.stdout or "")
    if m and int(m.group(1)) > 0:
        print(
            f"[qc] WARNING: {m.group(1)} take(s) have loud audio right at the cut edge.\n"
            "     Inspect pauses with `python3 tools/pauses.py voice/req-<id>.wav <from> <to>` "
            "and adjust voice/align-<id>.json, then re-run `--step build`."
        )
        return 2
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(
        description="Voiceover TTS & QC pipeline wrapper (gemini_tts.mjs + digit guard + edgeloud.py)."
    )
    ap.add_argument("dir", help="Project directory containing script.json")
    ap.add_argument(
        "--step",
        default="all",
        choices=["all", "tts", "qa", "align", "build", "qc"],
        help="Pipeline step to run (default: all)",
    )
    ap.add_argument("--env", help="Path to .env file with GEMINI_API_KEY")
    ap.add_argument("--only", help="Comma-separated request IDs to process")
    ap.add_argument("--force", action="store_true", help="Regenerate existing audio/alignment files")
    ap.add_argument("--dry-run", action="store_true", help="Preview requests without calling Gemini API")
    ap.add_argument(
        "--allow-digits",
        action="store_true",
        help="Allow raw digits inside Arabic TTS lines (downgrade error to warning)",
    )
    args = ap.parse_args()

    project_dir = Path(args.dir).resolve()
    if not project_dir.is_dir():
        print(f"ERROR: directory not found: {project_dir}", file=sys.stderr)
        return 1

    # Step 1: Pre-check script.json
    errors, warnings = precheck_script(project_dir, allow_digits=args.allow_digits)
    for w in warnings:
        print(f"WARN: {w}", file=sys.stderr)
    if errors:
        for e in errors:
            print(f"FAIL: {e}", file=sys.stderr)
        return 1
    print(f"[precheck] OK: {project_dir / 'script.json'}")

    # QC-only step runs pre-check + edgeloud without invoking Node/Gemini
    if args.step == "qc":
        rc = run_edgeloud(project_dir)
        return 0 if rc == 0 else 1

    # Step 2: Run tools/gemini_tts.mjs
    node_bin = find_node(required=False)
    if not node_bin:
        print("ERROR: Node.js not found. Install Node 18+ or set NODE=/path/to/node.", file=sys.stderr)
        return 1

    tts_mjs = TOOLS_DIR / "gemini_tts.mjs"
    cmd = [node_bin, str(tts_mjs), args.step, "--dir", str(project_dir)]
    if args.env:
        cmd.extend(["--env", str(Path(args.env).resolve())])
    if args.only:
        cmd.extend(["--only", args.only])
    if args.force:
        cmd.append("--force")
    if args.dry_run:
        cmd.append("--dry-run")

    env = os.environ.copy()
    ff_bin = find_ffmpeg(required=False)
    if ff_bin and not env.get("FFMPEG"):
        env["FFMPEG"] = ff_bin

    print(f"[tts] Running: {' '.join(cmd)}")
    res = subprocess.run(cmd, env=env)
    if res.returncode != 0:
        return res.returncode

    # Step 3: Automatic edgeloud.py QC after build/all
    if args.step in ("build", "all") and not args.dry_run:
        rc = run_edgeloud(project_dir)
        if rc != 0:
            return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
