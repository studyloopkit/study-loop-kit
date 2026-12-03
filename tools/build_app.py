#!/usr/bin/env python3
"""
study-loop-kit/tools/build_app.py

Compiles a declarative `app.json` (with `"kind": "study_app"`) into ONE
self-contained, offline-ready, touch-friendly HTML5 interactive study app
that opens directly in any phone, tablet (iPad/Android), or laptop browser
with zero server and zero internet.

CLI:
  python3 tools/build_app.py <app.json> --out <study-app.html> [--link-fonts]
"""

from __future__ import annotations

import argparse
import base64
import html
import json
import os
import sys
from pathlib import Path
from typing import Any

# Resolve sibling tools/ and repo root cleanly with zero hardcoded user paths
TOOLS_DIR = Path(__file__).resolve().parent
KIT_ROOT = TOOLS_DIR.parent
DEFAULT_FONTS_DIR = KIT_ROOT / "assets" / "fonts"

# Optional shared helpers from sibling common.py (with clean standalone fallback)
try:
    if str(TOOLS_DIR) not in sys.path:
        sys.path.insert(0, str(TOOLS_DIR))
    from common import normalize_digits as _common_normalize_digits  # type: ignore
except Exception:
    _common_normalize_digits = None

EASTERN_TO_WESTERN = str.maketrans("٠١٢٣٤٥٦٧٨٩٪", "0123456789%")
WESTERN_TO_EASTERN = str.maketrans("0123456789%", "٠١٢٣٤٥٦٧٨٩٪")


def normalize_digits(text: str, mode: str = "western") -> str:
    if _common_normalize_digits is not None:
        return _common_normalize_digits(text, mode=mode)
    if mode == "eastern":
        return text.translate(WESTERN_TO_EASTERN)
    return text.translate(EASTERN_TO_WESTERN)


def normalize_obj_digits(obj: Any, mode: str = "western") -> Any:
    """Recursively normalize digits in all user-visible string values."""
    if isinstance(obj, str):
        return normalize_digits(obj, mode=mode)
    if isinstance(obj, list):
        return [normalize_obj_digits(item, mode=mode) for item in obj]
    if isinstance(obj, dict):
        out: dict[str, Any] = {}
        # Never mangle hex colors, IDs, or structural keys
        skip_keys = {"id", "bucket", "skill", "color", "kind", "theme", "dir", "lang", "digits", "direction", "type"}
        for k, v in obj.items():
            if k in skip_keys and isinstance(v, str):
                out[k] = v
            else:
                out[k] = normalize_obj_digits(v, mode=mode)
        return out
    return obj


FONT_SPECS = [
    # (family, weight, filename, unicode_range)
    ("Baloo", 700, "baloo-arabic-700.woff2", None),
    ("Baloo", 800, "baloo-arabic-800.woff2", None),
    ("Baloo", 700, "readex-latin-700.woff2", "U+0030-0039, U+0025"),
    ("Baloo", 800, "readex-latin-700.woff2", "U+0030-0039, U+0025"),
    ("Readex", 400, "readex-arabic-400.woff2", None),
    ("Readex", 600, "readex-arabic-600.woff2", None),
    ("Readex", 700, "readex-arabic-700.woff2", None),
    ("Readex", 400, "readex-latin-400.woff2", "U+0000-00FF, U+2000-206F"),
    ("Readex", 600, "readex-latin-600.woff2", "U+0000-00FF, U+2000-206F"),
    ("Readex", 700, "readex-latin-700.woff2", "U+0000-00FF, U+2000-206F"),
    ("JBMono", 700, "jbmono-700.woff2", None),
]


def build_font_css(fonts_dir: Path, out_html: Path, embed: bool = True) -> str:
    """Generate offline @font-face CSS (embedded base64 by default, or relative URLs)."""
    rules: list[str] = []
    cache_b64: dict[str, str] = {}

    for family, weight, filename, urange in FONT_SPECS:
        fpath = fonts_dir / filename
        if not fpath.is_file():
            continue
        if embed:
            if filename not in cache_b64:
                raw = fpath.read_bytes()
                cache_b64[filename] = base64.b64encode(raw).decode("ascii")
            src = f"url('data:font/woff2;base64,{cache_b64[filename]}') format('woff2')"
        else:
            rel = os.path.relpath(fpath, out_html.parent).replace(os.sep, "/")
            src = f"url('{rel}') format('woff2')"
        parts = [
            f"font-family:'{family}'",
            f"src:{src}",
            f"font-weight:{weight}",
            "font-style:normal",
            "font-display:swap",
        ]
        if urange:
            parts.append(f"unicode-range:{urange}")
        rules.append("@font-face{" + ";".join(parts) + ";}")

    return "\n  ".join(rules)


def validate_app_spec(spec: dict[str, Any]) -> list[str]:
    """Validate app.json structure and return list of errors (empty means valid)."""
    errors: list[str] = []
    if not isinstance(spec, dict):
        return ["Top-level JSON must be an object."]
    if spec.get("kind") != "study_app":
        errors.append(f"Expected '\"kind\": \"study_app\"', got {spec.get('kind')!r}.")
    if not spec.get("title"):
        errors.append("Missing required top-level field 'title'.")

    theme = spec.get("theme", "storybook")
    if theme not in ("storybook", "dark_tech", "playful_light"):
        errors.append(f"Invalid theme {theme!r}. Choose 'storybook', 'dark_tech', or 'playful_light'.")

    modes_present = [m for m in ("sort_game", "timeline_game", "flashcards", "quiz_game") if spec.get(m)]
    if not modes_present:
        errors.append("At least one interactive mode ('sort_game', 'timeline_game', 'flashcards', or 'quiz_game') is required.")

    if "sort_game" in spec and spec["sort_game"]:
        sg = spec["sort_game"]
        buckets = sg.get("buckets") or []
        cards = sg.get("cards") or []
        if len(buckets) < 2:
            errors.append("sort_game.buckets must have at least 2 buckets.")
        bucket_ids = {b.get("id") for b in buckets if isinstance(b, dict) and b.get("id")}
        if not cards:
            errors.append("sort_game.cards must not be empty.")
        for i, c in enumerate(cards):
            if c.get("bucket") not in bucket_ids:
                errors.append(f"sort_game.cards[{i}] references unknown bucket {c.get('bucket')!r}.")

    if "timeline_game" in spec and spec["timeline_game"]:
        tg = spec["timeline_game"]
        ms = tg.get("milestones") or []
        if len(ms) < 2:
            errors.append("timeline_game.milestones must have at least 2 milestones.")
        tdir = tg.get("direction", spec.get("dir", "rtl"))
        if tdir not in ("rtl", "ltr"):
            errors.append(f"timeline_game.direction must be 'rtl' or 'ltr', got {tdir!r}.")

    if "flashcards" in spec and spec["flashcards"]:
        fc = spec["flashcards"]
        cards = fc.get("cards") or []
        if not cards:
            errors.append("flashcards.cards must not be empty.")
        for i, c in enumerate(cards):
            if not c.get("front") or not c.get("back"):
                errors.append(f"flashcards.cards[{i}] must have both 'front' and 'back'.")

    if "quiz_game" in spec and spec["quiz_game"]:
        qg = spec["quiz_game"]
        qs = qg.get("questions") or []
        if not qs:
            errors.append("quiz_game.questions must not be empty.")
        for i, q in enumerate(qs):
            qtype = q.get("type", "mcq")
            if qtype == "mcq":
                opts = q.get("options") or []
                ans = q.get("answer")
                if len(opts) < 2:
                    errors.append(f"quiz_game.questions[{i}] (mcq) needs at least 2 options.")
                if not isinstance(ans, int) or not (0 <= ans < len(opts)):
                    errors.append(f"quiz_game.questions[{i}] (mcq) answer index {ans!r} out of range.")
            elif qtype == "tf":
                if not isinstance(q.get("answer"), bool):
                    errors.append(f"quiz_game.questions[{i}] (tf) answer must be boolean true/false.")
            else:
                errors.append(f"quiz_game.questions[{i}] unknown type {qtype!r} (use 'mcq' or 'tf').")

    return errors


