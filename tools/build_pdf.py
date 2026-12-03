#!/usr/bin/env python3
"""Printable A4 PDF builder for Study Loop Kit.

Supports two JSON spec kinds:
  - "kind": "exam"    -> Multi-page A4 Diagnostic Exam PDF (child pages with two small
                         help tick boxes beside every keyed item, + optional Parent
                         Guide with Skill Map + Answer Key page). "tick_boxes": false
                         at exam level (or on one block) hides the boxes.
  - "kind": "summary" -> 1-page color-coded visual A4 Summary Sheet ("مُلَخَّص")

CLI:
  python3 tools/build_pdf.py <spec.json> --out <output.pdf> [--html-out <debug.html>]
"""
from __future__ import annotations

import argparse
import html as html_lib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

TOOLS_DIR = Path(__file__).resolve().parent
REPO_ROOT = TOOLS_DIR.parent
DEFAULT_FONTS_DIR = REPO_ROOT / "assets" / "fonts"

if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

try:
    import common as _common  # type: ignore
except ImportError:
    _common = None


# ---------------------------------------------------------------------------
# Portable helpers (delegating to sibling common.py with standalone fallback)
# ---------------------------------------------------------------------------

_EASTERN_TO_WESTERN = str.maketrans("٠١٢٣٤٥٦٧٨٩٪٫", "0123456789%.")
_WESTERN_TO_EASTERN = str.maketrans("0123456789%", "٠١٢٣٤٥٦٧٨٩٪")


def normalize_digits(text: Any, mode: str = "western") -> str:
    s = "" if text is None else str(text)
    if _common is not None and hasattr(_common, "normalize_digits"):
        try:
            return _common.normalize_digits(s, mode=mode)
        except TypeError:
            return _common.normalize_digits(s, mode)
    if mode == "eastern":
        return s.translate(_WESTERN_TO_EASTERN)
    return s.translate(_EASTERN_TO_WESTERN)


def find_chrome() -> str:
    if _common is not None and hasattr(_common, "find_chrome"):
        ch = _common.find_chrome()
        if ch:
            return str(ch)
    env_ch = os.environ.get("CHROME") or os.environ.get("CHROME_PATH")
    if env_ch and os.path.exists(env_ch):
        return env_ch
    candidates = [
        shutil.which("google-chrome"),
        shutil.which("chromium"),
        shutil.which("chromium-browser"),
        shutil.which("chrome"),
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
        "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
    ]
    for c in candidates:
        if c and os.path.exists(c):
            return c
    raise RuntimeError(
        "Chrome/Chromium not found. Install Google Chrome or set CHROME=/path/to/chrome."
    )