HTML_TEMPLATE = r"""<!doctype html>
<html lang="__LANG__" dir="__DIR__">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>__TITLE_ESC__</title>
<style>
  __FONT_CSS__

  :root {
    --font-head: 'Baloo', 'Readex', system-ui, -apple-system, sans-serif;
    --font-body: 'Readex', system-ui, -apple-system, 'Segoe UI', sans-serif;
    --font-mono: 'JBMono', ui-monospace, SFMono-Regular, monospace;
    --radius-xl: 26px;
    --radius-lg: 20px;
    --radius-md: 14px;
    --shadow-sm: 0 4px 12px rgba(40, 28, 12, 0.08);
    --shadow-md: 0 12px 28px rgba(40, 28, 12, 0.12);
    --shadow-lg: 0 20px 44px rgba(40, 28, 12, 0.16);
    --ease-spring: cubic-bezier(0.22, 1, 0.36, 1);
  }

  /* Theme 1: Warm Storybook / Museum (Default) */
  body[data-theme="storybook"] {
    --bg-a: #F4EAD8;
    --bg-b: #E5D4B5;
    --dot-color: rgba(120, 86, 40, 0.13);
    --surface: #FFFDF8;
    --surface-soft: #F7EFE0;
    --surface-elev: #FFFFFF;
    --border: rgba(139, 108, 66, 0.26);
    --border-strong: rgba(139, 108, 66, 0.45);
    --ink: #1F1A14;
    --muted: #5F5344;
    --accent: #0D7A6B;
    --accent-soft: rgba(13, 122, 107, 0.12);
    --gold: #D97706;
    --gold-soft: rgba(217, 119, 6, 0.14);
    --emerald: #15803D;
    --emerald-soft: rgba(21, 128, 61, 0.13);
    --crimson: #BE123C;
    --crimson-soft: rgba(190, 18, 60, 0.12);
    --plum: #7C3AED;
    --blue: #2563EB;
    --track-bg: rgba(139, 108, 66, 0.16);
    --code-bg: #1F1A14;
    --code-fg: #FDE68A;
  }

  /* Theme 2: Dark Tech Studio */
  body[data-theme="dark_tech"] {
    --bg-a: #0B1220;
    --bg-b: #131E34;
    --dot-color: rgba(148, 163, 184, 0.12);
    --surface: #152238;
    --surface-soft: #1B2B46;
    --surface-elev: #1F3252;
    --border: rgba(148, 163, 184, 0.22);
    --border-strong: rgba(148, 163, 184, 0.42);
    --ink: #F8FAFC;
    --muted: #94A3B8;
    --accent: #14B8A6;
    --accent-soft: rgba(20, 184, 166, 0.18);
    --gold: #F59E0B;
    --gold-soft: rgba(245, 158, 11, 0.2);
    --emerald: #22C55E;
    --emerald-soft: rgba(34, 197, 94, 0.18);
    --crimson: #FB7185;
    --crimson-soft: rgba(251, 113, 133, 0.18);
    --plum: #A78BFA;
    --blue: #38BDF8;
    --track-bg: rgba(148, 163, 184, 0.2);
    --code-bg: #080E1A;
    --code-fg: #67E8F9;
    --shadow-sm: 0 4px 14px rgba(0, 0, 0, 0.28);
    --shadow-md: 0 14px 30px rgba(0, 0, 0, 0.36);
    --shadow-lg: 0 22px 48px rgba(0, 0, 0, 0.48);
  }

  /* Theme 3: Playful Light Classroom */
  body[data-theme="playful_light"] {
    --bg-a: #EFF6FF;
    --bg-b: #F8FAFC;
    --dot-color: rgba(59, 130, 246, 0.12);
    --surface: #FFFFFF;
    --surface-soft: #F1F5F9;
    --surface-elev: #FFFFFF;
    --border: rgba(59, 130, 246, 0.2);
    --border-strong: rgba(59, 130, 246, 0.42);
    --ink: #172033;
    --muted: #5B6B84;
    --accent: #0891B2;
    --accent-soft: rgba(8, 145, 178, 0.12);
    --gold: #F59E0B;
    --gold-soft: rgba(245, 158, 11, 0.15);
    --emerald: #10B981;
    --emerald-soft: rgba(16, 185, 129, 0.14);
    --crimson: #E11D48;
    --crimson-soft: rgba(225, 29, 72, 0.12);
    --plum: #8B5CF6;
    --blue: #3B82F6;
    --track-bg: rgba(148, 163, 184, 0.22);
    --code-bg: #0F172A;
    --code-fg: #A7F3D0;
  }

  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }

  html, body {
    margin: 0;
    padding: 0;
    min-height: 100%;
    font-family: var(--font-body);
    color: var(--ink);
    background: radial-gradient(1200px 760px at 50% 0%, var(--bg-a) 0%, var(--bg-b) 100%);
    background-attachment: fixed;
    -webkit-font-smoothing: antialiased;
    overflow-x: hidden;
  }

  body::before {
    content: '';
    position: fixed;
    inset: 0;
    pointer-events: none;
    background-image: radial-gradient(var(--dot-color) 1.6px, transparent 1.7px);
    background-size: 32px 32px;
    z-index: 0;
  }

  #confetti-canvas {
    position: fixed;
    inset: 0;
    width: 100vw;
    height: 100vh;
    pointer-events: none;
    z-index: 999;
  }

  .app-shell {
    position: relative;
    z-index: 1;
    max-width: 1040px;
    margin: 0 auto;
    padding: 14px 16px 48px;
  }

  /* Header Bar */
  .topbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    background: var(--surface);
    border: 2px solid var(--border);
    border-radius: var(--radius-xl);
    padding: 14px 18px;
    box-shadow: var(--shadow-md);
    margin-bottom: 14px;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }

  .brand-badge {
    width: 48px;
    height: 48px;
    border-radius: 16px;
    background: linear-gradient(135deg, var(--accent), var(--gold));
    color: #FFFDF8;
    display: grid;
    place-items: center;
    font-size: 24px;
    flex: none;
    box-shadow: 0 6px 14px rgba(13, 122, 107, 0.25);
  }

  .brand-text h1 {
    margin: 0;
    font-family: var(--font-head);
    font-size: clamp(18px, 3vw, 24px);
    font-weight: 800;
    line-height: 1.25;
  }

  .brand-text p {
    margin: 2px 0 0;
    font-size: 13px;
    color: var(--muted);
    font-weight: 600;
  }

  .hud-controls {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  .stat-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 7px 13px;
    border-radius: 999px;
    background: var(--surface-soft);
    border: 1.5px solid var(--border);
    font-family: var(--font-head);
    font-weight: 700;
    font-size: 15px;
    font-variant-numeric: tabular-nums;
  }

  .stat-pill.stars { color: var(--gold); border-color: rgba(217, 119, 6, 0.35); background: var(--gold-soft); }
  .stat-pill.streak { color: var(--crimson); border-color: rgba(190, 18, 60, 0.3); background: var(--crimson-soft); }

  .icon-btn {
    border: 1.5px solid var(--border);
    background: var(--surface-soft);
    color: var(--ink);
    border-radius: 999px;
    min-width: 42px;
    height: 42px;
    padding: 0 12px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    cursor: pointer;
    font-family: var(--font-body);
    font-size: 15px;
    font-weight: 700;
    transition: transform 0.18s var(--ease-spring), border-color 0.18s;
  }
  .icon-btn:hover { transform: translateY(-1px); border-color: var(--accent); }
  .icon-btn:active { transform: scale(0.95); }

  /* Mode Navigation Tabs */
  .mode-nav {
    display: flex;
    gap: 8px;
    overflow-x: auto;
    padding: 4px 2px 8px;
    margin-bottom: 14px;
    scrollbar-width: none;
  }
  .mode-nav::-webkit-scrollbar { display: none; }

  .mode-tab {
    flex: 1 0 auto;
    min-width: 136px;
    border: 2px solid var(--border);
    background: var(--surface);
    color: var(--ink);
    border-radius: 18px;
    padding: 11px 14px;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    font-family: var(--font-head);
    font-size: 15px;
    font-weight: 700;
    box-shadow: var(--shadow-sm);
    transition: transform 0.2s var(--ease-spring), border-color 0.2s, background 0.2s, box-shadow 0.2s;
  }
  .mode-tab:hover { transform: translateY(-2px); border-color: var(--accent); }
  .mode-tab.active {
    background: var(--accent);
    color: #FFFDF8;
    border-color: var(--accent);
    box-shadow: 0 10px 22px rgba(13, 122, 107, 0.28);
  }
  .mode-tab .tab-badge {
    font-family: var(--font-mono);
    font-size: 12px;
    padding: 2px 7px;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.08);
    direction: ltr;
    unicode-bidi: embed;
  }
  .mode-tab.active .tab-badge { background: rgba(255, 255, 255, 0.24); color: #FFF; }
  .mode-tab.completed:not(.active) { border-color: var(--emerald); }
  .mode-tab.completed:not(.active) .tab-badge { background: var(--emerald-soft); color: var(--emerald); }

  /* Main Stage Card */
  .stage-card {
    background: var(--surface);
    border: 2px solid var(--border);
    border-radius: var(--radius-xl);
    padding: clamp(16px, 3vw, 28px);
    box-shadow: var(--shadow-lg);
    min-height: 460px;
  }

  .stage-header {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 18px;
    padding-bottom: 14px;
    border-bottom: 2px dashed var(--border);
  }
  .stage-title {
    margin: 0;
    font-family: var(--font-head);
    font-size: clamp(20px, 3.2vw, 27px);
    font-weight: 800;
    color: var(--ink);
  }
  .stage-instruction {
    margin: 4px 0 0;
    font-size: 15px;
    color: var(--muted);
    font-weight: 600;
    line-height: 1.5;
  }

  .progress-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 7px 14px;
    border-radius: 999px;
    background: var(--accent-soft);
    color: var(--accent);
    font-family: var(--font-head);
    font-weight: 700;
    font-size: 15px;
    white-space: nowrap;
  }

  /* Buttons */
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 48px;
    padding: 10px 22px;
    border-radius: 16px;
    border: 2px solid transparent;
    font-family: var(--font-head);
    font-size: 16px;
    font-weight: 700;
    cursor: pointer;
    transition: transform 0.18s var(--ease-spring), box-shadow 0.18s, background 0.18s;
  }
  .btn:hover { transform: translateY(-2px); }
  .btn:active { transform: scale(0.97); }
  .btn-primary {
    background: var(--accent);
    color: #FFFDF8;
    box-shadow: 0 8px 20px rgba(13, 122, 107, 0.25);
  }
  .btn-emerald {
    background: var(--emerald);
    color: #FFFDF8;
    box-shadow: 0 8px 20px rgba(21, 128, 61, 0.25);
  }
  .btn-amber {
    background: var(--gold);
    color: #FFFDF8;
    box-shadow: 0 8px 20px rgba(217, 119, 6, 0.25);
  }
  .btn-soft {
    background: var(--surface-soft);
    color: var(--ink);
    border-color: var(--border);
  }

  /* Feedback Toast / Explanation Banner */
  .feedback-banner {
    margin-bottom: 16px;
    padding: 13px 16px;
    border-radius: 16px;
    border: 2px solid transparent;
    display: flex;
    align-items: flex-start;
    gap: 10px;
    font-size: 15.5px;
    font-weight: 600;
    line-height: 1.55;
    animation: popIn 0.28s var(--ease-spring);
  }
  .feedback-banner.ok {
    background: var(--emerald-soft);
    border-color: var(--emerald);
    color: var(--ink);
  }
  .feedback-banner.warn {
    background: var(--crimson-soft);
    border-color: var(--crimson);
    color: var(--ink);
  }
  .feedback-banner.info {
    background: var(--gold-soft);
    border-color: var(--gold);
    color: var(--ink);
  }
  .feedback-icon { font-size: 22px; flex: none; line-height: 1.2; }

  /* ==================== MODE 1: SORT / CLASSIFY ==================== */
  .sort-tray-wrap {
    background: var(--surface-soft);
    border: 2px dashed var(--border-strong);
    border-radius: var(--radius-lg);
    padding: 14px;
    margin-bottom: 18px;
    min-height: 92px;
  }
  .tray-label {
    font-size: 13px;
    font-weight: 700;
    color: var(--muted);
    margin-bottom: 10px;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .sort-tray {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .sort-card {
    background: var(--surface-elev);
    border: 2.5px solid var(--border-strong);
    border-radius: 16px;
    padding: 12px 16px;
    font-size: 16.5px;
    font-weight: 700;
    color: var(--ink);
    cursor: grab;
    user-select: none;
    box-shadow: var(--shadow-sm);
    min-height: 50px;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    transition: transform 0.2s var(--ease-spring), border-color 0.2s, box-shadow 0.2s;
  }
  .sort-card:hover { transform: translateY(-2px); border-color: var(--accent); }
  .sort-card.selected {
    border-color: var(--accent);
    background: var(--accent-soft);
    transform: translateY(-3px) scale(1.03);
    box-shadow: 0 0 0 4px var(--accent-soft), var(--shadow-md);
  }
  .sort-card.dragging { opacity: 0.45; cursor: grabbing; }

  .buckets-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 14px;
  }
  .bucket {
    background: var(--surface-soft);
    border: 2.5px solid var(--border);
    border-top: 7px solid var(--bucket-color, var(--accent));
    border-radius: var(--radius-lg);
    padding: 14px;
    min-height: 170px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    cursor: pointer;
    transition: transform 0.2s var(--ease-spring), box-shadow 0.2s, border-color 0.2s;
  }
  .bucket:hover, .bucket.drag-over, .bucket.ready-target {
    transform: translateY(-3px);
    border-color: var(--bucket-color, var(--accent));
    box-shadow: 0 12px 26px rgba(0, 0, 0, 0.11);
  }
  .bucket.ready-target {
    animation: pulseBorder 1.5s infinite;
  }
  .bucket-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .bucket-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-family: var(--font-head);
    font-size: 18px;
    font-weight: 800;
    color: var(--bucket-color, var(--ink));
  }
  .bucket-count {
    font-family: var(--font-mono);
    font-size: 13px;
    font-weight: 700;
    padding: 3px 9px;
    border-radius: 999px;
    background: var(--surface);
    border: 1.5px solid var(--border);
  }
  .bucket-hint {
    font-size: 13.5px;
    color: var(--muted);
    font-weight: 600;
  }
  .bucket-items {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
    margin-top: 6px;
  }
  .sorted-chip {
    background: var(--surface);
    border: 1.5px solid var(--bucket-color, var(--emerald));
    border-radius: 12px;
    padding: 6px 11px;
    font-size: 14px;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    animation: popIn 0.28s var(--ease-spring);
  }

  /* ==================== MODE 2: TIMELINE BUILDER ==================== */
  .timeline-stage {
    background: var(--surface-soft);
    border: 2px solid var(--border);
    border-radius: var(--radius-lg);
    padding: 20px 16px 18px;
    margin-bottom: 18px;
    overflow-x: auto;
  }
  .timeline-endpoints {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
    font-family: var(--font-head);
    font-weight: 800;
    font-size: 14.5px;
  }
  .endpoint-pill {
    padding: 5px 13px;
    border-radius: 999px;
    background: var(--emerald-soft);
    color: var(--emerald);
    border: 1.5px solid var(--emerald);
  }
  .timeline-slots {
    display: grid;
    grid-template-columns: repeat(var(--slot-count, 4), minmax(145px, 1fr));
    gap: 12px;
    margin-bottom: 16px;
  }
  .tl-slot {
    background: var(--surface);
    border: 2.5px dashed var(--border-strong);
    border-radius: 18px;
    padding: 12px 10px;
    min-height: 132px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    gap: 6px;
    cursor: pointer;
    position: relative;
    transition: transform 0.2s var(--ease-spring), border-color 0.2s, background 0.2s;
  }
  .tl-slot:hover, .tl-slot.drag-over, .tl-slot.slot-selected {
    border-color: var(--emerald);
    border-style: solid;
    background: var(--emerald-soft);
    transform: translateY(-3px);
  }
  .tl-slot.filled {
    border-style: solid;
    border-color: var(--emerald);
    background: var(--surface-elev);
    box-shadow: var(--shadow-sm);
    cursor: default;
  }
  .tl-slot-num {
    position: absolute;
    top: 8px;
    inset-inline-start: 8px;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: var(--emerald);
    color: #FFF;
    font-family: var(--font-mono);
    font-size: 13px;
    font-weight: 700;
    display: grid;
    place-items: center;
  }
  .tl-year-badge {
    font-family: var(--font-mono);
    font-size: 17px;
    font-weight: 700;
    padding: 4px 12px;
    border-radius: 999px;
    background: var(--emerald);
    color: #FFF;
    direction: ltr;
    unicode-bidi: embed;
  }
  .tl-date-sub {
    font-size: 13px;
    font-weight: 700;
    color: var(--muted);
  }
  .tl-title-main {
    font-family: var(--font-head);
    font-size: 15.5px;
    font-weight: 800;
    line-height: 1.3;
  }
  .tl-empty-hint {
    font-size: 13.5px;
    font-weight: 700;
    color: var(--muted);
    margin-top: 12px;
  }

  /* Emerald Arrow Track + Animated Train */
  .tl-track-wrap {
    position: relative;
    height: 62px;
    display: flex;
    align-items: center;
    margin-top: 6px;
    direction: ltr;
  }
  .tl-arrow-svg {
    width: 100%;
    height: 36px;
    display: block;
    overflow: visible;
  }
  .tl-train {
    position: absolute;
    top: -6px;
    left: 50%;
    transform: translateX(-50%);
    transition: left 0.85s var(--ease-spring);
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 11px;
    border-radius: 999px;
    background: linear-gradient(135deg, #F59E0B, #D97706);
    color: #FFFDF8;
    font-family: var(--font-head);
    font-size: 18px;
    font-weight: 800;
    box-shadow: 0 8px 18px rgba(217, 119, 6, 0.38);
    border: 2px solid #FFFDF8;
    pointer-events: none;
    z-index: 4;
  }
  .tl-train.celebrate {
    animation: trainBounce 0.55s ease-in-out infinite alternate;
  }

  .tl-bank {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 12px;
  }
  .tl-card {
    background: var(--surface-elev);
    border: 2.5px solid var(--border-strong);
    border-radius: 18px;
    padding: 13px 15px;
    cursor: grab;
    display: flex;
    flex-direction: column;
    gap: 5px;
    box-shadow: var(--shadow-sm);
    transition: transform 0.2s var(--ease-spring), border-color 0.2s, box-shadow 0.2s;
  }
  .tl-card:hover { transform: translateY(-2px); border-color: var(--emerald); }
  .tl-card.selected {
    border-color: var(--emerald);
    background: var(--emerald-soft);
    transform: translateY(-3px) scale(1.02);
    box-shadow: 0 0 0 4px var(--emerald-soft);
  }
  .tl-card-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  /* ==================== MODE 3: 3D FLIP FLASHCARDS ==================== */
  .fc-stats {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 18px;
  }
  .fc-chip {
    padding: 6px 13px;
    border-radius: 999px;
    background: var(--surface-soft);
    border: 1.5px solid var(--border);
    font-size: 14px;
    font-weight: 700;
  }
  .fc-chip.good { background: var(--emerald-soft); border-color: var(--emerald); color: var(--emerald); }
  .fc-chip.retry { background: var(--gold-soft); border-color: var(--gold); color: var(--gold); }

  .fc-scene {
    perspective: 1300px;
    max-width: 680px;
    margin: 0 auto 20px;
  }
  .fc-card {
    position: relative;
    width: 100%;
    min-height: 295px;
    transform-style: preserve-3d;
    transition: transform 0.62s var(--ease-spring);
    cursor: pointer;
  }
  .fc-card.flipped { transform: rotateY(180deg); }

  .fc-face {
    position: absolute;
    inset: 0;
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
    border-radius: var(--radius-xl);
    padding: 26px 24px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    align-items: center;
    text-align: center;
    box-shadow: var(--shadow-md);
    border: 2.5px solid var(--border-strong);
  }
  .fc-front {
    background: linear-gradient(160deg, var(--surface-elev) 0%, var(--surface-soft) 100%);
  }
  .fc-back {
    background: linear-gradient(160deg, var(--surface-elev) 0%, var(--accent-soft) 100%);
    border-color: var(--accent);
    transform: rotateY(180deg);
  }
  .fc-tag {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 14px;
    border-radius: 999px;
    background: var(--accent-soft);
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 14px;
    font-weight: 700;
  }
  .fc-prompt {
    font-family: var(--font-head);
    font-size: clamp(20px, 3.2vw, 27px);
    font-weight: 800;
    line-height: 1.45;
    margin: 14px 0;
  }
  .fc-answer {
    font-size: clamp(17px, 2.4vw, 20px);
    font-weight: 700;
    line-height: 1.65;
    white-space: pre-line;
    margin: 10px 0;
  }
  .fc-tip {
    background: var(--gold-soft);
    border: 1.5px solid var(--gold);
    border-radius: 14px;
    padding: 8px 14px;
    font-size: 14.5px;
    font-weight: 700;
    color: var(--ink);
    max-width: 95%;
  }
  .fc-flip-cue {
    font-size: 13.5px;
    font-weight: 700;
    color: var(--muted);
  }
  .fc-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 12px;
  }

  /* ==================== MODE 4: QUIZ ARENA ==================== */
  .quiz-dots {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 16px;
  }
  .q-dot {
    width: 34px;
    height: 10px;
    border-radius: 999px;
    background: var(--track-bg);
    transition: background 0.25s, transform 0.25s;
  }
  .q-dot.current { background: var(--accent); transform: scaleY(1.25); }
  .q-dot.right { background: var(--emerald); }
  .q-dot.wrong { background: var(--crimson); }

  .quiz-card {
    background: var(--surface-soft);
    border: 2px solid var(--border);
    border-radius: var(--radius-lg);
    padding: clamp(16px, 3vw, 26px);
    margin-bottom: 16px;
  }
  .quiz-prompt {
    font-family: var(--font-head);
    font-size: clamp(19px, 3vw, 25px);
    font-weight: 800;
    line-height: 1.45;
    margin: 10px 0 18px;
  }
  .quiz-options {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  @media (max-width: 600px) {
    .quiz-options { grid-template-columns: 1fr; }
  }
  .quiz-opt {
    background: var(--surface-elev);
    border: 2.5px solid var(--border-strong);
    border-radius: 18px;
    padding: 15px 16px;
    min-height: 58px;
    text-align: start;
    cursor: pointer;
    display: flex;
    align-items: center;
    gap: 12px;
    font-family: var(--font-body);
    font-size: 17px;
    font-weight: 700;
    color: var(--ink);
    box-shadow: var(--shadow-sm);
    transition: transform 0.18s var(--ease-spring), border-color 0.18s, background 0.18s;
  }
  .quiz-opt:hover:not(:disabled) { transform: translateY(-2px); border-color: var(--accent); }
  .quiz-opt:disabled { cursor: default; }
  .quiz-opt-letter {
    width: 34px;
    height: 34px;
    border-radius: 11px;
    background: var(--surface-soft);
    border: 1.5px solid var(--border);
    font-family: var(--font-head);
    font-size: 16px;
    font-weight: 800;
    display: grid;
    place-items: center;
    flex: none;
  }
  .quiz-opt.correct {
    background: var(--emerald-soft);
    border-color: var(--emerald);
  }
  .quiz-opt.correct .quiz-opt-letter {
    background: var(--emerald);
    color: #FFF;
    border-color: var(--emerald);
  }
  .quiz-opt.wrong {
    background: var(--crimson-soft);
    border-color: var(--crimson);
  }
  .quiz-opt.wrong .quiz-opt-letter {
    background: var(--crimson);
    color: #FFF;
    border-color: var(--crimson);
  }

  /* ==================== PARENT PRACTICE REPORT ==================== */
  .report-kpis {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 12px;
    margin-bottom: 20px;
  }
  .kpi-box {
    background: var(--surface-soft);
    border: 2px solid var(--border);
    border-radius: 18px;
    padding: 16px 14px;
    text-align: center;
  }
  .kpi-val {
    font-family: var(--font-mono);
    font-size: 30px;
    font-weight: 700;
    color: var(--accent);
    line-height: 1.2;
    direction: ltr;
    unicode-bidi: embed;
  }
  .kpi-lbl {
    font-size: 13.5px;
    font-weight: 700;
    color: var(--muted);
    margin-top: 4px;
  }

  .skill-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-bottom: 20px;
  }
  .skill-row {
    background: var(--surface-soft);
    border: 2px solid var(--border);
    border-radius: 18px;
    padding: 14px 16px;
  }
  .skill-row-top {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
  }
  .skill-name {
    font-family: var(--font-head);
    font-size: 17px;
    font-weight: 800;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .skill-dot {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    flex: none;
  }
  .skill-status {
    padding: 4px 12px;
    border-radius: 999px;
    font-size: 13px;
    font-weight: 700;
  }
  .skill-status.mastered { background: var(--emerald-soft); color: var(--emerald); }
  .skill-status.practice { background: var(--gold-soft); color: var(--gold); }
  .skill-status.focus { background: var(--crimson-soft); color: var(--crimson); }
  .skill-status.pending { background: var(--surface); color: var(--muted); border: 1px solid var(--border); }

  .bar-track {
    height: 13px;
    border-radius: 999px;
    background: var(--track-bg);
    overflow: hidden;
  }
  .bar-fill {
    height: 100%;
    border-radius: 999px;
    transition: width 0.6s var(--ease-spring);
  }
  .skill-meta {
    margin-top: 6px;
    font-size: 13px;
    color: var(--muted);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .missed-box {
    background: var(--crimson-soft);
    border: 2px solid var(--crimson);
    border-radius: 18px;
    padding: 14px 16px;
    margin-bottom: 18px;
  }
  .missed-box h3 {
    margin: 0 0 8px;
    font-family: var(--font-head);
    font-size: 16.5px;
  }
  .missed-box ul {
    margin: 0;
    padding-inline-start: 20px;
    font-size: 14.5px;
    line-height: 1.6;
  }

  .report-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
    margin-top: 10px;
  }

  .json-preview {
    margin-top: 14px;
    background: var(--code-bg);
    color: var(--code-fg);
    border-radius: 16px;
    padding: 14px;
    font-family: var(--font-mono);
    font-size: 12.5px;
    line-height: 1.5;
    overflow-x: auto;
    direction: ltr;
    text-align: left;
    max-height: 300px;
    display: none;
  }
  .json-preview.open { display: block; }

  .complete-card {
    text-align: center;
    padding: 24px 16px;
    background: var(--emerald-soft);
    border: 2px solid var(--emerald);
    border-radius: var(--radius-lg);
    margin-top: 14px;
    animation: popIn 0.35s var(--ease-spring);
  }
  .complete-card h3 {
    margin: 0 0 6px;
    font-family: var(--font-head);
    font-size: 22px;
    color: var(--emerald);
  }
  .complete-card p {
    margin: 0 0 14px;
    font-size: 15.5px;
    font-weight: 600;
  }

  /* Animations */
  @keyframes shake {
    0%, 100% { transform: translateX(0); }
    20% { transform: translateX(-8px); }
    40% { transform: translateX(8px); }
    60% { transform: translateX(-6px); }
    80% { transform: translateX(6px); }
  }
  .shake { animation: shake 0.4s ease; }

  @keyframes popIn {
    0% { opacity: 0; transform: scale(0.92); }
    100% { opacity: 1; transform: scale(1); }
  }

  @keyframes pulseBorder {
    0%, 100% { box-shadow: 0 0 0 0 rgba(13, 122, 107, 0.28); }
    50% { box-shadow: 0 0 0 6px rgba(13, 122, 107, 0.08); }
  }

  @keyframes trainBounce {
    from { transform: translateX(-50%) translateY(0); }
    to { transform: translateX(-50%) translateY(-5px); }
  }

  @media (max-width: 640px) {
    .app-shell { padding: 10px 10px 36px; }
    .topbar { padding: 12px; }
    .mode-tab { min-width: 118px; padding: 9px 11px; font-size: 14px; }
    .fc-card { min-height: 270px; }
    .fc-face { padding: 18px 16px; }
  }
</style>
</head>
<body data-theme="__THEME__">
<canvas id="confetti-canvas" aria-hidden="true"></canvas>

<div class="app-shell">
  <header class="topbar">
    <div class="brand">
      <div class="brand-badge" aria-hidden="true">🧭</div>
      <div class="brand-text">
        <h1 id="app-title">__TITLE_ESC__</h1>
        <p id="app-subtitle">__SUBTITLE_ESC__</p>
      </div>
    </div>
    <div class="hud-controls">
      <div class="stat-pill stars" title="Stars"><span aria-hidden="true">⭐</span> <span id="hud-stars">0</span></div>
      <div class="stat-pill streak" title="Streak"><span aria-hidden="true">🔥</span> <span id="hud-streak">0</span></div>
      <button type="button" class="icon-btn" id="btn-theme" aria-label="Theme">🎨</button>
      <button type="button" class="icon-btn" id="btn-mute" aria-label="Sound">🔊</button>
    </div>
  </header>

  <nav class="mode-nav" id="mode-nav" aria-label="Study Modes"></nav>
  <main class="stage-card" id="stage" aria-live="polite"></main>
</div>

<script>
const APP_DATA = __APP_JSON__;

/* ==================== LOCALIZED UI CHROME ==================== */
const UI_PACKS = {
  ar: {
    tabs: {
      sort_game: { icon: '🗂️', label: 'التَّصْنيف' },
      timeline_game: { icon: '🚂', label: 'الخَطُّ الزَّمَنِيّ' },
      flashcards: { icon: '🃏', label: 'البِطاقات' },
      quiz_game: { icon: '🏆', label: 'حَلَبَةُ الأَسْئِلَة' },
      report: { icon: '📊', label: 'تَقْريرُ الوَلِيّ' }
    },
    trayTitle: 'بِطاقاتٌ لِلتَّصْنيف — اضْغَطْ بِطاقَةً ثُمَّ اضْغَطْ صُنْدوقاً (أَوِ اسْحَبْها)',
    traySelected: 'مُمْتاز! الآنَ اضْغَطْ عَلى الصُّنْدوقِ المُناسِبِ لِهٰذِهِ البِطاقَة',
    sortOk: 'أَحْسَنْتَ! تَصْنيفٌ صَحيحٌ',
    sortDoneTitle: 'رائِع! صَنَّفْتَ كُلَّ البِطاقاتِ بِنَجاح!',
    sortDoneSub: 'انْتَقِلْ إِلى التَّحَدّي التّالي لِتَجْمَعَ نُجوماً أَكْثَر.',
    tlPromptTap: 'اخْتَرْ بِطاقَةً مِنَ الأَسْفَلِ ثُمَّ اضْغَطْ مَكانَها عَلى الخَطِّ الزَّمَنِيّ',
    tlSlotEmpty: 'اضْغَطْ هُنا لِوَضْعِ الحَدَث',
    tlOk: 'بَطَل! المَحَطَّةُ في مَكانِها الصَّحيح، القِطارُ يَتَقَدَّم!',
    tlWrongRtl: 'حاوِلْ مَرَّةً أُخْرى! تَذَكَّر: السَّنَةُ الأَصْغَرُ هِيَ الأَقْدَمُ وَتَكونُ أَقْرَبَ إِلى اليَمين.',
    tlWrongLtr: 'حاوِلْ مَرَّةً أُخْرى! السَّنَةُ الأَصْغَرُ هِيَ الأَقْدَمُ وَتَكونُ أَقْرَبَ إِلى اليَسار.',
    tlDoneTitle: 'انْطَلَقَ قِطارُ التّاريخِ بِنَجاح!',
    tlDoneSub: 'رَتَّبْتَ كُلَّ المَحَطّاتِ الزَّمَنِيَّةِ تَرْتيباً صَحيحاً.',
    fcFlipHint: 'اضْغَطْ عَلى البِطاقَةِ لِقَلْبِها ↻',
    fcBackHint: 'اضْغَطْ مَرَّةً أُخْرى لِلْعَوْدَةِ لِلْوَجْهِ الأَمامِيّ',
    fcKnow: 'أَعْرِفُها ✓',
    fcReview: 'أُراجِعُها ↻',
    fcKnownStat: 'مَعْروفَة',
    fcLeftStat: 'مُتَبَقِّيَة',
    fcRetryStat: 'في قائِمَةِ المُراجَعَة',
    fcRetryToast: 'لا بَأْس! سَتَعودُ هٰذِهِ البِطاقَةُ بَعْدَ قَليلٍ لِتَتَثَبَّتَ في ذاكِرَتِك.',
    fcDoneTitle: 'رائِع! كُلُّ البِطاقاتِ مَعْروفَة!',
    fcDoneSub: 'ذاكِرَتُكَ قَوِيَّةٌ جِدّاً — هَيّا إِلى التَّحَدّي التّالي!',
    tfTrue: 'صَحيح ✓',
    tfFalse: 'خَطَأ ✗',
    quizLetters: ['أ', 'ب', 'ج', 'د', 'هـ'],
    quizNext: 'السُّؤالُ التّالي ←',
    quizToReport: 'عَرْضُ تَقْريرِ التَّمْرين 🏆',
    quizCorrect: 'إِجابَةٌ صَحيحَة!',
    quizWrong: 'لَيْسَتْ هٰذِهِ — اِقْرَأِ الشَّرْحَ لِتَتَذَكَّرَها دائِماً:',
    quizDoneTitle: 'أَنْهَيْتَ حَلَبَةَ الأَسْئِلَة!',
    nextMode: 'التَّحَدّي التّالي ←',
    replayMode: 'إِعادَةُ التَّمْرين ↻',
    reportTitle: 'تَقْريرُ التَّمْرينِ لِلْوَلِيّ',
    reportSub: 'نَتائِجُ التَّمْرينِ حَسَبَ كُلِّ مَهارَة. تَثْبُتُ المَهارَةُ حينَ يُجابُ عَنْها دونَ مُساعَدَةٍ عَلى أَسْئِلَةٍ جَديدَة (جَوابٌ مَكْتوبٌ واحِد، أَوْ جَوابانِ مُخْتارانِ في شَكْلَيْنِ مُخْتَلِفَيْن)، وَتَرْسَخُ حينَ يُجابُ عَنْها كَذٰلِكَ بَعْدَ أُسْبوع.',
    kpiMastery: 'الإِجاباتُ الصَّحيحَة',
    kpiStars: 'النُّجوم',
    kpiStreak: 'أَطْوَلُ سِلْسِلَة',
    kpiModes: 'الأَلْعابُ المُكْتَمِلَة',
    stMastered: 'جَيِّدٌ في التَّمْرين ✓',
    stPractice: 'يَحْتاجُ مُراجَعَة ⚡',
    stFocus: 'تَرْكيزُ الجَوْلَةِ 2 🎯',
    stPending: 'لَمْ يُجَرَّبْ بَعْد',
    missedTitle: 'نِقاطٌ تَحْتاجُ تَرْكيزاً في الجَوْلَةِ التّالِيَة:',
    allPerfect: 'أَداءٌ مُذْهِل! جَميعُ المَهاراتِ المُجَرَّبَةِ بِدونِ أَخْطاء!',
    copyBtn: 'نَسْخُ تَشْخيصِ الجَوْلَةِ 2 لِلذَّكاءِ الاِصْطِناعِيّ 📋',
    copiedBtn: 'تَمَّ النَّسْخ! اِلْصَقْهُ لِلذَّكاءِ الاِصْطِناعِيّ ✓',
    toggleJson: 'عَرْض / إِخْفاء JSON',
    resetAll: 'إِعادَةُ الجَوْلَةِ مِنَ البِدايَة ↻',
    firstTry: 'إِجاباتٌ صَحيحَةٌ مِنَ المُحاوَلَةِ الأُولى',
    fcReviewNote: 'اخْتيرَتْ لِلْمُراجَعَة',
    tlSlotExpected: 'المَوضِعُ الصَّحيح: الخانَة'
  },
  en: {
    tabs: {
      sort_game: { icon: '🗂️', label: 'Sort Cards' },
      timeline_game: { icon: '🚂', label: 'Timeline' },
      flashcards: { icon: '🃏', label: 'Flashcards' },
      quiz_game: { icon: '🏆', label: 'Quiz Arena' },
      report: { icon: '📊', label: 'Parent Report' }
    },
    trayTitle: 'Tap a card then tap its category bucket (or drag & drop)',
    traySelected: 'Nice! Now tap the matching bucket below',
    sortOk: 'Spot on! Sorted correctly.',
    sortDoneTitle: 'Awesome! Every card is in its right bucket!',
    sortDoneSub: 'Head to the next challenge to earn even more stars.',
    tlPromptTap: 'Pick a milestone below and tap its slot on the timeline',
    tlSlotEmpty: 'Tap to place here',
    tlOk: 'Great job! Station locked in — the train moves forward!',
    tlWrongRtl: 'Try again! Remember: the oldest (smallest year) goes furthest to the RIGHT.',
    tlWrongLtr: 'Try again! Remember: the oldest (smallest year) goes furthest to the LEFT.',
    tlDoneTitle: 'All aboard! Timeline complete!',
    tlDoneSub: 'Every historical milestone is in the exact right order.',
    fcFlipHint: 'Tap card to flip ↻',
    fcBackHint: 'Tap again to see the question',
    fcKnow: 'I Know It ✓',
    fcReview: 'Review Again ↻',
    fcKnownStat: 'Known',
    fcLeftStat: 'Remaining',
    fcRetryStat: 'In Retry Queue',
    fcRetryToast: 'No worries! This card will come back shortly for spaced review.',
    fcDoneTitle: 'Brilliant! You know every flashcard!',
    fcDoneSub: 'Active recall unlocked — ready for the next stage!',
    tfTrue: 'True ✓',
    tfFalse: 'False ✗',
    quizLetters: ['A', 'B', 'C', 'D', 'E'],
    quizNext: 'Next Question →',
    quizToReport: 'View Practice Report 🏆',
    quizCorrect: 'Correct!',
    quizWrong: 'Not quite — check the explanation:',
    quizDoneTitle: 'Quiz Arena Complete!',
    nextMode: 'Next Challenge →',
    replayMode: 'Replay Mode ↻',
    reportTitle: 'Parent Practice Report',
    reportSub: 'Practice results per skill. A skill is secure when it is answered alone on fresh questions (one written answer, or two chosen answers in two different formats), and retained when it is still answered alone a week later.',
    kpiMastery: 'Right Answers',
    kpiStars: 'Stars Earned',
    kpiStreak: 'Best Streak',
    kpiModes: 'Modes Completed',
    stMastered: 'Strong in Practice ✓',
    stPractice: 'Needs Practice ⚡',
    stFocus: 'Round 2 Focus 🎯',
    stPending: 'Not Tried Yet',
    missedTitle: 'Items to revisit in Round 2:',
    allPerfect: 'Stellar work! Zero mistakes across attempted skills!',
    copyBtn: 'Copy Diagnosis JSON for Round 2 📋',
    copiedBtn: 'Copied! Paste straight into your AI ✓',
    toggleJson: 'Show / Hide JSON',
    resetAll: 'Restart Session ↻',
    firstTry: 'first-try accuracy',
    fcReviewNote: 'Marked for review',
    tlSlotExpected: 'Expected slot'
  },
  fr: {
    tabs: {
      sort_game: { icon: '🗂️', label: 'Classer' },
      timeline_game: { icon: '🚂', label: 'Frise' },
      flashcards: { icon: '🃏', label: 'Cartes' },
      quiz_game: { icon: '🏆', label: 'Quiz' },
      report: { icon: '📊', label: 'Bilan Parent' }
    },
    trayTitle: 'Touchez une carte puis sa catégorie (ou glissez-déposez)',
    traySelected: 'Super ! Touchez maintenant la bonne catégorie',
    sortOk: 'Bravo ! Bien classé.',
    sortDoneTitle: 'Bravo ! Toutes les cartes sont bien classées !',
    sortDoneSub: 'Passez au défi suivant pour gagner plus d’étoiles.',
    tlPromptTap: 'Choisissez un repère ci-dessous puis sa case sur la frise',
    tlSlotEmpty: 'Toucher ici',
    tlOk: 'Excellent ! Le train avance vers la station suivante !',
    tlWrongRtl: 'Essaie encore ! L’année la plus ancienne va vers la droite.',
    tlWrongLtr: 'Essaie encore ! L’année la plus ancienne va vers la gauche.',
    tlDoneTitle: 'Frise chronologique réussie !',
    tlDoneSub: 'Tous les repères sont dans le bon ordre.',
    fcFlipHint: 'Touchez la carte pour la retourner ↻',
    fcBackHint: 'Touchez encore pour revenir à la question',
    fcKnow: 'Je connais ✓',
    fcReview: 'À revoir ↻',
    fcKnownStat: 'Connues',
    fcLeftStat: 'Restantes',
    fcRetryStat: 'À revoir',
    fcRetryToast: 'Pas de souci ! Cette carte reviendra bientôt.',
    fcDoneTitle: 'Super ! Toutes les cartes sont connues !',
    fcDoneSub: 'En route vers la suite !',
    tfTrue: 'Vrai ✓',
    tfFalse: 'Faux ✗',
    quizLetters: ['A', 'B', 'C', 'D', 'E'],
    quizNext: 'Question suivante →',
    quizToReport: 'Voir le Bilan 🏆',
    quizCorrect: 'Bonne réponse !',
    quizWrong: 'Pas tout à fait — voici l’explication :',
    quizDoneTitle: 'Quiz terminé !',
    nextMode: 'Défi suivant →',
    replayMode: 'Rejouer ↻',
    reportTitle: 'Bilan d’entraînement (Parent)',
    reportSub: 'Résultats d’entraînement par compétence. Une compétence est acquise quand elle est réussie seul(e) sur des questions nouvelles (une réponse écrite, ou deux réponses choisies dans deux formats différents), et retenue quand elle l’est encore une semaine plus tard.',
    kpiMastery: 'Bonnes réponses',
    kpiStars: 'Étoiles',
    kpiStreak: 'Meilleure série',
    kpiModes: 'Jeux terminés',
    stMastered: 'Réussi à l’entraînement ✓',
    stPractice: 'À réviser ⚡',
    stFocus: 'Priorité Tour 2 🎯',
    stPending: 'Pas encore essayé',
    missedTitle: 'Points à retravailler au Tour 2 :',
    allPerfect: 'Bravo ! Aucune erreur sur les compétences testées !',
    copyBtn: 'Copier le JSON Diagnostic (Tour 2) 📋',
    copiedBtn: 'Copié ! Collez-le à votre IA ✓',
    toggleJson: 'Afficher / Masquer JSON',
    resetAll: 'Recommencer ↻',
    firstTry: 'réussite au 1er essai',
    fcReviewNote: 'Marquée à revoir',
    tlSlotExpected: 'Case attendue'
  }
};

const LANG_KEY = (APP_DATA.lang || 'ar').slice(0, 2).toLowerCase();
const UI = Object.assign({}, UI_PACKS[LANG_KEY] || UI_PACKS.en, APP_DATA.ui || {});

/* ==================== WEB AUDIO SYNTHESIZER ==================== */
const Sound = (() => {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (muted) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      try { ctx = new AC(); } catch (_) { return null; }
    }
    if (ctx.state === 'suspended') {
      try { ctx.resume(); } catch (_) {}
    }
    return ctx;
  }

  function tone(freq, dur, type, gainVal, delay = 0, endFreq = null) {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainVal, now + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  return {
    isMuted: () => muted,
    toggle() { muted = !muted; if (!muted) this.pop(); return muted; },
    pop() { tone(440, 0.09, 'sine', 0.14, 0, 620); },
    flip() { tone(360, 0.11, 'triangle', 0.12, 0, 540); },
    chime(streak = 1) {
      const lift = Math.min(streak - 1, 6) * 28;
      tone(523 + lift, 0.18, 'triangle', 0.16, 0);
      tone(659 + lift, 0.22, 'sine', 0.15, 0.07);
      tone(784 + lift, 0.28, 'sine', 0.12, 0.14);
    },
    buzz() {
      tone(195, 0.14, 'triangle', 0.16, 0, 155);
      tone(165, 0.16, 'triangle', 0.13, 0.11, 130);
    },
    fanfare() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => tone(f, 0.32, 'triangle', 0.16, i * 0.1));
    }
  };
})();

/* ==================== LIGHTWEIGHT CONFETTI BURST ==================== */
const Confetti = (() => {
  const canvas = document.getElementById('confetti-canvas');
  const ctx = canvas.getContext('2d');
  let particles = [];
  let rafId = null;
  const COLORS = ['#0D7A6B', '#15803D', '#F59E0B', '#2563EB', '#EC4899', '#7C3AED', '#10B981'];

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  window.addEventListener('resize', resize);
  resize();

  function tick() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles = particles.filter(p => p.life > 0);
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.24;
      p.vx *= 0.985;
      p.rot += p.vr;
      p.life -= 0.018;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    if (particles.length > 0) {
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = null;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  return {
    burst(el, count = 26) {
      let cx = canvas.width / 2;
      let cy = canvas.height * 0.35;
      if (el && el.getBoundingClientRect) {
        const r = el.getBoundingClientRect();
        cx = r.left + r.width / 2;
        cy = r.top + r.height / 2;
      }
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
        const speed = 3.2 + Math.random() * 6.5;
        particles.push({
          x: cx, y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 3.2,
          w: 7 + Math.random() * 6,
          h: 5 + Math.random() * 5,
          rot: Math.random() * Math.PI,
          vr: (Math.random() - 0.5) * 0.25,
          color: COLORS[i % COLORS.length],
          life: 1.0 + Math.random() * 0.35
        });
      }
      if (!rafId) rafId = requestAnimationFrame(tick);
    },
    celebrate() {
      this.burst({ getBoundingClientRect: () => ({ left: canvas.width * 0.25, top: canvas.height * 0.25, width: 10, height: 10 }) }, 32);
      this.burst({ getBoundingClientRect: () => ({ left: canvas.width * 0.75, top: canvas.height * 0.25, width: 10, height: 10 }) }, 32);
    }
  };
})();

/* ==================== STATE & SKILL TRACKER ==================== */
const MODES = ['sort_game', 'timeline_game', 'flashcards', 'quiz_game'].filter(k => Boolean(APP_DATA[k]));
const ALL_TABS = [...MODES, 'report'];
const THEMES = ['storybook', 'playful_light', 'dark_tech'];

function deterministicShuffle(arr, seed = 7) {
  const copy = arr.slice();
  let s = seed;
  for (let i = copy.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = s % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildSkillCatalog() {
  const map = new Map();
  const palette = ['#0D7A6B', '#D97706', '#7C3AED', '#15803D', '#2563EB', '#BE123C'];
  (APP_DATA.skills || []).forEach((s, i) => {
    map.set(s.id, { id: s.id, name: s.name || s.id, color: s.color || palette[i % palette.length] });
  });
  const ensure = (id) => {
    if (!id) return;
    if (!map.has(id)) map.set(id, { id, name: id, color: palette[map.size % palette.length] });
  };
  if (APP_DATA.sort_game) {
    ensure(APP_DATA.sort_game.skill);
    (APP_DATA.sort_game.cards || []).forEach(c => ensure(c.skill));
  }
  if (APP_DATA.timeline_game) {
    ensure(APP_DATA.timeline_game.skill);
    (APP_DATA.timeline_game.milestones || []).forEach(m => ensure(m.skill));
  }
  if (APP_DATA.flashcards) {
    (APP_DATA.flashcards.cards || []).forEach(c => ensure(c.skill));
  }
  if (APP_DATA.quiz_game) {
    (APP_DATA.quiz_game.questions || []).forEach(q => ensure(q.skill));
  }
  if (map.size === 0) map.set('general', { id: 'general', name: APP_DATA.title || 'General', color: '#0D7A6B' });
  return map;
}

const SKILL_CATALOG = buildSkillCatalog();

function createInitialState() {
  const sortCards = APP_DATA.sort_game ? deterministicShuffle(APP_DATA.sort_game.cards.map((c, idx) => ({ ...c, _uid: c.id || ('sc_' + idx) })), 11) : [];
  const tlMilestones = APP_DATA.timeline_game ? APP_DATA.timeline_game.milestones.map((m, idx) => ({ ...m, _idx: idx, _uid: m.id || ('tl_' + idx) })) : [];
  let tlBank = deterministicShuffle(tlMilestones, 23);
  if (tlBank.length > 1 && tlBank.every((m, i) => m._idx === i)) {
    tlBank = tlBank.slice().reverse();
  }
  const fcCards = APP_DATA.flashcards ? APP_DATA.flashcards.cards.map((c, idx) => ({ ...c, _idx: idx, _uid: c.id || ('fc_' + idx) })) : [];

  return {
    activeTab: MODES[0] || 'report',
    stars: 0,
    streak: 0,
    bestStreak: 0,
    completedModes: new Set(),
    // Per-item first-attempt records: key -> { skill, correct, mode, prompt, note }
    records: {},
    sort: {
      remaining: sortCards,
      placed: {}, // bucketId -> [card]
      selectedId: null,
      feedback: null
    },
    timeline: {
      slots: new Array(tlMilestones.length).fill(null),
      bank: tlBank,
      selectedCardId: null,
      selectedSlot: null,
      feedback: null,
      celebrating: false
    },
    flash: {
      cards: fcCards,
      queue: fcCards.map((_, i) => i),
      known: new Set(),
      retried: new Set(),
      flipped: false,
      feedback: null
    },
    quiz: {
      index: 0,
      answered: {}, // qIndex -> { choice, correct }
      finished: false
    },
    showJson: false
  };
}

let state = createInitialState();

function addStars(n, isRight) {
  if (isRight) {
    state.streak += 1;
    if (state.streak > state.bestStreak) state.bestStreak = state.streak;
    state.stars += n + Math.min(state.streak - 1, 5) * 2;
  } else {
    state.streak = 0;
  }
  updateHud();
}

function recordOutcome(itemKey, skillId, correct, mode, prompt, note = '') {
  const sid = skillId || Array.from(SKILL_CATALOG.keys())[0];
  if (!state.records[itemKey]) {
    state.records[itemKey] = { skill: sid, correct: Boolean(correct), mode, prompt, note };
  }
}

function updateHud() {
  document.getElementById('hud-stars').textContent = String(state.stars);
  document.getElementById('hud-streak').textContent = String(state.streak);
}

function nextTabAfter(modeKey) {
  const i = ALL_TABS.indexOf(modeKey);
  if (i >= 0 && i + 1 < ALL_TABS.length) return ALL_TABS[i + 1];
  return 'report';
}

/* ==================== RENDER NAVIGATION ==================== */
function renderNav() {
  const nav = document.getElementById('mode-nav');
  nav.innerHTML = '';
  ALL_TABS.forEach(tabKey => {
    const meta = UI.tabs[tabKey] || { icon: '✨', label: tabKey };
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mode-tab'
      + (state.activeTab === tabKey ? ' active' : '')
      + (state.completedModes.has(tabKey) ? ' completed' : '');
    btn.dataset.tab = tabKey;

    let badge = '';
    if (tabKey === 'sort_game' && APP_DATA.sort_game) {
      const done = APP_DATA.sort_game.cards.length - state.sort.remaining.length;
      badge = state.completedModes.has(tabKey) ? '✓' : `${done}/${APP_DATA.sort_game.cards.length}`;
    } else if (tabKey === 'timeline_game' && APP_DATA.timeline_game) {
      const done = state.timeline.slots.filter(Boolean).length;
      badge = state.completedModes.has(tabKey) ? '✓' : `${done}/${APP_DATA.timeline_game.milestones.length}`;
    } else if (tabKey === 'flashcards' && APP_DATA.flashcards) {
      badge = state.completedModes.has(tabKey) ? '✓' : `${state.flash.known.size}/${state.flash.cards.length}`;
    } else if (tabKey === 'quiz_game' && APP_DATA.quiz_game) {
      const done = Object.keys(state.quiz.answered).length;
      badge = state.completedModes.has(tabKey) ? '✓' : `${done}/${APP_DATA.quiz_game.questions.length}`;
    } else if (tabKey === 'report') {
      const diag = computeDiagnosis();
      badge = diag.attempted_items > 0 ? `${diag.overall_score_pct}%` : 'JSON';
    }

    btn.innerHTML = `<span aria-hidden="true">${meta.icon}</span><span>${escapeHtml(meta.label)}</span><span class="tab-badge">${escapeHtml(badge)}</span>`;
    btn.addEventListener('click', () => {
      Sound.pop();
      state.activeTab = tabKey;
      render();
    });
    nav.appendChild(btn);
  });
}

/* ==================== RENDER MODE 1: SORT GAME ==================== */
function renderSortGame(stage) {
  const cfg = APP_DATA.sort_game;
  const total = cfg.cards.length;
  const done = total - state.sort.remaining.length;
  const isDone = state.sort.remaining.length === 0;

  let html = `
    <div class="stage-header">
      <div>
        <h2 class="stage-title">${escapeHtml(cfg.title || UI.tabs.sort_game.label)}</h2>
        <p class="stage-instruction">${escapeHtml(cfg.instruction || UI.trayTitle)}</p>
      </div>
      <div class="progress-pill">🗂️ <span dir="ltr">${done} / ${total}</span></div>
    </div>
  `;

  if (state.sort.feedback) {
    const fb = state.sort.feedback;
    html += `
      <div class="feedback-banner ${fb.kind}">
        <span class="feedback-icon">${fb.kind === 'ok' ? '✅' : '💡'}</span>
        <div>${escapeHtml(fb.text)}</div>
      </div>
    `;
  }

  if (!isDone) {
    html += `
      <div class="sort-tray-wrap">
        <div class="tray-label">
          <span>${escapeHtml(state.sort.selectedId ? UI.traySelected : UI.trayTitle)}</span>
        </div>
        <div class="sort-tray" id="sort-tray">
          ${state.sort.remaining.map(c => `
            <button type="button" class="sort-card ${state.sort.selectedId === c._uid ? 'selected' : ''}"
                    draggable="true" data-card-id="${escapeHtml(c._uid)}">
              <span>${escapeHtml(c.icon || '🏷️')}</span>
              <span>${escapeHtml(c.text)}</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;
  } else {
    html += `
      <div class="complete-card">
        <h3>🎉 ${escapeHtml(UI.sortDoneTitle)}</h3>
        <p>${escapeHtml(UI.sortDoneSub)}</p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary" id="sort-next">${escapeHtml(UI.nextMode)}</button>
          <button type="button" class="btn btn-soft" id="sort-replay">${escapeHtml(UI.replayMode)}</button>
        </div>
      </div>
    `;
  }

  html += `<div class="buckets-grid" style="margin-top:${isDone ? '16px' : '0'};">`;
  cfg.buckets.forEach(b => {
    const items = state.sort.placed[b.id] || [];
    const ready = state.sort.selectedId ? 'ready-target' : '';
    html += `
      <div class="bucket ${ready}" data-bucket-id="${escapeHtml(b.id)}" style="--bucket-color:${escapeHtml(b.color || '#0D7A6B')}">
        <div class="bucket-head">
          <div class="bucket-title"><span>${escapeHtml(b.icon || '📦')}</span><span>${escapeHtml(b.label)}</span></div>
          <span class="bucket-count">${items.length}</span>
        </div>
        ${b.hint ? `<div class="bucket-hint">${escapeHtml(b.hint)}</div>` : ''}
        <div class="bucket-items">
          ${items.map(c => `<span class="sorted-chip">✓ ${escapeHtml(c.text)}</span>`).join('')}
        </div>
      </div>
    `;
  });
  html += `</div>`;

  stage.innerHTML = html;

  function attemptDrop(cardId, bucketId, bucketEl) {
    const cardIdx = state.sort.remaining.findIndex(c => c._uid === cardId);
    if (cardIdx < 0) return;
    const card = state.sort.remaining[cardIdx];
    const skillId = card.skill || cfg.skill;
    const targetBucket = cfg.buckets.find(b => b.id === bucketId);
    const correctBucket = cfg.buckets.find(b => b.id === card.bucket);

    if (card.bucket === bucketId) {
      state.sort.remaining.splice(cardIdx, 1);
      if (!state.sort.placed[bucketId]) state.sort.placed[bucketId] = [];
      state.sort.placed[bucketId].push(card);
      state.sort.selectedId = null;
      recordOutcome('sort:' + card._uid, skillId, true, 'sort_game', card.text);
      addStars(10, true);
      Sound.chime(state.streak);
      Confetti.burst(bucketEl, 22);
      state.sort.feedback = {
        kind: 'ok',
        text: card.explain || `${UI.sortOk} (${card.text} ← ${targetBucket ? targetBucket.label : bucketId})`
      };
      if (state.sort.remaining.length === 0) {
        state.completedModes.add('sort_game');
        setTimeout(() => { Sound.fanfare(); Confetti.celebrate(); }, 220);
      }
      render();
    } else {
      recordOutcome(
        'sort:' + card._uid,
        skillId,
        false,
        'sort_game',
        card.text,
        correctBucket ? `${card.text} -> ${correctBucket.label}` : ''
      );
      addStars(0, false);
      Sound.buzz();
      const cardEl = stage.querySelector(`[data-card-id="${CSS.escape(cardId)}"]`);
      if (cardEl) {
        cardEl.classList.remove('shake');
        void cardEl.offsetWidth;
        cardEl.classList.add('shake');
      }
      state.sort.feedback = {
        kind: 'warn',
        text: card.explain || `${card.text} — ${correctBucket ? correctBucket.hint || correctBucket.label : ''}`
      };
      render();
      const afterEl = stage.querySelector(`[data-card-id="${CSS.escape(cardId)}"]`);
      if (afterEl) afterEl.classList.add('shake');
    }
  }

  stage.querySelectorAll('.sort-card').forEach(el => {
    const cid = el.dataset.cardId;
    el.addEventListener('click', () => {
      Sound.pop();
      state.sort.selectedId = (state.sort.selectedId === cid) ? null : cid;
      render();
    });
    el.addEventListener('dragstart', e => {
      e.dataTransfer.setData('text/plain', cid);
      state.sort.selectedId = cid;
      el.classList.add('dragging');
    });
    el.addEventListener('dragend', () => el.classList.remove('dragging'));
  });

  stage.querySelectorAll('.bucket').forEach(el => {
    const bid = el.dataset.bucketId;
    el.addEventListener('click', () => {
      if (state.sort.selectedId) attemptDrop(state.sort.selectedId, bid, el);
    });
    el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('drag-over'); });
    el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
    el.addEventListener('drop', e => {
      e.preventDefault();
      el.classList.remove('drag-over');
      const cid = e.dataTransfer.getData('text/plain') || state.sort.selectedId;
      if (cid) attemptDrop(cid, bid, el);
    });
  });

  const nextBtn = document.getElementById('sort-next');
  if (nextBtn) nextBtn.addEventListener('click', () => { Sound.pop(); state.activeTab = nextTabAfter('sort_game'); render(); });
  const replayBtn = document.getElementById('sort-replay');
  if (replayBtn) replayBtn.addEventListener('click', () => {
    Sound.pop();
    state.sort.remaining = deterministicShuffle(cfg.cards.map((c, idx) => ({ ...c, _uid: c.id || ('sc_' + idx) })), Date.now() % 97);
    state.sort.placed = {};
    state.sort.selectedId = null;
    state.sort.feedback = null;
    render();
  });
}

/* ==================== RENDER MODE 2: TIMELINE BUILDER ==================== */
function renderTimelineGame(stage) {
  const cfg = APP_DATA.timeline_game;
  const total = cfg.milestones.length;
  const placedCount = state.timeline.slots.filter(Boolean).length;
  const isDone = placedCount === total;
  const tlDir = cfg.direction || APP_DATA.dir || 'rtl';
  const isRtl = tlDir === 'rtl';

  const startLabel = cfg.start_label || (isRtl ? 'الأَقْدَم (1)' : 'Oldest (1)');
  const endLabel = cfg.end_label || (isRtl ? `الأَحْدَث (${total})` : `Newest (${total})`);

  // Compute animated train left% along the arrow track
  // In RTL: index 0 is on the FAR RIGHT (~88%), index total-1 is on the FAR LEFT (~12%)
  // In LTR: index 0 is on the FAR LEFT (~12%), index total-1 is on the FAR RIGHT (~88%)
  let furthest = -1;
  for (let i = 0; i < total; i++) {
    if (state.timeline.slots[i]) furthest = i;
  }
  let trainFrac = 0;
  if (total > 1 && furthest >= 0) {
    trainFrac = furthest / (total - 1);
  }
  const trainPct = isRtl ? (88 - trainFrac * 76) : (12 + trainFrac * 76);

  const arrowSvg = isRtl
    ? `<svg class="tl-arrow-svg" viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden="true">
         <defs>
           <linearGradient id="tlGrad" x1="100%" y1="0%" x2="0%" y2="0%">
             <stop offset="0%" stop-color="#0D7A6B"/>
             <stop offset="100%" stop-color="#15803D"/>
           </linearGradient>
         </defs>
         <rect x="44" y="14" width="936" height="12" rx="6" fill="url(#tlGrad)"/>
         <polygon points="8,20 54,4 54,36" fill="#15803D"/>
       </svg>`
    : `<svg class="tl-arrow-svg" viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden="true">
         <defs>
           <linearGradient id="tlGrad" x1="0%" y1="0%" x2="100%" y2="0%">
             <stop offset="0%" stop-color="#0D7A6B"/>
             <stop offset="100%" stop-color="#15803D"/>
           </linearGradient>
         </defs>
         <rect x="20" y="14" width="936" height="12" rx="6" fill="url(#tlGrad)"/>
         <polygon points="992,20 946,4 946,36" fill="#15803D"/>
       </svg>`;

  let html = `
    <div class="stage-header">
      <div>
        <h2 class="stage-title">${escapeHtml(cfg.title || UI.tabs.timeline_game.label)}</h2>
        <p class="stage-instruction">${escapeHtml(cfg.instruction || UI.tlPromptTap)}</p>
      </div>
      <div class="progress-pill">🚂 <span dir="ltr">${placedCount} / ${total}</span></div>
    </div>
  `;

  if (state.timeline.feedback) {
    const fb = state.timeline.feedback;
    html += `
      <div class="feedback-banner ${fb.kind}">
        <span class="feedback-icon">${fb.kind === 'ok' ? '🚂' : '🧭'}</span>
        <div>${escapeHtml(fb.text)}</div>
      </div>
    `;
  }

  html += `
    <div class="timeline-stage">
      <div class="timeline-endpoints" style="direction:${tlDir};">
        <span class="endpoint-pill">${escapeHtml(startLabel)}</span>
        <span class="endpoint-pill">${escapeHtml(endLabel)}</span>
      </div>
      <div class="timeline-slots" style="direction:${tlDir}; --slot-count:${total};">
        ${state.timeline.slots.map((m, idx) => {
          const isSel = state.timeline.selectedSlot === idx;
          if (m) {
            return `
              <div class="tl-slot filled" data-slot="${idx}">
                <span class="tl-slot-num">${idx + 1}</span>
                <span style="font-size:24px;">${escapeHtml(m.icon || '📍')}</span>
                <span class="tl-year-badge">${escapeHtml(m.year)}</span>
                ${m.date ? `<span class="tl-date-sub">${escapeHtml(m.date)}</span>` : ''}
                <div class="tl-title-main">${escapeHtml(m.title)}</div>
              </div>
            `;
          }
          return `
            <button type="button" class="tl-slot ${isSel ? 'slot-selected' : ''}" data-slot="${idx}">
              <span class="tl-slot-num">${idx + 1}</span>
              <span style="font-size:24px;opacity:0.45;">📍</span>
              <span class="tl-empty-hint">${escapeHtml(UI.tlSlotEmpty)}</span>
            </button>
          `;
        }).join('')}
      </div>
      <div class="tl-track-wrap">
        ${arrowSvg}
        <div class="tl-train ${state.timeline.celebrating ? 'celebrate' : ''}" id="tl-train" style="left:${trainPct}%;">
          <span>🚂</span>
        </div>
      </div>
    </div>
  `;

  if (!isDone) {
    html += `
      <div class="tl-bank">
        ${state.timeline.bank.map(m => `
          <button type="button" class="tl-card ${state.timeline.selectedCardId === m._uid ? 'selected' : ''}"
                  draggable="true" data-tl-card="${escapeHtml(m._uid)}">
            <div class="tl-card-top">
              <span class="tl-year-badge" style="background:${escapeHtml(m.color || '#0D7A6B')}">${escapeHtml(m.year)}</span>
              <span style="font-size:22px;">${escapeHtml(m.icon || '📅')}</span>
            </div>
            ${m.date ? `<div class="tl-date-sub">${escapeHtml(m.date)}</div>` : ''}
            <div class="tl-title-main">${escapeHtml(m.title)}</div>
          </button>
        `).join('')}
      </div>
    `;
  } else {
    html += `
      <div class="complete-card">
        <h3>🎉 ${escapeHtml(UI.tlDoneTitle)}</h3>
        <p>${escapeHtml(UI.tlDoneSub)}</p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary" id="tl-next">${escapeHtml(UI.nextMode)}</button>
          <button type="button" class="btn btn-soft" id="tl-replay">${escapeHtml(UI.replayMode)}</button>
        </div>
      </div>
    `;
  }

  stage.innerHTML = html;

  function placeMilestone(cardUid, slotIndex, slotEl) {
    if (state.timeline.slots[slotIndex]) return;
    const bIdx = state.timeline.bank.findIndex(m => m._uid === cardUid);
    if (bIdx < 0) return;
    const item = state.timeline.bank[bIdx];
    const skillId = item.skill || cfg.skill;

    if (item._idx === slotIndex) {
      state.timeline.slots[slotIndex] = item;
      state.timeline.bank.splice(bIdx, 1);
      state.timeline.selectedCardId = null;
      state.timeline.selectedSlot = null;
      recordOutcome('tl:' + item._uid, skillId, true, 'timeline_game', `${item.year} — ${item.title}`);
      addStars(15, true);
      Sound.chime(state.streak);
      Confetti.burst(slotEl, 24);
      state.timeline.feedback = { kind: 'ok', text: UI.tlOk };
      if (state.timeline.bank.length === 0) {
        state.completedModes.add('timeline_game');
        state.timeline.celebrating = true;
        setTimeout(() => { Sound.fanfare(); Confetti.celebrate(); }, 250);
      }
      render();
    } else {
      recordOutcome(
        'tl:' + item._uid,
        skillId,
        false,
        'timeline_game',
        `${item.year} — ${item.title}`,
        `${UI.tlSlotExpected} ${item._idx + 1}`
      );
      addStars(0, false);
      Sound.buzz();
      state.timeline.feedback = {
        kind: 'warn',
        text: item.hint || (isRtl ? UI.tlWrongRtl : UI.tlWrongLtr)
      };
      render();
      const badSlot = stage.querySelector(`[data-slot="${slotIndex}"]`);
      if (badSlot) badSlot.classList.add('shake');
    }
  }

  stage.querySelectorAll('[data-tl-card]').forEach(el => {
    const uid = el.dataset.tlCard;
    el.addEventListener('click', () => {
      Sound.pop();
      if (state.timeline.selectedSlot !== null) {
        const slotEl = stage.querySelector(`[data-slot="${state.timeline.selectedSlot}"]`);
        placeMilestone(uid, state.timeline.selectedSlot, slotEl);
      } else {
        state.timeline.selectedCardId = (state.timeline.selectedCardId === uid) ? null : uid;
        render();
      }
    });
    el.addEventListener('dragstart', e => {
      e.dataTransfer.setData('text/plain', uid);
      state.timeline.selectedCardId = uid;
    });
  });

  stage.querySelectorAll('.tl-slot:not(.filled)').forEach(el => {
    const sIdx = Number(el.dataset.slot);
    el.addEventListener('click', () => {
      if (state.timeline.selectedCardId) {
        placeMilestone(state.timeline.selectedCardId, sIdx, el);
      } else {
        Sound.pop();
        state.timeline.selectedSlot = (state.timeline.selectedSlot === sIdx) ? null : sIdx;
        render();
      }
    });
    el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('drag-over'); });
    el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
    el.addEventListener('drop', e => {
      e.preventDefault();
      el.classList.remove('drag-over');
      const uid = e.dataTransfer.getData('text/plain') || state.timeline.selectedCardId;
      if (uid) placeMilestone(uid, sIdx, el);
    });
  });

  const nextBtn = document.getElementById('tl-next');
  if (nextBtn) nextBtn.addEventListener('click', () => { Sound.pop(); state.activeTab = nextTabAfter('timeline_game'); render(); });
  const replayBtn = document.getElementById('tl-replay');
  if (replayBtn) replayBtn.addEventListener('click', () => {
    Sound.pop();
    const ms = cfg.milestones.map((m, idx) => ({ ...m, _idx: idx, _uid: m.id || ('tl_' + idx) }));
    state.timeline.slots = new Array(ms.length).fill(null);
    state.timeline.bank = deterministicShuffle(ms, Date.now() % 89);
    state.timeline.selectedCardId = null;
    state.timeline.selectedSlot = null;
    state.timeline.feedback = null;
    state.timeline.celebrating = false;
    render();
  });
}

/* ==================== RENDER MODE 3: 3D FLASHCARDS ==================== */
function renderFlashcards(stage) {
  const cfg = APP_DATA.flashcards;
  const total = state.flash.cards.length;
  const knownCount = state.flash.known.size;
  const isDone = state.flash.queue.length === 0;
  const retryCount = state.flash.queue.filter(i => state.flash.retried.has(i)).length;

  let html = `
    <div class="stage-header">
      <div>
        <h2 class="stage-title">${escapeHtml(cfg.title || UI.tabs.flashcards.label)}</h2>
        <p class="stage-instruction">${escapeHtml(cfg.instruction || UI.fcFlipHint)}</p>
      </div>
      <div class="progress-pill">🃏 <span dir="ltr">${knownCount} / ${total}</span></div>
    </div>
    <div class="fc-stats">
      <span class="fc-chip good">✓ ${escapeHtml(UI.fcKnownStat)}: ${knownCount}</span>
      <span class="fc-chip">📚 ${escapeHtml(UI.fcLeftStat)}: ${state.flash.queue.length}</span>
      ${retryCount > 0 ? `<span class="fc-chip retry">↻ ${escapeHtml(UI.fcRetryStat)}: ${retryCount}</span>` : ''}
    </div>
  `;

  if (state.flash.feedback) {
    html += `
      <div class="feedback-banner ${state.flash.feedback.kind}">
        <span class="feedback-icon">🔁</span>
        <div>${escapeHtml(state.flash.feedback.text)}</div>
      </div>
    `;
  }

  if (isDone) {
    html += `
      <div class="complete-card">
        <h3>🎉 ${escapeHtml(UI.fcDoneTitle)}</h3>
        <p>${escapeHtml(UI.fcDoneSub)}</p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary" id="fc-next">${escapeHtml(UI.nextMode)}</button>
          <button type="button" class="btn btn-soft" id="fc-replay">${escapeHtml(UI.replayMode)}</button>
        </div>
      </div>
    `;
  } else {
    const currentIdx = state.flash.queue[0];
    const card = state.flash.cards[currentIdx];
    const isRetry = state.flash.retried.has(currentIdx);

    html += `
      <div class="fc-scene">
        <div class="fc-card ${state.flash.flipped ? 'flipped' : ''}" id="fc-card" role="button" tabindex="0" aria-label="Flip flashcard">
          <div class="fc-face fc-front">
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:center;">
              <span class="fc-tag">${escapeHtml(card.tag || card.skill || '🃏')}</span>
              ${isRetry ? `<span class="fc-chip retry" style="padding:3px 10px;font-size:12.5px;">↻ ${escapeHtml(UI.fcReview)}</span>` : ''}
            </div>
            <div class="fc-prompt">${escapeHtml(card.front)}</div>
            <div class="fc-flip-cue">${escapeHtml(UI.fcFlipHint)}</div>
          </div>
          <div class="fc-face fc-back">
            <span class="fc-tag">${escapeHtml(card.tag || card.skill || '✓')}</span>
            <div class="fc-answer">${escapeHtml(card.back)}</div>
            ${card.tip ? `<div class="fc-tip">💡 ${escapeHtml(card.tip)}</div>` : ''}
            <div class="fc-flip-cue">${escapeHtml(UI.fcBackHint)}</div>
          </div>
        </div>
      </div>
      <div class="fc-actions">
        <button type="button" class="btn btn-emerald" id="fc-know">${escapeHtml(UI.fcKnow)}</button>
        <button type="button" class="btn btn-amber" id="fc-review">${escapeHtml(UI.fcReview)}</button>
      </div>
    `;
  }

  stage.innerHTML = html;

  const cardEl = document.getElementById('fc-card');
  if (cardEl) {
    const flip = () => {
      Sound.flip();
      state.flash.flipped = !state.flash.flipped;
      cardEl.classList.toggle('flipped', state.flash.flipped);
    };
    cardEl.addEventListener('click', flip);
    cardEl.addEventListener('keydown', e => {
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); }
    });
  }

  const knowBtn = document.getElementById('fc-know');
  if (knowBtn) {
    knowBtn.addEventListener('click', () => {
      const idx = state.flash.queue.shift();
      const card = state.flash.cards[idx];
      state.flash.known.add(idx);
      state.flash.flipped = false;
      state.flash.feedback = null;
      recordOutcome('fc:' + card._uid, card.skill, !state.flash.retried.has(idx), 'flashcards', card.front);
      addStars(10, true);
      Sound.chime(state.streak);
      Confetti.burst(knowBtn, 18);
      if (state.flash.queue.length === 0) {
        state.completedModes.add('flashcards');
        setTimeout(() => { Sound.fanfare(); Confetti.celebrate(); }, 220);
      }
      render();
    });
  }

  const revBtn = document.getElementById('fc-review');
  if (revBtn) {
    revBtn.addEventListener('click', () => {
      const idx = state.flash.queue.shift();
      const card = state.flash.cards[idx];
      state.flash.retried.add(idx);
      // Spaced-repetition re-insert 2 cards later (or end of queue)
      const insertAt = Math.min(2, state.flash.queue.length);
      state.flash.queue.splice(insertAt, 0, idx);
      state.flash.flipped = false;
      state.flash.feedback = { kind: 'info', text: UI.fcRetryToast };
      recordOutcome('fc:' + card._uid, card.skill, false, 'flashcards', card.front, UI.fcReviewNote);
      addStars(0, false);
      Sound.pop();
      render();
    });
  }

  const nextBtn = document.getElementById('fc-next');
  if (nextBtn) nextBtn.addEventListener('click', () => { Sound.pop(); state.activeTab = nextTabAfter('flashcards'); render(); });
  const replayBtn = document.getElementById('fc-replay');
  if (replayBtn) replayBtn.addEventListener('click', () => {
    Sound.pop();
    state.flash.queue = state.flash.cards.map((_, i) => i);
    state.flash.known = new Set();
    state.flash.retried = new Set();
    state.flash.flipped = false;
    state.flash.feedback = null;
    render();
  });
}

/* ==================== RENDER MODE 4: QUIZ ARENA ==================== */
function renderQuizGame(stage) {
  const cfg = APP_DATA.quiz_game;
  const qs = cfg.questions;
  const total = qs.length;
  const answeredCount = Object.keys(state.quiz.answered).length;
  const qIdx = Math.min(state.quiz.index, total - 1);
  const q = qs[qIdx];
  const ansRec = state.quiz.answered[qIdx];
  const skillObj = SKILL_CATALOG.get(q.skill) || null;

  let html = `
    <div class="stage-header">
      <div>
        <h2 class="stage-title">${escapeHtml(cfg.title || UI.tabs.quiz_game.label)}</h2>
        <p class="stage-instruction">${escapeHtml(cfg.instruction || '')}</p>
      </div>
      <div class="progress-pill">🏆 <span dir="ltr">${qIdx + 1} / ${total}</span></div>
    </div>
    <div class="quiz-dots">
      ${qs.map((_, i) => {
        const r = state.quiz.answered[i];
        const cls = r ? (r.correct ? 'right' : 'wrong') : (i === qIdx ? 'current' : '');
        return `<span class="q-dot ${cls}" title="${i + 1}"></span>`;
      }).join('')}
    </div>
  `;

  if (state.quiz.finished) {
    const rightCount = Object.values(state.quiz.answered).filter(a => a.correct).length;
    html += `
      <div class="complete-card">
        <h3>🏆 ${escapeHtml(UI.quizDoneTitle)} (${rightCount} / ${total})</h3>
        <p>${escapeHtml(UI.reportSub)}</p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary" id="quiz-to-report">${escapeHtml(UI.quizToReport)}</button>
          <button type="button" class="btn btn-soft" id="quiz-replay">${escapeHtml(UI.replayMode)}</button>
        </div>
      </div>
    `;
    stage.innerHTML = html;
    document.getElementById('quiz-to-report').addEventListener('click', () => {
      Sound.pop(); state.activeTab = 'report'; render();
    });
    document.getElementById('quiz-replay').addEventListener('click', () => {
      Sound.pop();
      state.quiz = { index: 0, answered: {}, finished: false };
      render();
    });
    return;
  }

  const isTf = q.type === 'tf';
  const options = isTf
    ? [{ label: UI.tfTrue, value: true, letter: '✓' }, { label: UI.tfFalse, value: false, letter: '✗' }]
    : q.options.map((txt, i) => ({ label: txt, value: i, letter: (UI.quizLetters || ['A','B','C','D'])[i] || String(i + 1) }));

  html += `
    <div class="quiz-card">
      ${skillObj ? `<span class="fc-tag" style="color:${escapeHtml(skillObj.color)};">${escapeHtml(skillObj.name)}</span>` : ''}
      <div class="quiz-prompt">${escapeHtml(q.prompt)}</div>
      <div class="quiz-options">
        ${options.map((opt, idx) => {
          let cls = '';
          if (ansRec) {
            const isCorrectOpt = opt.value === q.answer;
            const isChosenOpt = opt.value === ansRec.choice;
            if (isCorrectOpt) cls = 'correct';
            else if (isChosenOpt && !ansRec.correct) cls = 'wrong';
          }
          return `
            <button type="button" class="quiz-opt ${cls}" data-opt-idx="${idx}" ${ansRec ? 'disabled' : ''}>
              <span class="quiz-opt-letter">${escapeHtml(opt.letter)}</span>
              <span>${escapeHtml(opt.label)}</span>
            </button>
          `;
        }).join('')}
      </div>
    </div>
  `;

  if (ansRec) {
    html += `
      <div class="feedback-banner ${ansRec.correct ? 'ok' : 'warn'}">
        <span class="feedback-icon">${ansRec.correct ? '🌟' : '💡'}</span>
        <div>
          <strong>${escapeHtml(ansRec.correct ? UI.quizCorrect : UI.quizWrong)}</strong>
          ${q.explain ? `<div style="margin-top:4px;">${escapeHtml(q.explain)}</div>` : ''}
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;">
        <button type="button" class="btn btn-primary" id="quiz-next-btn">
          ${escapeHtml(qIdx + 1 < total ? UI.quizNext : UI.quizToReport)}
        </button>
      </div>
    `;
  }

  stage.innerHTML = html;

  stage.querySelectorAll('.quiz-opt:not(:disabled)').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.optIdx);
      const chosenVal = options[idx].value;
      const isRight = chosenVal === q.answer;
      state.quiz.answered[qIdx] = { choice: chosenVal, correct: isRight };
      recordOutcome('quiz:' + (q.id || qIdx), q.skill, isRight, 'quiz_game', q.prompt, q.explain || '');
      addStars(15, isRight);
      if (isRight) {
        Sound.chime(state.streak);
        Confetti.burst(btn, 22);
      } else {
        Sound.buzz();
      }
      if (Object.keys(state.quiz.answered).length === total) {
        state.completedModes.add('quiz_game');
      }
      render();
      if (!isRight) {
        const badBtn = stage.querySelector(`[data-opt-idx="${idx}"]`);
        if (badBtn) badBtn.classList.add('shake');
      }
    });
  });

  const nextBtn = document.getElementById('quiz-next-btn');
  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      Sound.pop();
      if (qIdx + 1 < total) {
        state.quiz.index += 1;
        render();
      } else {
        state.quiz.finished = true;
        Sound.fanfare();
        Confetti.celebrate();
        state.activeTab = 'report';
        render();
      }
    });
  }
}

/* ==================== PARENT PRACTICE REPORT & DIAGNOSIS JSON ==================== */
/* Practice accuracy only. The 80% band below picks a colour and the 'mastered' key (kept for old readers);
   it is NOT the mastery rule. A skill is secure when answered alone on fresh questions (one written answer,
   or two chosen answers in two different formats) and retained when still answered alone a week later. */
function computeDiagnosis() {
  const bySkill = {};
  SKILL_CATALOG.forEach((s, id) => {
    bySkill[id] = { id, name: s.name, color: s.color, correct: 0, total: 0 };
  });
  const missedItems = [];
  let totalCorrect = 0;
  let totalAttempted = 0;

  Object.values(state.records).forEach(rec => {
    if (!bySkill[rec.skill]) {
      bySkill[rec.skill] = { id: rec.skill, name: rec.skill, color: '#0D7A6B', correct: 0, total: 0 };
    }
    bySkill[rec.skill].total += 1;
    totalAttempted += 1;
    if (rec.correct) {
      bySkill[rec.skill].correct += 1;
      totalCorrect += 1;
    } else {
      missedItems.push({
        mode: rec.mode,
        skill: rec.skill,
        prompt: rec.prompt,
        note: rec.note || ''
      });
    }
  });

  const breakdown = Object.values(bySkill).map(s => {
    const pct = s.total > 0 ? Math.round((s.correct / s.total) * 100) : null;
    let status = 'not_attempted';
    if (pct !== null) {
      status = pct >= 80 ? 'mastered' : (pct >= 50 ? 'needs_practice' : 'round_2_focus');
    }
    return { id: s.id, name: s.name, color: s.color, correct: s.correct, total: s.total, pct, status };
  });

  const mastered = breakdown.filter(b => b.status === 'mastered').map(b => ({ id: b.id, name: b.name, pct: b.pct }));
  const weak = breakdown.filter(b => b.status === 'needs_practice' || b.status === 'round_2_focus').map(b => ({ id: b.id, name: b.name, pct: b.pct }));
  const overall = totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : 0;
  const roundNum = Number(APP_DATA.round || 1);

  return {
    kind: 'study_app_diagnosis',
    app_title: APP_DATA.title || '',
    subject: APP_DATA.subject || '',
    grade: APP_DATA.grade || '',
    round: roundNum,
    next_round: roundNum + 1,
    overall_score_pct: overall,
    attempted_items: totalAttempted,
    stars: state.stars,
    best_streak: state.bestStreak,
    modes_completed: Array.from(state.completedModes),
    mastered_skills: mastered,
    weak_skills: weak,
    skill_breakdown: breakdown.map(({ color, ...rest }) => rest),
    _ui_breakdown: breakdown,
    missed_items: missedItems,
    recommended_round_2_focus: weak.length > 0 ? weak.map(w => `${w.id}: ${w.name} (${w.pct}%)`) : ['No weak skill in practice — check each skill alone on fresh questions (a new sheet) to make it secure.']
  };
}

function copyTextOffline(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); } catch (_) {}
  document.body.removeChild(ta);
}

function renderReport(stage) {
  const diag = computeDiagnosis();
  const exportPayload = { ...diag };
  delete exportPayload._ui_breakdown;
  const jsonText = JSON.stringify(exportPayload, null, 2);

  let html = `
    <div class="stage-header">
      <div>
        <h2 class="stage-title">📊 ${escapeHtml(UI.reportTitle)}</h2>
        <p class="stage-instruction">${escapeHtml(UI.reportSub)}</p>
      </div>
      <div class="progress-pill">⭐ ${state.stars}</div>
    </div>

    <div class="report-kpis">
      <div class="kpi-box">
        <div class="kpi-val">${diag.overall_score_pct}%</div>
        <div class="kpi-lbl">${escapeHtml(UI.kpiMastery)}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-val" style="color:var(--gold);">${state.stars}</div>
        <div class="kpi-lbl">${escapeHtml(UI.kpiStars)}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-val" style="color:var(--crimson);">${state.bestStreak}</div>
        <div class="kpi-lbl">${escapeHtml(UI.kpiStreak)}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-val" style="color:var(--emerald);">${state.completedModes.size}/${MODES.length}</div>
        <div class="kpi-lbl">${escapeHtml(UI.kpiModes)}</div>
      </div>
    </div>

    <div class="skill-list">
      ${diag._ui_breakdown.map(s => {
        const pct = s.pct === null ? 0 : s.pct;
        let stClass = 'pending', stLabel = UI.stPending, barColor = s.color;
        if (s.status === 'mastered') { stClass = 'mastered'; stLabel = UI.stMastered; barColor = 'var(--emerald)'; }
        else if (s.status === 'needs_practice') { stClass = 'practice'; stLabel = UI.stPractice; barColor = 'var(--gold)'; }
        else if (s.status === 'round_2_focus') { stClass = 'focus'; stLabel = UI.stFocus; barColor = 'var(--crimson)'; }
        return `
          <div class="skill-row">
            <div class="skill-row-top">
              <div class="skill-name">
                <span class="skill-dot" style="background:${escapeHtml(s.color)};"></span>
                <span>${escapeHtml(s.name)}</span>
              </div>
              <span class="skill-status ${stClass}">${escapeHtml(stLabel)}</span>
            </div>
            <div class="bar-track">
              <div class="bar-fill" style="width:${pct}%;background:${barColor};"></div>
            </div>
            <div class="skill-meta">
              ${s.total > 0 ? `<span dir="ltr">${s.correct} / ${s.total} (${pct}%)</span> — ${escapeHtml(UI.firstTry)}` : escapeHtml(UI.stPending)}
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  if (diag.missed_items.length > 0) {
    html += `
      <div class="missed-box">
        <h3>🎯 ${escapeHtml(UI.missedTitle)}</h3>
        <ul>
          ${diag.missed_items.map(m => `<li><strong>[${escapeHtml(m.skill)}]</strong> ${escapeHtml(m.prompt)}${m.note ? ` — <em>${escapeHtml(m.note)}</em>` : ''}</li>`).join('')}
        </ul>
      </div>
    `;
  } else if (diag.attempted_items > 0) {
    html += `
      <div class="feedback-banner ok">
        <span class="feedback-icon">🏆</span>
        <div>${escapeHtml(UI.allPerfect)}</div>
      </div>
    `;
  }

  html += `
    <div class="report-actions">
      <button type="button" class="btn btn-primary" id="btn-copy-diag">${escapeHtml(UI.copyBtn)}</button>
      <button type="button" class="btn btn-soft" id="btn-toggle-json">${escapeHtml(UI.toggleJson)}</button>
      <button type="button" class="btn btn-soft" id="btn-reset-all">${escapeHtml(UI.resetAll)}</button>
    </div>
    <pre class="json-preview ${state.showJson ? 'open' : ''}" id="diag-json-pre">${escapeHtml(jsonText)}</pre>
  `;

  stage.innerHTML = html;

  const copyBtn = document.getElementById('btn-copy-diag');
  copyBtn.addEventListener('click', () => {
    Sound.chime(3);
    copyTextOffline(jsonText).then(() => {
      copyBtn.textContent = UI.copiedBtn;
      copyBtn.classList.remove('btn-primary');
      copyBtn.classList.add('btn-emerald');
      setTimeout(() => {
        copyBtn.textContent = UI.copyBtn;
        copyBtn.classList.remove('btn-emerald');
        copyBtn.classList.add('btn-primary');
      }, 2800);
    });
  });

  document.getElementById('btn-toggle-json').addEventListener('click', () => {
    Sound.pop();
    state.showJson = !state.showJson;
    document.getElementById('diag-json-pre').classList.toggle('open', state.showJson);
  });

  document.getElementById('btn-reset-all').addEventListener('click', () => {
    Sound.pop();
    state = createInitialState();
    render();
  });
}

/* ==================== MAIN RENDER & CONTROLS ==================== */
function render() {
  updateHud();
  renderNav();
  const stage = document.getElementById('stage');
  if (state.activeTab === 'sort_game' && APP_DATA.sort_game) renderSortGame(stage);
  else if (state.activeTab === 'timeline_game' && APP_DATA.timeline_game) renderTimelineGame(stage);
  else if (state.activeTab === 'flashcards' && APP_DATA.flashcards) renderFlashcards(stage);
  else if (state.activeTab === 'quiz_game' && APP_DATA.quiz_game) renderQuizGame(stage);
  else renderReport(stage);
}

document.getElementById('btn-mute').addEventListener('click', (e) => {
  const m = Sound.toggle();
  e.currentTarget.textContent = m ? '🔇' : '🔊';
});

document.getElementById('btn-theme').addEventListener('click', () => {
  Sound.pop();
  const cur = document.body.getAttribute('data-theme') || 'storybook';
  const next = THEMES[(THEMES.indexOf(cur) + 1) % THEMES.length];
  document.body.setAttribute('data-theme', next);
});

render();
</script>
</body>
</html>
"""