def html_to_pdf(html_path: str | Path, pdf_path: str | Path) -> Path:
    html_p = Path(html_path).resolve()
    pdf_p = Path(pdf_path).resolve()
    pdf_p.parent.mkdir(parents=True, exist_ok=True)
    if _common is not None and hasattr(_common, "html_to_pdf"):
        _common.html_to_pdf(str(html_p), str(pdf_p))
        if pdf_p.exists() and pdf_p.stat().st_size > 0:
            return pdf_p
    chrome = find_chrome()
    cmd = [
        chrome,
        "--headless=new",
        "--disable-gpu",
        "--no-pdf-header-footer",
        "--allow-file-access-from-files",
        f"--print-to-pdf={pdf_p}",
        html_p.as_uri(),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0 or not pdf_p.exists() or pdf_p.stat().st_size == 0:
        raise RuntimeError(
            f"Chrome headless PDF export failed (rc={proc.returncode}): {proc.stderr.strip()}"
        )
    return pdf_p


def get_fonts_dir() -> Path:
    if _common is not None and hasattr(_common, "FONTS_DIR"):
        p = Path(_common.FONTS_DIR)
        if p.exists():
            return p
    return DEFAULT_FONTS_DIR


def build_font_css() -> str:
    """Emit @font-face rules with crisp Scheherazade + Baloo (with Readex Latin digits)."""
    parts: list[str] = []
    if _common is not None and hasattr(_common, "font_face_css"):
        try:
            parts.append(_common.font_face_css())
        except Exception:
            pass

    fdir = get_fonts_dir()
    if fdir.exists():
        def uri(name: str) -> str:
            return (fdir / name).resolve().as_uri()

        rules: list[str] = []
        if (fdir / "ScheherazadeNew-Regular.ttf").exists():
            rules.append(
                f"@font-face{{font-family:'SLK-Sch';font-weight:400;"
                f"src:url('{uri('ScheherazadeNew-Regular.ttf')}') format('truetype');}}"
            )
        if (fdir / "ScheherazadeNew-Bold.ttf").exists():
            rules.append(
                f"@font-face{{font-family:'SLK-SchB';font-weight:700;"
                f"src:url('{uri('ScheherazadeNew-Bold.ttf')}') format('truetype');}}"
            )
        if (fdir / "baloo-arabic-700.woff2").exists():
            rules.append(
                f"@font-face{{font-family:'SLK-Baloo';font-weight:700;"
                f"src:url('{uri('baloo-arabic-700.woff2')}') format('woff2');}}"
            )
        if (fdir / "readex-latin-700.woff2").exists():
            rules.append(
                f"@font-face{{font-family:'SLK-Baloo';font-weight:700;"
                f"unicode-range:U+0020-007F;"
                f"src:url('{uri('readex-latin-700.woff2')}') format('woff2');}}"
            )
        if (fdir / "readex-arabic-400.woff2").exists():
            rules.append(
                f"@font-face{{font-family:'SLK-Readex';font-weight:400;"
                f"src:url('{uri('readex-arabic-400.woff2')}') format('woff2');}}"
            )
        if (fdir / "readex-latin-400.woff2").exists():
            rules.append(
                f"@font-face{{font-family:'SLK-Readex';font-weight:400;"
                f"unicode-range:U+0020-007F;"
                f"src:url('{uri('readex-latin-400.woff2')}') format('woff2');}}"
            )
        if (fdir / "readex-arabic-700.woff2").exists():
            rules.append(
                f"@font-face{{font-family:'SLK-Readex';font-weight:700;"
                f"src:url('{uri('readex-arabic-700.woff2')}') format('woff2');}}"
            )
        if (fdir / "readex-latin-700.woff2").exists():
            rules.append(
                f"@font-face{{font-family:'SLK-Readex';font-weight:700;"
                f"unicode-range:U+0020-007F;"
                f"src:url('{uri('readex-latin-700.woff2')}') format('woff2');}}"
            )
        parts.append("\n".join(rules))

    return "\n".join(p for p in parts if p)


# ---------------------------------------------------------------------------
# Text formatting & safe markup
# ---------------------------------------------------------------------------

_BOLD_RE = re.compile(r"\*\*(.+?)\*\*")
_HL_RE = re.compile(r"==(.+?)==")
_BLANK_RE = re.compile(r"_{3,}")


def fmt_text(text: Any, digits_mode: str = "western") -> str:
    """Normalize digits, escape HTML, and expand **bold**, ==highlight==, ___, and \\n."""
    raw = normalize_digits(text, digits_mode)
    esc = html_lib.escape(raw, quote=False)
    esc = _HL_RE.sub(r'<b class="hl">\1</b>', esc)
    esc = _BOLD_RE.sub(r"<b>\1</b>", esc)
    esc = _BLANK_RE.sub(
        lambda m: f'<span class="blank" style="min-width:{max(14, len(m.group(0)) * 3)}mm"></span>',
        esc,
    )
    esc = esc.replace("\n", "<br>")
    return esc


def fmt_num(val: Any, digits_mode: str = "western") -> str:
    if isinstance(val, float) and val.is_integer():
        val = int(val)
    return html_lib.escape(normalize_digits(val, digits_mode))


# ---------------------------------------------------------------------------
# SVG Timelines (RTL pointing LEFT with oldest on RIGHT, and LTR mirror)
# ---------------------------------------------------------------------------

def render_timeline_svg(
    direction: str = "rtl",
    ticks: int = 4,
    boxes: bool = True,
    labels: list[str] | None = None,
    ends: bool = False,
    end_labels: list[str] | None = None,
    width_mm: float = 184,
    compact: bool = False,
    digits_mode: str = "western",
) -> str:
    n = max(2, int(ticks))
    w = float(width_mm)
    is_rtl = direction.lower() != "ltr"

    if compact:
        h = 19.5
        y = 12.5
        pad_edge = 10.0
        span = max(20.0, w - 26.0)
        if is_rtl:
            xs = [w - pad_edge - i * span / (n - 1) for i in range(n)]
            shaft = (
                f'<rect x="8" y="{y - 1.3:.2f}" width="{w - 10:.2f}" height="2.6" fill="#2f7d5b"/>'
                f'<polygon points="1,{y:.2f} 9,{y - 3.8:.2f} 9,{y + 3.8:.2f}" fill="#2f7d5b"/>'
            )
        else:
            xs = [pad_edge + i * span / (n - 1) for i in range(n)]
            shaft = (
                f'<rect x="2" y="{y - 1.3:.2f}" width="{w - 10:.2f}" height="2.6" fill="#2f7d5b"/>'
                f'<polygon points="{w - 1:.2f},{y:.2f} {w - 9:.2f},{y - 3.8:.2f} {w - 9:.2f},{y + 3.8:.2f}" fill="#2f7d5b"/>'
            )

        txt_dir = "rtl" if is_rtl else "ltr"
        elems = [shaft]
        for i, x in enumerate(xs):
            elems.append(
                f'<rect x="{x - 0.5:.2f}" y="{y - 5.0:.2f}" width="1" height="4.5" fill="#a32b2b"/>'
                f'<polygon points="{x - 1.6:.2f},{y - 4.5:.2f} {x:.2f},{y - 6.9:.2f} {x + 1.6:.2f},{y - 4.5:.2f}" fill="#a32b2b"/>'
            )
            if labels and i < len(labels) and labels[i]:
                lbl = html_lib.escape(normalize_digits(labels[i], digits_mode))
                elems.append(
                    f'<text x="{x:.2f}" y="4.5" text-anchor="middle" direction="{txt_dir}" '
                    f'font-family="SLK-SchB,SLK-Readex,sans-serif" font-size="3.6" fill="#1f1a14">{lbl}</text>'
                )
        return (
            f'<svg width="{w:g}mm" height="{h:g}mm" viewBox="0 0 {w:g} {h:g}" '
            f'direction="ltr" style="display:block;margin:1mm auto 0;direction:ltr">'
            + "".join(elems)
            + "</svg>"
        )

    # Full exam timeline
    has_labels = bool(labels and any(labels))
    y = 22.0 if (boxes or has_labels) else 12.0
    h = 31.0 if ends else (28.0 if (boxes or has_labels) else 20.0)
    span = max(40.0, w - 48.0)
    box_w = min(32.0, max(16.0, span / (n - 1) - 4.0))

    if is_rtl:
        xs = [w - 22.0 - i * span / (n - 1) for i in range(n)]
        shaft = (
            f'<rect x="14" y="{y - 2.2:.2f}" width="{w - 17:.2f}" height="4.4" fill="#2f7d5b"/>'
            f'<polygon points="3,{y:.2f} 15,{y - 5.5:.2f} 15,{y + 5.5:.2f}" fill="#2f7d5b"/>'
        )
    else:
        xs = [22.0 + i * span / (n - 1) for i in range(n)]
        shaft = (
            f'<rect x="3" y="{y - 2.2:.2f}" width="{w - 17:.2f}" height="4.4" fill="#2f7d5b"/>'
            f'<polygon points="{w - 3:.2f},{y:.2f} {w - 15:.2f},{y - 5.5:.2f} {w - 15:.2f},{y + 5.5:.2f}" fill="#2f7d5b"/>'
        )

    elems = [shaft]
    for i, x in enumerate(xs):
        elems.append(
            f'<rect x="{x - 1:.2f}" y="{y - 9:.2f}" width="2" height="7" fill="#a32b2b"/>'
            f'<polygon points="{x - 2.5:.2f},{y - 8.5:.2f} {x:.2f},{y - 12:.2f} {x + 2.5:.2f},{y - 8.5:.2f}" fill="#a32b2b"/>'
        )
        if boxes:
            elems.append(
                f'<rect x="{x - box_w / 2:.2f}" y="1" width="{box_w:.2f}" height="8.5" rx="1.5" '
                f'fill="#fff" stroke="#555" stroke-width=".35" stroke-dasharray="1.2 .8"/>'
            )
        if labels and i < len(labels) and labels[i]:
            lbl = html_lib.escape(normalize_digits(labels[i], digits_mode))
            elems.append(
                f'<text x="{x:.2f}" y="7.2" text-anchor="middle" '
                f'font-family="SLK-SchB,SLK-Readex,sans-serif" font-size="5.0" fill="#1f1a14">{lbl}</text>'
            )

    if ends:
        default_ends = ["(أ)", "(ب)"] if is_rtl else ["(A)", "(B)"]
        e0, e1 = (end_labels + default_ends)[:2] if end_labels else default_ends
        e0 = html_lib.escape(normalize_digits(e0, digits_mode))
        e1 = html_lib.escape(normalize_digits(e1, digits_mode))
        if is_rtl:
            elems.append(
                f'<text x="{w - 8:.2f}" y="{y + 10.5:.2f}" text-anchor="middle" '
                f'font-family="SLK-SchB,SLK-Readex,sans-serif" font-size="6.8" fill="#1f1a14">{e0}</text>'
            )
            elems.append(
                f'<text x="9" y="{y + 10.5:.2f}" text-anchor="middle" '
                f'font-family="SLK-SchB,SLK-Readex,sans-serif" font-size="6.8" fill="#1f1a14">{e1}</text>'
            )
        else:
            elems.append(
                f'<text x="9" y="{y + 10.5:.2f}" text-anchor="middle" '
                f'font-family="SLK-SchB,SLK-Readex,sans-serif" font-size="6.8" fill="#1f1a14">{e0}</text>'
            )
            elems.append(
                f'<text x="{w - 8:.2f}" y="{y + 10.5:.2f}" text-anchor="middle" '
                f'font-family="SLK-SchB,SLK-Readex,sans-serif" font-size="6.8" fill="#1f1a14">{e1}</text>'
            )

    return (
        f'<svg width="{w:g}mm" height="{h:g}mm" viewBox="0 0 {w:g} {h:g}" '
        f'direction="ltr" style="display:block;margin:1mm auto 0;direction:ltr">'
        + "".join(elems)
        + "</svg>"
    )


# ---------------------------------------------------------------------------
# Exam block renderers
# ---------------------------------------------------------------------------

_AR_LETTERS = ["أ", "ب", "ج", "د", "هـ", "و", "ز", "ح", "ط", "ي"]
_EN_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"]


def _bank_badge(idx: int, style: str, direction: str, digits_mode: str) -> str:
    if style == "none":
        return ""
    if style == "letters":
        letters = _AR_LETTERS if direction == "rtl" else _EN_LETTERS
        lbl = letters[idx] if idx < len(letters) else str(idx + 1)
    else:
        lbl = normalize_digits(idx + 1, digits_mode)
    return f"<b>{html_lib.escape(lbl)}</b>"


def render_word_bank(items: list[Any], style: str, direction: str, digits_mode: str) -> str:
    chunks: list[str] = []
    for i, item in enumerate(items):
        if isinstance(item, dict):
            badge = f"<b>{fmt_num(item['label'], digits_mode)}</b>" if item.get("label") else ""
            txt = fmt_text(item.get("text", ""), digits_mode)
        else:
            badge = _bank_badge(i, style, direction, digits_mode)
            txt = fmt_text(item, digits_mode)
        chunks.append(f"<span>{badge}{txt}</span>")
    return f'<div class="bank">{" ".join(chunks)}</div>'


# The two help boxes printed beside every keyed item (gender-neutral, passive wording).
TICK_LABELS = {
    "ar": ("قُرِئَ لَهُ السُّؤال", "أَجابَ شَفَهِيًّا"),
    "fr": ("question lue à voix haute", "réponse à l’oral"),
    "en": ("question read aloud", "answered orally"),
}


def tick_labels(lang: str) -> tuple[str, str]:
    code = (lang or "ar").lower()[:2]
    return TICK_LABELS.get(code, TICK_LABELS["en"])


def render_ticks(lang: str, cls: str = "tk") -> str:
    """Two small empty boxes the parent ticks when help was given on this item."""
    a, b = tick_labels(lang)
    return (
        f'<span class="{cls}">'
        f'<span><i class="bx"></i>{html_lib.escape(a)}</span>'
        f'<span><i class="bx"></i>{html_lib.escape(b)}</span>'
        f"</span>"
    )


def render_instruction(key: Any, text: Any, digits_mode: str, ticks: str = "") -> str:
    if not text and not key:
        return ""
    k_html = f'<span class="k">{fmt_num(key, digits_mode)}</span>' if key not in (None, "") else ""
    # The ticks float to the inline end, so they come first in the line; "tkd" keeps the
    # float inside its line so it never narrows the table or text below.
    cls = "it tkd" if ticks else "it"
    return f'<div class="{cls}">{ticks}{k_html}{fmt_text(text, digits_mode)}</div>'


def render_block(
    block: dict[str, Any], direction: str, digits_mode: str, ticks: str = ""
) -> str:
    """Render one exam block. `ticks` is the help-box HTML (empty when tick boxes are off);
    it is shown once beside every keyed block and every keyed sanad question."""
    btype = block.get("type", "text")
    parts: list[str] = []
    keyed = block.get("key") not in (None, "") and block.get("tick_boxes", True) is not False
    pending = [ticks if keyed else ""]

    def take() -> str:
        t = pending[0]
        pending[0] = ""
        return t

    # Optional inline instruction header on any typed block
    prompt = block.get("prompt") or block.get("instruction")
    if btype not in ("instruction", "fill_blank") and prompt:
        parts.append(render_instruction(block.get("key"), prompt, digits_mode, take()))

    if btype in ("instruction", "short_answer"):
        parts.append(render_instruction(block.get("key"), block.get("text", ""), digits_mode, take()))
        if int(block.get("lines", 0)) > 0:
            parts.append("".join('<div class="ln"></div>' for _ in range(int(block["lines"]))))

    elif btype == "word_bank":
        bank_items = block.get("items") or block.get("bank") or []
        parts.append(
            render_word_bank(bank_items, block.get("bank_style", "numbers"), direction, digits_mode)
        )

    elif btype == "classify_table":
        bank_items = block.get("bank") or []
        if bank_items:
            parts.append(
                render_word_bank(
                    bank_items, block.get("bank_style", "numbers"), direction, digits_mode
                )
            )
        cols = block.get("columns") or []
        rows = max(1, int(block.get("rows", 1)))
        row_h = float(block.get("row_height_mm", 17))
        ths = "".join(f"<th>{fmt_text(c, digits_mode)}</th>" for c in cols)
        trs = "".join(
            "<tr>" + "".join(f'<td style="height:{row_h:g}mm"></td>' for _ in cols) + "</tr>"
            for _ in range(rows)
        )
        parts.append(f'<table class="cl"><tr>{ths}</tr>{trs}</table>')

    elif btype == "match_arrows":
        left = block.get("left") or block.get("col_a") or []
        right = block.get("right") or block.get("col_b") or []
        l_html = "".join(
            f'<p><span>{fmt_text(x, digits_mode)}</span><span class="dt"></span></p>' for x in left
        )
        r_html = "".join(
            f'<p><span class="dt"></span><span>{fmt_text(x, digits_mode)}</span></p>' for x in right
        )
        parts.append(f'<div class="mt"><div>{l_html}</div><div class="r">{r_html}</div></div>')

    elif btype == "true_false":
        stmts = block.get("statements") or block.get("items") or []
        numbered = block.get("numbered", True)
        placeholder = block.get("box_placeholder")
        box_html = (
            fmt_text(placeholder, digits_mode)
            if placeholder
            else "( &nbsp; &nbsp; )"
        )
        for i, stmt in enumerate(stmts):
            num_span = f'<span class="num">{fmt_num(i + 1, digits_mode)}</span>' if numbered else ""
            parts.append(
                f'<div class="tf"><span>{num_span}{fmt_text(stmt, digits_mode)}</span><i>{box_html}</i></div>'
            )

    elif btype == "fill_blank":
        txt = block.get("text") or block.get("prompt") or ""
        if block.get("key") not in (None, ""):
            parts.append(render_instruction(block.get("key"), txt, digits_mode, take()))
        else:
            parts.append(f'<div class="txt">{fmt_text(txt, digits_mode)}</div>')
        extra_lines = int(block.get("lines", 0))
        if extra_lines > 0:
            parts.append("".join('<div class="ln"></div>' for _ in range(extra_lines)))

    elif btype == "order_boxes":
        items = block.get("items") or []
        chips = "".join(
            f'<span class="ob">{fmt_text(x, digits_mode)} <span class="par"></span></span>'
            for x in items
        )
        parts.append(f'<div class="txt order-row">{chips}</div>')

    elif btype in ("timeline_rtl", "timeline_ltr", "timeline"):
        bank_items = block.get("bank") or []
        if bank_items:
            parts.append(
                render_word_bank(
                    bank_items, block.get("bank_style", "letters"), direction, digits_mode
                )
            )
        tl_dir = (
            "rtl"
            if btype == "timeline_rtl"
            else ("ltr" if btype == "timeline_ltr" else block.get("dir", direction))
        )
        parts.append(
            render_timeline_svg(
                direction=tl_dir,
                ticks=int(block.get("ticks", 4)),
                boxes=bool(block.get("boxes", True)),
                labels=block.get("labels"),
                ends=bool(block.get("ends", False)),
                end_labels=block.get("end_labels"),
                width_mm=float(block.get("width_mm", 184)),
                compact=False,
                digits_mode=digits_mode,
            )
        )

    elif btype == "sanad":
        label = block.get("label")
        lbl_html = f'<span class="s">{fmt_text(label, digits_mode)}</span><br>' if label else ""
        parts.append(f'<div class="sanad">{lbl_html}{fmt_text(block.get("text", ""), digits_mode)}</div>')
        for q in block.get("questions") or []:
            if isinstance(q, str):
                parts.append(render_instruction("", q, digits_mode))
            elif isinstance(q, dict) and q.get("type"):
                parts.append(render_block(q, direction, digits_mode, ticks))
            elif isinstance(q, dict):
                q_ticks = (
                    ticks
                    if q.get("key") not in (None, "") and q.get("tick_boxes", True) is not False
                    else ""
                )
                parts.append(render_instruction(q.get("key", ""), q.get("text", ""), digits_mode, q_ticks))
                if q.get("body"):
                    parts.append(f'<div class="txt">{fmt_text(q["body"], digits_mode)}</div>')
                if int(q.get("lines", 0)) > 0:
                    parts.append("".join('<div class="ln"></div>' for _ in range(int(q["lines"]))))

    elif btype == "lines":
        count = max(1, int(block.get("count", 3)))
        h_mm = float(block.get("height_mm", 10))
        parts.append("".join(f'<div class="ln" style="height:{h_mm:g}mm"></div>' for _ in range(count)))

    elif btype in ("text", "paragraph"):
        parts.append(f'<div class="txt">{fmt_text(block.get("text", ""), digits_mode)}</div>')

    elif btype in ("closing", "callout", "box"):
        cls = "closing" if (btype == "closing" or block.get("style") == "closing") else "sanad"
        parts.append(f'<div class="{cls}">{fmt_text(block.get("text", ""), digits_mode)}</div>')

    elif btype == "mcq":
        opts = block.get("options") or []
        chips = "".join(
            f'<span class="ob"><span class="par" style="min-width:6mm;height:6mm;margin-inline-end:1.5mm"></span>{fmt_text(o, digits_mode)}</span>'
            for o in opts
        )
        parts.append(f'<div class="txt order-row">{chips}</div>')

    else:
        raise ValueError(f"Unsupported exam block type: {btype!r}")

    left = take()
    if left:
        # A keyed block without an instruction line: its key badge and boxes get a small row.
        parts.insert(0, render_instruction(block.get("key"), "", digits_mode, left))

    return "".join(parts)


def _exercise_has_keyed_item(ex: dict[str, Any]) -> bool:
    for b in ex.get("blocks") or []:
        if not isinstance(b, dict):
            continue
        if b.get("key") not in (None, ""):
            return True
        for q in b.get("questions") or []:
            if isinstance(q, dict) and q.get("key") not in (None, ""):
                return True
    return False


# ---------------------------------------------------------------------------
# Parent Guide (help tick boxes; two pens optional) & Answer Key builders
# ---------------------------------------------------------------------------

def _skill_cell(row: dict[str, Any], skill_ids: set[Any], digits_mode: str) -> str:
    """Skill-map cell: the description ("name", or a legacy free-text "skill") with the
    skill id as a small tag when "skill" names a declared skill."""
    sid = row.get("skill")
    name = row.get("name")
    if name is None and sid not in skill_ids:
        return fmt_text(sid or "", digits_mode)
    tag = f'<span class="sid">{html_lib.escape(str(sid))}</span>' if sid in skill_ids else ""
    return f"{tag}{fmt_text(name or '', digits_mode)}"


def render_parent_guide_page(spec: dict[str, Any], digits_mode: str) -> str:
    pg = spec.get("parent_guide") or {}
    if pg is False or pg.get("enabled") is False:
        return ""
    lang = (pg.get("lang") or spec.get("lang") or "ar").lower()
    is_ar = lang.startswith("ar")
    skill_map = spec.get("skill_map") or []
    skill_ids = {
        s.get("id") for s in (spec.get("skills") or []) if isinstance(s, dict) and s.get("id")
    }
    duration = normalize_digits(spec.get("duration", "45 دَقيقَة" if is_ar else "45 min"), digits_mode)
    ticks_on = spec.get("tick_boxes", True) is not False
    # Quote the boxes exactly as printed on the sheet.
    t1, t2 = (html_lib.escape(t) for t in tick_labels(spec.get("lang") or lang))

    if is_ar:
        title = pg.get("title") or f"دَليلُ الوَلِيّ: {spec.get('title', 'الاِخْتِبارُ التَّشْخيصِيّ')}"
        intro = pg.get("intro") or (
            "الهَدَفُ أَنْ نَعْرِفَ **ماذا فَهِمَ التِّلْميذ(ة)** وَ**ما الَّذي يُعيقُه**، وَلَيْسَ الحُصولَ عَلى عَلامَةٍ جَيِّدَة. "
            "الأَسْئِلَةُ مَبْنِيَّةٌ عَلى مَهاراتِ المِنْهاج، وَكُلُّ مَهارَةٍ مُخْتَبَرَةٌ لِتَحْديدِ نِقاطِ القُوَّةِ وَالثَّغَراتِ بِدِقَّة."
        )
        grid_rows = "".join(
            f"<tr>"
            f"<td>{fmt_num(item.get('id', ''), digits_mode)}</td>"
            f"<td>{_skill_cell(item, skill_ids, digits_mode)}</td>"
            f'<td><span dir="ltr">{fmt_num(item.get("book_page", ""), digits_mode)}</span></td>'
            f"<td>{fmt_num(item.get('points', ''), digits_mode)}</td>"
            f'<td class="b"></td><td class="b"></td><td class="b"></td><td class="b"></td>'
            f"</tr>"
            for item in skill_map
        )
        grid_html = (
            '<table class="g"><tr>'
            "<th>السُّؤال</th><th>المَهارَة</th><th>الكِتاب ص</th><th>ن</th>"
            "<th>✓ دونَ مُساعَدَة</th><th>✓ بَعْدَ القِراءَة</th><th>شَفَهِيًّا</th><th>✗</th>"
            f"</tr>{grid_rows}</table>"
            if skill_map
            else ""
        )
        if ticks_on:
            during = f"""<h2>أَثْناءَ الاِخْتِبار: المُرَبَّعانِ بِجانِبِ كُلِّ سُؤال</h2>
<p>بِجانِبِ كُلِّ سُؤالٍ مُرَبَّعانِ صَغيران: <b>☐ {t1}</b> وَ<b>☐ {t2}</b>. هُما الطَّريقَةُ الأَساسِيَّةُ لِتَسْجيلِ المُساعَدَة، وَالمُرَبَّعُ الفارِغُ يَعْني: <b>دونَ مُساعَدَة</b>. القَلَمانِ (<b>أَزْرَق</b> أَوَّلًا ثُمَّ <b>أَخْضَر</b> بَعْدَ القِراءَة) <b>اخْتِيارِيّان</b>.</p><ol>
<li><b>أَوَّلًا دونَ مُساعَدَة:</b> يَقْرَأُ التِّلْميذ(ة) وَيُجيبُ دونَ أَنْ نَقْرَأَ أَوْ نُلَمِّحَ أَوْ نَشْرَحَ شَيْئًا. نُسَجِّلُ وَقْتَ الاِنْتِهاء.</li>
<li><b>ثُمَّ القِراءَة:</b> لِكُلِّ سُؤالٍ مَتْروكٍ أَوْ خاطِئ: <b>نُؤَشِّرُ ☐ {t1}</b> وَنَقْرَؤُهُ <b>بِبُطْء</b> دونَ شَرْحٍ أَوْ تَلْميح.</li>
<li><b>الجَوابُ الشَّفَهِيّ:</b> إِذا قيلَ الجَوابُ الصَّحيحُ شَفَهِيًّا وَلَمْ يُكْتَبْ، <b>نُؤَشِّرُ ☐ {t2}</b> وَنَكْتُبُ ما قيلَ بِجانِبِ السُّؤال.</li></ol>
<p><b>كَيْفَ نَقْرَأُ النَّتيجَة؟</b> صَحيحٌ وَالمُرَبَّعانِ فارِغان ← <b>دونَ مُساعَدَة</b>. صَحيحٌ بَعْدَ «{t1}» ← <b>المُشْكِلَةُ في القِراءَة</b>. «{t2}» ← <b>المُشْكِلَةُ في الكِتابَة</b>. خَطَأٌ حَتّى بَعْدَ القِراءَة ← <b>المَفْهومُ لَمْ يُكْتَسَبْ بَعْد</b>.
تَصيرُ المَهارَةُ <b>ثابِتَة</b> عِنْدَما يُجابُ عَنْها دونَ مُساعَدَةٍ في أَسْئِلَةٍ جَديدَة (جَوابٌ واحِدٌ مَكْتوب، أَوْ جَوابانِ مُخْتارانِ في شَكْلَيْنِ مُخْتَلِفَيْن)، وَ<b>راسِخَة</b> عِنْدَما يُجابُ عَنْها دونَ مُساعَدَةٍ بَعْدَ أُسْبوع.</p>
"""
        else:
            during = """<h2>أَثْناءَ الاِخْتِبار: طَريقَةُ القَلَمَيْن</h2><ol>
<li><b>المَرْحَلَةُ الأولى (بِالأَزْرَق، دونَ مُساعَدَة):</b> يَقْرَأُ التِّلْميذ(ة) وَيُجيبُ دونَ أَنْ نَقْرَأَ أَوْ نُلَمِّحَ شَيْئًا. نُسَجِّلُ وَقْتَ الاِنْتِهاء.</li>
<li><b>المَرْحَلَةُ الثّانِيَة (بِالأَخْضَر، بَعْدَ القِراءَة):</b> نَعودُ إِلى كُلِّ سُؤالٍ مَتْروكٍ أَوْ خاطِئ، وَ<b>نَقْرَؤُهُ بِصَوْتٍ واضِحٍ وَبِبُطْء</b> دونَ شَرْحٍ أَوْ تَلْميح. يُكْتَبُ الجَوابُ بِالأَخْضَر.</li>
<li>إِذا قيلَ الجَوابُ الصَّحيحُ شَفَهِيًّا وَلَمْ يُكْتَبْ، نَضَعُ حَرْفَ <b>ش</b> بِجانِبِ السُّؤال.</li></ol>
<p><b>كَيْفَ نَقْرَأُ النَّتيجَة؟</b> صَحيحٌ بِالأَزْرَق ← <b>دونَ مُساعَدَة</b>. صَحيحٌ بِالأَخْضَر ← <b>المُشْكِلَةُ في القِراءَة</b>. حَرْفُ ش ← <b>المُشْكِلَةُ في الكِتابَة</b>. خَطَأٌ حَتّى بَعْدَ القِراءَة ← <b>المَفْهومُ لَمْ يُكْتَسَبْ بَعْد</b>.
تَصيرُ المَهارَةُ <b>ثابِتَة</b> عِنْدَما يُجابُ عَنْها دونَ مُساعَدَةٍ في أَسْئِلَةٍ جَديدَة (جَوابٌ واحِدٌ مَكْتوب، أَوْ جَوابانِ مُخْتارانِ في شَكْلَيْنِ مُخْتَلِفَيْن)، وَ<b>راسِخَة</b> عِنْدَما يُجابُ عَنْها دونَ مُساعَدَةٍ بَعْدَ أُسْبوع.</p>
"""
        pens_line = "يَكْفي قَلَمٌ واحِد." if ticks_on else "نَحْتاجُ قَلَمًا <b>أَزْرَق</b> وَقَلَمًا <b>أَخْضَر</b>."
        body = f"""<div class="ar">
<h1>{fmt_text(title, digits_mode)}</h1>
<p>{fmt_text(intro, digits_mode)}</p>
<h2>قَبْلَ الاِخْتِبار</h2><ul>
<li>لا نُراجِعُ الدَّرْسَ قَبْلَ الاِخْتِبار. المُدَّة: {html_lib.escape(duration)} (يُمْكِنُ تَقْسيمُها عَلى جَلْسَتَيْن). {pens_line}</li>
<li>نَقولُ لِلتِّلْميذ(ة): «هذا لَيْسَ اخْتِبارًا لِلْعَلامَة، نُريدُ فَقَطْ أَنْ نَعْرِفَ أَيْنَ وَصَلْنا.»</li></ul>
{during}<h2>بَعْدَ الاِخْتِبار</h2>
<p>نُصَوِّرُ الصَّفَحاتِ{" (وَالمُرَبَّعاتُ ظاهِرَة)" if ticks_on else ""} لِلتَّصْحيح، ثُمَّ نَتَدَرَّبُ عَلى الثَّغَراتِ فَقَط. بَعْدَ الاِخْتِبارِ فَقَطْ نُعْطي <b>صَفْحَةَ المُلَخَّص</b>.</p>
{grid_html}
<p style="margin-top:2mm">الوَقْت: ........ دَقيقَة &nbsp; · &nbsp; كَلِماتٌ صَعُبَتْ قِراءَتُها أَوْ سُئِلَ عَنْها: ..........................................................</p>
</div>"""
    else:
        title = pg.get("title") or f"Parent Guide: {spec.get('title', 'Diagnostic Exam')}"
        intro = pg.get("intro") or (
            "The goal is to discover **what the learner already understands** and **what is blocking them**, "
            "not to chase a high score. Keep it calm and low-pressure."
        )
        grid_rows = "".join(
            f"<tr>"
            f"<td>{fmt_num(item.get('id', ''), digits_mode)}</td>"
            f"<td>{_skill_cell(item, skill_ids, digits_mode)}</td>"
            f"<td>{fmt_num(item.get('book_page', ''), digits_mode)}</td>"
            f"<td>{fmt_num(item.get('points', ''), digits_mode)}</td>"
            f'<td class="b"></td><td class="b"></td><td class="b"></td><td class="b"></td>'
            f"</tr>"
            for item in skill_map
        )
        grid_html = (
            '<table class="g g-ltr"><tr>'
            "<th>Item</th><th>Skill</th><th>Book p.</th><th>Pts</th>"
            "<th>✓ No help</th><th>✓ After reading</th><th>Oral</th><th>✗</th>"
            f"</tr>{grid_rows}</table>"
            if skill_map
            else ""
        )
        if ticks_on:
            during = f"""<h2>During the Diagnostic: the Two Boxes Beside Each Question</h2>
<p>Every question has two small boxes: <b>☐ {t1}</b> and <b>☐ {t2}</b>. They are the main way to record help; an empty box means <b>no help</b>. Two pens (<b>blue</b> first, <b>green</b> after reading) are <b>optional</b>.</p><ol>
<li><b>First, without help:</b> the learner reads and answers with no reading aloud, hints or explanations. Note the finish time.</li>
<li><b>Then reading aloud:</b> go back to skipped or wrong questions, <b>tick ☐ {t1}</b>, then read the question aloud slowly without explaining or hinting.</li>
<li><b>Oral answers:</b> if the right answer is said but not written, <b>tick ☐ {t2}</b> and note what was said.</li></ol>
<p><b>How to read the result:</b> right with both boxes empty = <b>no help</b> · right after "{t1}" = <b>reading barrier</b> · "{t2}" = <b>writing barrier</b> · wrong even after reading = <b>concept not learned yet</b>.
A skill is <b>secure</b> when it is answered alone on fresh questions (one written answer, or two chosen answers in two different formats), and <b>retained</b> when it is still answered alone a week later.</p>
"""
        else:
            during = """<h2>During the Diagnostic: Two Pens</h2><ol>
<li><b>Pass 1 (blue pen, no help):</b> the learner reads and answers with no reading aloud or hints. Note the finish time.</li>
<li><b>Pass 2 (green pen, after reading):</b> return to skipped or missed questions and <b>read them aloud slowly</b> without explaining or hinting. Answers are written in green.</li>
<li>If the right answer is said but not written, mark <b>O</b> next to the item.</li></ol>
<p><b>How to read the result:</b> right in blue = <b>no help</b> · right in green = <b>reading barrier</b> · O = <b>writing barrier</b> · wrong even after reading = <b>concept not learned yet</b>.
A skill is <b>secure</b> when it is answered alone on fresh questions (one written answer, or two chosen answers in two different formats), and <b>retained</b> when it is still answered alone a week later.</p>
"""
        pens_line = "One pen is enough." if ticks_on else "Prepare a <b>blue pen</b> and a <b>green pen</b>."
        body = f"""<div class="en">
<h1>{fmt_text(title, digits_mode)}</h1>
<p>{fmt_text(intro, digits_mode)}</p>
<h2>Before Starting</h2><ul>
<li>Do not review the lesson beforehand. Time: {html_lib.escape(duration)} (may be split into 2 short sessions). {pens_line}</li>
<li>Tell the learner: "This is not a graded school test — we just want to see where we are."</li></ul>
{during}<h2>After Finishing</h2>
<p>Photograph the completed pages{" (with the boxes visible)" if ticks_on else ""} to mark them and build a practice round on the gaps only. Hand over the <b>Summary Sheet</b> only after the diagnostic is done.</p>
{grid_html}
<p style="margin-top:2.5mm">Time taken: ........ min &nbsp; · &nbsp; Words that were hard to read or asked about: ........................................................</p>
</div>"""

    footer_l = html_lib.escape(normalize_digits(spec.get("footer_left", "study-loop-kit"), digits_mode))
    pg_dir = "rtl" if is_ar else "ltr"
    return (
        f'<div class="pg" style="direction:{pg_dir}">'
        f"{body}"
        f'<div class="ft"><span>{footer_l}</span><span>parent</span></div>'
        f"</div>"
    )


def render_answer_key_page(spec: dict[str, Any], digits_mode: str) -> str:
    ak = spec.get("answer_key") or {}
    if ak is False or ak.get("enabled") is False:
        return ""
    items = ak.get("items") or []
    if not items:
        return ""
    direction = (spec.get("dir") or "rtl").lower()
    is_rtl = direction != "ltr"
    total_pts = spec.get("total_points", 20)
    default_title = (
        f"الأَجْوِبَة: لِلْوَلِيِّ فَقَطْ ـ المَجْموع / {fmt_num(total_pts, digits_mode)}"
        if is_rtl
        else f"Answer Key (Parent / Teacher Only) — Total / {fmt_num(total_pts, digits_mode)}"
    )
    title = ak.get("title") or default_title
    rows = "".join(
        f'<div class="key"><b>{fmt_num(item.get("id", ""), digits_mode)}</b> '
        f'{fmt_text(item.get("answer", ""), digits_mode)}</div>'
        for item in items
    )
    note = ak.get("note")
    note_cls = "ar" if is_rtl else "en"
    note_html = (
        f'<div class="{note_cls}" style="margin-top:4mm">{fmt_text(note, digits_mode)}</div>'
        if note
        else ""
    )
    footer_l = html_lib.escape(normalize_digits(spec.get("footer_left", "study-loop-kit"), digits_mode))
    return (
        f'<div class="pg" style="direction:{direction}">'
        f'<div class="ak-title">{fmt_text(title, digits_mode)}</div>'
        f"{rows}{note_html}"
        f'<div class="ft"><span>{footer_l}</span><span>key</span></div>'
        f"</div>"
    )


# ---------------------------------------------------------------------------
# Exam document builder
# ---------------------------------------------------------------------------

def build_exam_html(spec: dict[str, Any]) -> str:
    direction = (spec.get("dir") or "rtl").lower()
    is_rtl = direction != "ltr"
    lang = spec.get("lang") or ("ar" if is_rtl else "en")
    digits_mode = (spec.get("digits") or "western").lower()
    accent = spec.get("accent_color") or "#7a2a12"
    secondary = spec.get("secondary_color") or "#3b6ea8"
    footer_left = html_lib.escape(normalize_digits(spec.get("footer_left", "study-loop-kit"), digits_mode))

    pages = spec.get("pages") or []
    total_student_pages = len(pages)
    ticks_on = spec.get("tick_boxes", True) is not False
    ticks_html = render_ticks(lang) if ticks_on else ""

    subject_lbl = "المادَّةُ:" if is_rtl else "Subject:"
    student_lbl = spec.get("student_label") or ("الاِسْمُ:" if is_rtl else "Name:")
    student_val = spec.get("student_value") or "........................"
    duration_lbl = "المُدَّةُ:" if is_rtl else "Time:"
    ex_prefix = spec.get("exercise_prefix") or ("التَّمْرينُ" if is_rtl else "Exercise")
    pts_unit = spec.get("points_unit") or ("ن" if is_rtl else "pts")

    header_html = (
        f'<div class="hd">'
        f'<div>{fmt_text(subject_lbl, digits_mode)} {fmt_text(spec.get("subject", ""), digits_mode)}'
        f'<br>{fmt_text(spec.get("grade", ""), digits_mode)}</div>'
        f'<div class="c">{fmt_text(spec.get("title", ""), digits_mode)}</div>'
        f'<div>{fmt_text(student_lbl, digits_mode)} {fmt_text(student_val, digits_mode)}'
        f'<br>{fmt_text(duration_lbl, digits_mode)} {fmt_text(spec.get("duration", ""), digits_mode)}</div>'
        f"</div>"
    )

    page_divs: list[str] = []
    for idx, pg in enumerate(pages, start=1):
        show_hd = pg.get("show_header", True)
        ex_parts: list[str] = []
        for ex in pg.get("exercises") or []:
            num = fmt_num(ex.get("number", ""), digits_mode)
            etitle = fmt_text(ex.get("title", ""), digits_mode)
            pts = ex.get("points")
            pts_html = (
                f'<span class="p">{fmt_num(pts, digits_mode)} {fmt_text(pts_unit, digits_mode)}</span>'
                if pts not in (None, "")
                else ""
            )
            blocks_html = "".join(
                render_block(b, direction, digits_mode, ticks_html) for b in (ex.get("blocks") or [])
            )
            # An exercise with no keyed item is one item: its boxes sit in the title bar.
            et_ticks = (
                render_ticks(lang, "tk tk-et")
                if ticks_on and ex.get("tick_boxes", True) is not False and not _exercise_has_keyed_item(ex)
                else ""
            )
            ex_parts.append(
                f'<div class="ex">'
                f'<div class="et"><span class="n">{fmt_text(ex_prefix, digits_mode)} {num}</span>'
                f"<span>{etitle}</span>{pts_html}{et_ticks}</div>"
                f"{blocks_html}</div>"
            )
        page_divs.append(
            f'<div class="pg" style="direction:{direction}">'
            f'{header_html if show_hd else ""}'
            f'{"".join(ex_parts)}'
            f'<div class="ft"><span>{footer_left}</span>'
            f'<span>{fmt_num(idx, digits_mode)} / {fmt_num(total_student_pages, digits_mode)}</span></div>'
            f"</div>"
        )

    parent_html = render_parent_guide_page(spec, digits_mode)
    if parent_html:
        page_divs.append(parent_html)

    key_html = render_answer_key_page(spec, digits_mode)
    if key_html:
        page_divs.append(key_html)

    body_font = (
        "'SLK-Sch', 'Scheherazade New', serif"
        if is_rtl
        else "'SLK-Readex', 'Readex Pro', Helvetica, Arial, sans-serif"
    )
    bold_font = (
        "'SLK-SchB', 'Scheherazade New', serif"
        if is_rtl
        else "'SLK-Readex', 'Readex Pro', Helvetica, Arial, sans-serif"
    )
    display_font = "'SLK-Baloo', 'Baloo', 'SLK-Readex', sans-serif"
    body_scale = "16pt" if is_rtl else "11.5pt"
    line_scale = "9.8mm" if is_rtl else "7.4mm"

    css = f"""
{build_font_css()}
:root{{--accent:{accent};--sec:{secondary};}}
@page{{size:A4;margin:0}}
*{{box-sizing:border-box}}
body{{margin:0;font-family:{body_font};color:#1f1a14;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
.pg{{width:210mm;height:297mm;padding:10mm 13mm 12mm;position:relative;page-break-after:always;overflow:hidden}}
.pg:last-child{{page-break-after:auto}}
.hd{{display:flex;align-items:center;justify-content:space-between;border:.5mm solid #333;border-radius:3mm;padding:2mm 5mm;font-family:{display_font};font-size:{"11pt" if is_rtl else "9.8pt"};line-height:1.65;gap:3mm}}
.hd .c{{text-align:center;font-size:{"15pt" if is_rtl else "13pt"};color:var(--accent)}}
.ex{{margin-top:3.5mm}}
.et{{font-family:{bold_font};font-weight:700;font-size:{"17pt" if is_rtl else "13pt"};display:flex;align-items:baseline;gap:3mm;border-bottom:.35mm dashed #b9a98f;padding-bottom:.5mm}}
.et .n{{font-family:{display_font};font-size:{"12pt" if is_rtl else "10pt"};background:var(--accent);color:#fff;border-radius:2mm;padding:0 3mm 1mm;white-space:nowrap}}
.et .p{{margin-inline-start:auto;font-family:{display_font};font-size:10pt;color:var(--accent);white-space:nowrap}}
.it{{font-family:{bold_font};font-weight:700;font-size:{body_scale};line-height:{line_scale};margin:1.8mm 0 .8mm}}
.it .k{{font-family:{display_font};font-size:10pt;color:#fff;background:var(--sec);border-radius:50%;display:inline-block;width:6.5mm;height:6.5mm;line-height:6mm;text-align:center;margin-inline-end:2mm;vertical-align:1mm}}
.txt{{font-size:{"16.5pt" if is_rtl else "11.5pt"};line-height:{line_scale}}}
.blank{{display:inline-block;border-bottom:.4mm dotted #555;height:5mm;vertical-align:baseline;margin:0 1mm}}
.bank{{font-size:{body_scale};line-height:{"9.4mm" if is_rtl else "7.2mm"};background:#f6f0e4;border:.35mm solid #d9c9a8;border-radius:2.5mm;padding:1mm 4mm;margin:1mm 0 1.8mm}}
.bank span{{white-space:nowrap;margin-inline-end:4.2mm}}
.bank b{{display:inline-block;font-family:{display_font};font-size:10pt;color:#fff;background:var(--accent);border-radius:50%;width:6mm;height:6mm;line-height:5.6mm;text-align:center;margin-inline-end:1.6mm;vertical-align:1mm}}
table.cl{{width:100%;border-collapse:collapse;margin-top:1.5mm}}
table.cl th{{font-family:{bold_font};font-weight:700;font-size:{"15pt" if is_rtl else "11pt"};background:#efe6d3;border:.4mm solid #555;padding:.6mm 1.5mm}}
table.cl td{{border:.4mm solid #555;height:17mm}}
.mt{{display:flex;justify-content:space-between;font-size:{body_scale};margin:1mm 4mm 0;gap:12mm}}
.mt>div{{display:flex;flex-direction:column;gap:1.2mm}}
.mt p{{margin:0;min-height:8.6mm;display:flex;align-items:center;gap:3mm}}
.mt .r p{{justify-content:flex-end}}
.dt{{width:3mm;height:3mm;border-radius:50%;background:#222;flex:none}}
.tf{{font-size:{body_scale};line-height:{"10.5mm" if is_rtl else "8mm"};display:flex;justify-content:space-between;align-items:center;gap:4mm}}
.tf i{{font-style:normal;font-family:{display_font};font-size:11pt;border:.4mm solid #555;border-radius:2mm;padding:0 3mm;white-space:nowrap}}
.ln{{border-bottom:.35mm dotted #777;height:10mm}}
.sanad{{background:#f6f0e4;border-inline-start:1.5mm solid var(--accent);border-radius:2mm;padding:2mm 5mm;font-size:{"16.5pt" if is_rtl else "11.5pt"};line-height:{"10.2mm" if is_rtl else "7.2mm"}}}
.sanad .s{{font-family:{display_font};font-size:10pt;color:var(--accent)}}
.ft{{direction:ltr;position:absolute;bottom:5mm;left:13mm;right:13mm;font-family:{display_font};font-size:9pt;color:#888;display:flex;justify-content:space-between}}
.num{{display:inline-block;font-family:{display_font};font-size:10.5pt;border:.4mm solid #555;border-radius:50%;width:6.5mm;height:6.5mm;line-height:5.8mm;text-align:center;margin-inline-end:1.8mm;vertical-align:1mm}}
.par{{display:inline-block;min-width:11mm;border:.4mm solid #555;border-radius:2mm;height:8mm;vertical-align:-2mm;margin-inline-end:3mm}}
.order-row .ob{{display:inline-block;white-space:nowrap;margin-inline-end:2mm}}
.closing{{margin-top:8mm;text-align:center;font-family:{display_font};font-size:13pt;color:var(--accent)}}
/* two help tick boxes beside each keyed item: small, never widen the line */
.tk{{float:{"left" if is_rtl else "right"};display:flex;flex-direction:column;gap:.5mm;margin-{"right" if is_rtl else "left"}:3mm;margin-top:.3mm;font-family:'SLK-Readex','Readex Pro',sans-serif;font-weight:400;font-size:7.2pt;line-height:3.2mm;color:#5b5348;direction:{direction}}}
.tk>span{{display:flex;align-items:center;gap:1.2mm;white-space:nowrap}}
.tk .bx{{display:inline-block;width:3mm;height:3mm;border:.3mm solid #5b5348;border-radius:.5mm;background:#fff;flex:none}}
.tk.tk-et{{float:none;margin:0;margin-inline-start:auto;align-self:center}}
.et .p+.tk-et{{margin-inline-start:2.5mm}}
.it.tkd{{display:flow-root}}
/* parent guide & answer key */
.en{{direction:ltr;font-family:'SLK-Readex',Helvetica,Arial,sans-serif;font-size:9.6pt;line-height:1.38}}
.en h1{{font-family:{display_font};font-size:15.5pt;margin:0 0 2mm;color:var(--accent)}}
.en h2{{font-family:{display_font};font-size:11.5pt;margin:3.5mm 0 1mm;color:var(--accent)}}
.en ol,.en ul{{margin:1mm 0;padding-left:6mm}} .en li{{margin:.6mm 0}}
.ar{{direction:rtl;font-family:'SLK-Sch',serif;font-size:12pt;line-height:1.46}}
.ar h1{{font-family:{display_font};font-size:16.5pt;margin:0 0 1mm;color:var(--accent)}}
.ar h2{{font-family:{display_font};font-size:12.8pt;margin:2.4mm 0 .5mm;color:var(--accent)}}
.ar p{{margin:1mm 0}} .ar ul,.ar ol{{margin:.5mm 0;padding-right:6mm;padding-left:0}} .ar b{{font-family:'SLK-SchB',serif}}
table.g{{width:100%;border-collapse:collapse;font-family:'SLK-Sch',serif;font-size:10.8pt;margin-top:1.5mm}}
table.g th,table.g td{{border:.3mm solid #888;padding:.3mm 1.5mm;text-align:right;direction:rtl}}
table.g th{{background:#efe6d3;font-family:{display_font};font-size:9.2pt;text-align:center}}
table.g td.b{{width:10mm}}
table.g .sid{{display:inline-block;font-family:'SLK-Readex',sans-serif;font-size:7.5pt;color:#fff;background:var(--sec);border-radius:1mm;padding:0 1mm;margin-inline-end:1.8mm;vertical-align:.4mm;direction:ltr}}
table.g.g-ltr{{font-family:'SLK-Readex',Helvetica,Arial,sans-serif;font-size:8.8pt}}
table.g.g-ltr th,table.g.g-ltr td{{text-align:left;direction:ltr}}
table.g.g-ltr th{{text-align:center}}
.ak-title{{font-family:{display_font};font-size:15pt;color:var(--accent);margin-bottom:2mm}}
.key{{font-family:{bold_font};font-size:{"13.5pt" if is_rtl else "10.5pt"};line-height:{"7.8mm" if is_rtl else "6.4mm"}}}
.key b{{font-family:{display_font};color:#2e7d32;font-size:{"11pt" if is_rtl else "10pt"};margin-inline-end:1.5mm}}
"""

    return (
        f'<!doctype html><html lang="{html_lib.escape(lang)}"><head>'
        f'<meta charset="utf-8"><style>{css}</style></head>'
        f'<body>{"".join(page_divs)}</body></html>'
    )


# ---------------------------------------------------------------------------
# Summary ("مُلَخَّص") 1-page visual A4 builder
# ---------------------------------------------------------------------------

def render_summary_card(card: dict[str, Any], direction: str, digits_mode: str) -> str:
    color = card.get("color") or "#0D7A6B"
    grid_col = card.get("grid_column")
    if not grid_col and card.get("span"):
        grid_col = "1 / 3"
    style_parts = [f"border-color:{color}", f"--card-col:{color}"]
    if grid_col:
        style_parts.append(f"grid-column:{grid_col}")

    title_html = f'<div class="st" style="background:{color}">{fmt_text(card.get("title", ""), digits_mode)}</div>'

    body_parts: list[str] = []

    tl = card.get("timeline_svg")
    tl_html = ""
    if tl:
        if isinstance(tl, bool):
            tl_cfg: dict[str, Any] = {}
        else:
            tl_cfg = tl
        tl_dir = tl_cfg.get("dir") or direction
        tl_ticks = int(tl_cfg.get("ticks", 4))
        tl_labels = tl_cfg.get("labels")
        if not tl_labels and (tl_cfg.get("start_label") or tl_cfg.get("end_label")):
            tl_labels = [""] * tl_ticks
            if tl_cfg.get("start_label"):
                tl_labels[0] = tl_cfg["start_label"]
            if tl_cfg.get("end_label"):
                tl_labels[-1] = tl_cfg["end_label"]
        tl_html = render_timeline_svg(
            direction=tl_dir,
            ticks=tl_ticks,
            boxes=False,
            labels=tl_labels,
            ends=False,
            width_mm=float(tl_cfg.get("width_mm", 80)),
            compact=True,
            digits_mode=digits_mode,
        )

    tl_pos = (card.get("timeline_position") or "top").lower()
    if tl_html and tl_pos == "top":
        body_parts.append(tl_html)

    for p in card.get("paragraphs") or []:
        body_parts.append(f"<p>{fmt_text(p, digits_mode)}</p>")

    if tl_html and tl_pos != "top":
        body_parts.append(tl_html)

    tbl = card.get("table")
    if tbl:
        headers: list[str] = []
        rows: list[list[Any]] = []
        if isinstance(tbl, dict):
            headers = tbl.get("headers") or []
            rows = tbl.get("rows") or []
        elif isinstance(tbl, list):
            rows = tbl
        t_chunks: list[str] = []
        if headers:
            t_chunks.append("<tr>" + "".join(f"<th>{fmt_text(h, digits_mode)}</th>" for h in headers) + "</tr>")
        for r in rows:
            t_chunks.append("<tr>" + "".join(f"<td>{fmt_text(c, digits_mode)}</td>" for c in r) + "</tr>")
        body_parts.append(f'<table class="sx">{"".join(t_chunks)}</table>')

    tips = card.get("warning_tip")
    if tips:
        tip_list = tips if isinstance(tips, list) else [tips]
        for tip in tip_list:
            body_parts.append(f'<p class="w">{fmt_text(tip, digits_mode)}</p>')

    return f'<div class="sb" style="{";".join(style_parts)}">{title_html}{"".join(body_parts)}</div>'


def build_summary_html(spec: dict[str, Any]) -> str:
    direction = (spec.get("dir") or "rtl").lower()
    is_rtl = direction != "ltr"
    lang = spec.get("lang") or ("ar" if is_rtl else "en")
    digits_mode = (spec.get("digits") or "western").lower()
    accent = spec.get("accent_color") or "#7a2a12"
    cols = max(1, int(spec.get("columns", 2)))
    footer_left = html_lib.escape(normalize_digits(spec.get("footer_left", "study-loop-kit"), digits_mode))
    footer_right = html_lib.escape(normalize_digits(spec.get("footer_right", "summary"), digits_mode))

    cards_html = "".join(
        render_summary_card(c, direction, digits_mode) for c in (spec.get("cards") or [])
    )
    subtitle = spec.get("subtitle")
    sub_html = f'<div class="sub">{fmt_text(subtitle, digits_mode)}</div>' if subtitle else ""

    body_font = (
        "'SLK-Sch', 'Scheherazade New', serif"
        if is_rtl
        else "'SLK-Readex', 'Readex Pro', Helvetica, Arial, sans-serif"
    )
    bold_font = (
        "'SLK-SchB', 'Scheherazade New', serif"
        if is_rtl
        else "'SLK-Readex', 'Readex Pro', Helvetica, Arial, sans-serif"
    )
    display_font = "'SLK-Baloo', 'Baloo', 'SLK-Readex', sans-serif"

    css = f"""
{build_font_css()}
:root{{--accent:{accent};}}
@page{{size:A4;margin:0}}
*{{box-sizing:border-box}}
body{{margin:0;font-family:{body_font};color:#1f1a14;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
.pg{{width:210mm;height:297mm;padding:9.5mm 13mm 11mm;position:relative;overflow:hidden;direction:{direction}}}
.sh{{font-family:{display_font};font-size:{"19pt" if is_rtl else "16.5pt"};color:var(--accent);text-align:center;margin:0 0 2.5mm}}
.sub{{font-family:{body_font};font-size:{"11.5pt" if is_rtl else "9.8pt"};color:#555;text-align:center;margin:-1.5mm 0 2.5mm}}
.sg{{display:grid;grid-template-columns:repeat({cols}, 1fr);gap:2mm}}
.sb{{border:.6mm solid;border-radius:3mm;padding:0 3.5mm 1.2mm;font-family:{body_font};font-size:{"12pt" if is_rtl else "9.8pt"};line-height:{"1.42" if is_rtl else "1.36"};position:relative;background:#fff}}
.sb .st{{display:inline-block;font-family:{display_font};font-size:{"11.5pt" if is_rtl else "10pt"};color:#fff;border-radius:0 0 2.5mm 2.5mm;padding:0 3.5mm 1mm;margin-bottom:1mm}}
.sb p{{margin:.5mm 0}}
.sb b{{font-family:{bold_font};font-weight:700}}
.sb b.hl{{color:var(--card-col, var(--accent))}}
.sb .w{{background:#FFF3C4;border-radius:2mm;padding:.3mm 2mm}}
table.sx{{width:100%;border-collapse:collapse;font-size:{"11.5pt" if is_rtl else "9.2pt"};margin:.5mm 0}}
table.sx th{{background:#f4ecdc;font-family:{bold_font};border:.3mm solid #c9b896;padding:.2mm 2mm;text-align:start}}
table.sx td{{border:.3mm solid #c9b896;padding:.2mm 2mm;height:auto}}
.ft{{direction:ltr;position:absolute;bottom:5mm;left:13mm;right:13mm;font-family:{display_font};font-size:9pt;color:#888;display:flex;justify-content:space-between}}
"""

    return (
        f'<!doctype html><html lang="{html_lib.escape(lang)}"><head>'
        f'<meta charset="utf-8"><style>{css}</style></head>'
        f'<body><div class="pg">'
        f'<div class="sh">{fmt_text(spec.get("title", ""), digits_mode)}</div>'
        f"{sub_html}"
        f'<div class="sg">{cards_html}</div>'
        f'<div class="ft"><span>{footer_left}</span><span>{footer_right}</span></div>'
        f"</div></body></html>"
    )


# ---------------------------------------------------------------------------
# Main CLI
# ---------------------------------------------------------------------------

def build_pdf(spec_path: Path, out_pdf: Path, html_out: Path | None = None) -> Path:
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    kind = (spec.get("kind") or "").strip().lower()
    if kind == "exam":
        html_str = build_exam_html(spec)
    elif kind == "summary":
        html_str = build_summary_html(spec)
    else:
        raise ValueError(
            f'Unsupported or missing "kind" in {spec_path}: got {kind!r}, expected "exam" or "summary".'
        )

    if html_out is not None:
        html_out.parent.mkdir(parents=True, exist_ok=True)
        html_out.write_text(html_str, encoding="utf-8")
        return html_to_pdf(html_out, out_pdf)

    with tempfile.TemporaryDirectory(prefix="slk-pdf-") as tmpdir:
        tmp_html = Path(tmpdir) / "doc.html"
        tmp_html.write_text(html_str, encoding="utf-8")
        return html_to_pdf(tmp_html, out_pdf)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Build printable A4 Diagnostic Exam or Visual Summary PDFs from JSON."
    )
    parser.add_argument("spec", help="Path to exam.json or summary.json")
    parser.add_argument("--out", "-o", required=True, help="Output PDF path")
    parser.add_argument("--html-out", help="Optional path to save intermediate HTML")
    args = parser.parse_args(argv)

    spec_p = Path(args.spec).resolve()
    out_p = Path(args.out).resolve()
    html_p = Path(args.html_out).resolve() if args.html_out else None

    pdf = build_pdf(spec_p, out_p, html_p)
    kb = max(1, pdf.stat().st_size // 1024)
    print(f"OK {pdf} ({kb} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