def compile_app(spec_path: Path, out_path: Path, embed_fonts: bool = True, fonts_dir: Path | None = None) -> None:
    try:
        raw_spec = json.loads(spec_path.read_text(encoding="utf-8"))
    except Exception as exc:
        raise SystemExit(f"[build_app] Failed to parse JSON {spec_path}: {exc}")

    errors = validate_app_spec(raw_spec)
    if errors:
        msg = "\n  - ".join(errors)
        raise SystemExit(f"[build_app] Invalid app.json:\n  - {msg}")

    digits_mode = raw_spec.get("digits", "western")
    spec = normalize_obj_digits(raw_spec, mode=digits_mode)

    lang = str(spec.get("lang", "ar"))
    direction = str(spec.get("dir") or ("rtl" if lang.lower().startswith("ar") else "ltr"))
    theme = str(spec.get("theme", "storybook"))
    title = str(spec.get("title", "Interactive Study App"))
    subtitle = str(spec.get("subtitle", ""))

    fdir = fonts_dir or DEFAULT_FONTS_DIR
    out_path.parent.mkdir(parents=True, exist_ok=True)
    font_css = build_font_css(fdir, out_path, embed=embed_fonts)

    # Escape </script> safely inside embedded JSON
    safe_json = json.dumps(spec, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")

    rendered = (
        HTML_TEMPLATE
        .replace("__LANG__", html.escape(lang, quote=True))
        .replace("__DIR__", html.escape(direction, quote=True))
        .replace("__THEME__", html.escape(theme, quote=True))
        .replace("__TITLE_ESC__", html.escape(title))
        .replace("__SUBTITLE_ESC__", html.escape(subtitle))
        .replace("__FONT_CSS__", font_css)
        .replace("__APP_JSON__", safe_json)
    )

    out_path.write_text(rendered, encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Compile a study_app JSON into a single self-contained offline HTML5 study mini-game app."
    )
    parser.add_argument("spec", type=Path, help="Path to app.json (kind: 'study_app')")
    parser.add_argument("--out", "-o", type=Path, required=True, help="Output HTML file path (e.g. study-app.html)")
    parser.add_argument(
        "--link-fonts",
        action="store_true",
        help="Link local fonts via relative URLs instead of embedding base64 data URIs (default: embed for 1-file portability)."
    )
    parser.add_argument(
        "--fonts-dir",
        type=Path,
        default=None,
        help="Optional custom fonts directory (defaults to study-loop-kit/assets/fonts/)."
    )
    args = parser.parse_args(argv)

    if not args.spec.is_file():
        print(f"[build_app] Input file not found: {args.spec}", file=sys.stderr)
        return 1

    compile_app(args.spec, args.out, embed_fonts=not args.link_fonts, fonts_dir=args.fonts_dir)
    size_kb = args.out.stat().st_size / 1024.0
    print(f"[build_app] Built offline study app -> {args.out} ({size_kb:.1f} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
