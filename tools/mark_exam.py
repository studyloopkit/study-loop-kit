#!/usr/bin/env python3
"""Diagnostic Exam Marking & Parent Diagnosis Report builder for Study Loop Kit.

Reads a `marking.json` spec with per-item points and the help given, strengths, focused gaps (max 4), the
next-round plan, and optional scanned page images to stamp with score badges via Pillow.

Points and help are kept apart (plan 4.5). Each item has:
  got (or score) . max . support (none | read_aloud | oral_only | hint | unknown) . optional score_alone
An explicit "support" wins; otherwise it comes from the optional pen
(blue -> none, green -> read_aloud, oral -> oral_only, miss / single -> unknown).
The report shows the points earned alone (got where support is none, plus score_alone elsewhere) and the
points added with help separately, per item and per skill. Optional item fields: skill (an id such as "S1"),
name (what the item asks), response (selected | produced | action), component.

CLI:
  python3 tools/mark_exam.py <marking.json> --out <correction.pdf>
                             [--html-out <debug.html>] [--stamps-dir <dir>]
                             [--events-out <evidence.jsonl>]

--events-out appends one event per item to an evidence.jsonl (contract section 5: where "paper"). Event ids are
derived from the marking title, round and item id, so running it again adds nothing; a changed mark is added as
a correction ("replaces" the earlier event).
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


_BOLD_RE = re.compile(r"\*\*(.+?)\*\*")


def fmt_text(text: Any, digits_mode: str = "western") -> str:
    raw = normalize_digits(text, digits_mode)
    esc = html_lib.escape(raw, quote=False)
    esc = _BOLD_RE.sub(r"<b>\1</b>", esc)
    return esc.replace("\n", "<br>")


def fmt_score_num(val: float, digits_mode: str = "western") -> str:
    txt = f"{round(float(val), 2):g}"
    return normalize_digits(txt, digits_mode)


# ---------------------------------------------------------------------------
# Points and help, kept apart (plan 4.5)
# ---------------------------------------------------------------------------

SUPPORT_VALUES = ("none", "read_aloud", "oral_only", "hint", "unknown")
RESPONSE_VALUES = ("selected", "produced", "action")
PEN_SUPPORT = {
    "blue": "none",
    "green": "read_aloud",
    "oral": "oral_only",
    "miss": "unknown",
    "single": "unknown",
}
_SKILL_ID_RE = re.compile(r"^[A-Za-z][A-Za-z0-9_.-]{0,23}$")


def _num(val: Any) -> float | None:
    if isinstance(val, bool) or val is None:
        return None
    if isinstance(val, (int, float)):
        return float(val)
    try:
        return float(normalize_digits(str(val)).strip().replace(",", "."))
    except (TypeError, ValueError):
        return None


def item_points(it: dict[str, Any]) -> tuple[float, float]:
    """(got, max) of a marking item; "score" is accepted for "got"."""
    got = _num(it.get("got", it.get("score")))
    mx = _num(it.get("max"))
    return (got or 0.0, mx or 0.0)


def item_support(it: dict[str, Any]) -> tuple[str, bool]:
    """(support, recorded). An explicit "support" wins; otherwise it comes from the pen.

    recorded is False when the item says nothing known about help: no support, support "unknown", or a pen
    that does not tell (single pen, miss)."""
    sup = it.get("support")
    if isinstance(sup, str) and sup.strip().lower() in SUPPORT_VALUES:
        s = sup.strip().lower()
        return s, s != "unknown"
    pen = str(it.get("pen") or "").strip().lower()
    if pen in PEN_SUPPORT:
        return PEN_SUPPORT[pen], PEN_SUPPORT[pen] != "unknown"
    return "unknown", False


def item_split(it: dict[str, Any]) -> dict[str, Any]:
    """Split one item's points into alone / with help / help not recorded."""
    got, mx = item_points(it)
    sup, recorded = item_support(it)
    sa = _num(it.get("score_alone"))
    if sup == "none":
        alone = got
        rest = 0.0
    else:
        # points alone never exceed the final points nor the maximum
        alone = max(0.0, min(sa, got, mx if mx > 0 else sa)) if sa is not None else 0.0
        rest = max(0.0, got - alone)
    return {
        "got": got,
        "max": mx,
        "support": sup,
        "recorded": recorded,
        "score_alone": sa,
        "alone": alone,
        "help": rest if sup in ("read_aloud", "oral_only", "hint") else 0.0,
        "unknown": rest if sup == "unknown" else 0.0,
    }


def score_split(items: list[Any]) -> dict[str, Any]:
    """Totals for a list of marking items: got, max, alone, help, unknown, recorded (help recorded anywhere)."""
    out = {"got": 0.0, "max": 0.0, "alone": 0.0, "help": 0.0, "unknown": 0.0, "recorded": False,
           "n_alone": 0, "n_help": 0, "n_unknown": 0}
    for it in items or []:
        if not isinstance(it, dict):
            continue
        sp = item_split(it)
        for k in ("got", "max", "alone", "help", "unknown"):
            out[k] += sp[k]
        out["recorded"] = out["recorded"] or sp["recorded"]
        if sp["support"] == "none":
            out["n_alone"] += 1
        elif sp["support"] == "unknown":
            out["n_unknown"] += 1
        else:
            out["n_help"] += 1
    return out


def skill_catalog(spec: dict[str, Any], base_dir: Path | None = None) -> dict[str, str]:
    """Skill id -> name, from the marking file's own "skills" list, else exam.json / app.json beside it."""
    cat: dict[str, str] = {}

    def take(lst: Any) -> None:
        if not isinstance(lst, list):
            return
        for sk in lst:
            if isinstance(sk, dict) and isinstance(sk.get("id"), str) and sk["id"] not in cat:
                if not ({"got", "score", "max"} & set(sk)):
                    cat[sk["id"]] = str(sk.get("name") or sk["id"])

    take(spec.get("skills"))
    if not cat and base_dir is not None:
        for name in ("exam.json", "app.json"):
            p = base_dir / name
            if p.is_file():
                try:
                    take(json.loads(p.read_text(encoding="utf-8")).get("skills"))
                except (ValueError, OSError, AttributeError):
                    pass
    return cat


def item_skill_id(it: dict[str, Any], catalog: dict[str, str]) -> str | None:
    """The item's skill id, or None when "skill" is missing or is description text (old marking files)."""
    sk = it.get("skill")
    if not isinstance(sk, str) or not sk.strip():
        return None
    sk = sk.strip()
    if catalog:
        return sk if sk in catalog else None
    return sk if _SKILL_ID_RE.match(sk) else None


def child_gender(spec: dict[str, Any], base_dir: Path | None) -> str | None:
    """"f" / "m" from the marking file or a child.json in its folder or the parent folder; else None."""
    g = spec.get("gender")
    if g in ("f", "m"):
        return g
    if base_dir is None:
        return None
    for d in (base_dir, base_dir.parent):
        p = d / "child.json"
        if p.is_file():
            try:
                g = json.loads(p.read_text(encoding="utf-8")).get("gender")
            except (ValueError, OSError, AttributeError):
                g = None
            if g in ("f", "m"):
                return g
    return None


# ---------------------------------------------------------------------------
# Pillow Scanned-Page Visual Badge Stamping
# ---------------------------------------------------------------------------

GREEN = (46, 139, 58)
RED = (200, 40, 50)
ORANGE = (230, 120, 20)


def _load_pil_font(size: int):
    from PIL import ImageFont  # type: ignore

    fdir = get_fonts_dir()
    candidates = [
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        str(fdir / "ScheherazadeNew-Bold.ttf"),
    ]
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                continue
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


def _resolve_coord(val: float, dim: int) -> int:
    if 0.0 < float(val) <= 1.0:
        return int(round(float(val) * dim))
    return int(round(float(val)))


def stamp_scanned_pages(
    spec: dict[str, Any],
    base_dir: Path,
    stamps_dir: Path,
    digits_mode: str = "western",
) -> list[Path]:
    pages = spec.get("pages") or []
    if not pages:
        return []

    try:
        from PIL import Image, ImageDraw  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            "Pillow (PIL) is required to stamp scanned exam pages. Install with: pip install Pillow"
        ) from exc

    items = spec.get("items") or []
    stamps_dir.mkdir(parents=True, exist_ok=True)
    stamped_paths: list[Path] = []

    for idx, pg in enumerate(pages, start=1):
        img_ref = pg.get("image")
        if not img_ref:
            continue
        img_path = Path(img_ref)
        if not img_path.is_absolute():
            img_path = (base_dir / img_path).resolve()
        if not img_path.exists():
            raise FileNotFoundError(f"Scanned page image not found: {img_path}")

        im = Image.open(img_path).convert("RGB")
        w, h = im.size
        scale = max(0.6, min(2.2, w / 1650.0))
        font = _load_pil_font(int(round(34 * scale)))
        draw = ImageDraw.Draw(im)

        page_num = pg.get("page", idx)
        marks = pg.get("marks")
        if marks is None:
            marks = [
                it
                for it in items
                if it.get("page") == page_num and it.get("y") is not None
            ]

        pill_w = int(round(150 * scale))
        pill_h = int(round(60 * scale))
        rad = int(round(18 * scale))
        circ_r = int(round(24 * scale))
        circ_gap = int(round(30 * scale))
        stroke = max(3, int(round(5 * scale)))

        for m in marks:
            got = float(m.get("got", 0))
            mx = float(m.get("max", 0))
            x = _resolve_coord(m.get("x", 70), w)
            y = _resolve_coord(m.get("y", 200), h)

            col = GREEN if (mx > 0 and got >= mx) else (RED if got <= 0 else ORANGE)
            sym = "V" if (mx > 0 and got >= mx) else ("X" if got <= 0 else "~")
            txt = f"{fmt_score_num(got, digits_mode)}/{fmt_score_num(mx, digits_mode)}"

            draw.rounded_rectangle(
                (x, y - pill_h // 2, x + pill_w, y + pill_h // 2),
                radius=rad,
                fill=col,
            )
            draw.text((x + pill_w // 2, y), txt, font=font, fill="white", anchor="mm")

            cx = x - circ_gap
            if cx - circ_r >= 4:
                draw.ellipse(
                    (cx - circ_r, y - circ_r, cx + circ_r, y + circ_r),
                    outline=col,
                    width=stroke,
                )
                draw.text((cx, y), sym, font=font, fill=col, anchor="mm")

        arm = int(round(22 * scale))
        x_w = max(4, int(round(7 * scale)))
        for ex in pg.get("extra") or []:
            etype = (ex.get("type") or "x").lower()
            ex_x = _resolve_coord(ex.get("x", 0), w)
            ex_y = _resolve_coord(ex.get("y", 0), h)
            if etype == "x":
                draw.line((ex_x - arm, ex_y - arm, ex_x + arm, ex_y + arm), fill=RED, width=x_w)
                draw.line((ex_x - arm, ex_y + arm, ex_x + arm, ex_y - arm), fill=RED, width=x_w)
            elif etype == "circle":
                r = int(round(float(ex.get("radius", 34)) * scale))
                draw.ellipse((ex_x - r, ex_y - r, ex_x + r, ex_y + r), outline=RED, width=x_w)

        out_jpg = stamps_dir / f"marked-p{page_num}.jpg"
        im.save(out_jpg, quality=88)
        stamped_paths.append(out_jpg)

    return stamped_paths


# ---------------------------------------------------------------------------
# Diagnosis Report HTML Builder
# ---------------------------------------------------------------------------

HELP_LABELS = {
    "ar": {
        "none": ("دونَ مُساعَدَة", "pen-blue"),
        "read_aloud": ("قُرِئَ لَهُ السُّؤال", "pen-green"),
        "oral_only": ("أَجابَ شَفَهِيًّا", "pen-oral"),
        "hint": ("بِتَلْميح", "pen-oral"),
        "unknown": ("لَمْ تُسَجَّلِ المُساعَدَة", "pen-single"),
    },
    "en": {
        "none": ("Alone", "pen-blue"),
        "read_aloud": ("Question read aloud", "pen-green"),
        "oral_only": ("Answered orally", "pen-oral"),
        "hint": ("With a hint", "pen-oral"),
        "unknown": ("Help not recorded", "pen-single"),
    },
}


def _help_badge_html(support: str, is_ar: bool) -> str:
    lbl, cls = HELP_LABELS["ar" if is_ar else "en"].get(support, (support, "pen-single"))
    return f'<span class="pen {cls}">{html_lib.escape(lbl)}</span>'


def score_words(is_ar: bool, gender: str | None) -> dict[str, str]:
    """Plain words for the score line. Arabic «وَحْدَه / وَحْدَها» when the child's gender is known."""
    if is_ar:
        alone = {"m": "وَحْدَه", "f": "وَحْدَها"}.get(gender or "", "دونَ مُساعَدَة")
        return {
            "alone": alone,
            "help": "بِمُساعَدَة",
            "unknown": "مُساعَدَةٌ غَيْرُ مُسَجَّلَة",
            "total": "المَجْموعُ بَعْدَ المُساعَدَة",
            "total_plain": "المَجْموع",
            "not_recorded": "لَمْ تُسَجَّلِ المُساعَدَةُ في هذا التَّصْحيح، فَلا نَعْرِفُ ما أُنْجِزَ دونَ مُساعَدَة.",
            "skill": "المَهارَة",
            "items_n": "الأَسْئِلَة",
        }
    return {
        "alone": "Alone",
        "help": "With help",
        "unknown": "Help not recorded",
        "total": "Total after help",
        "total_plain": "Total",
        "not_recorded": "Help was not recorded in this marking, so the points earned alone are not known.",
        "skill": "Skill",
        "items_n": "Items",
    }


def build_marking_html(
    spec: dict[str, Any],
    stamped_images: list[Path],
    base_dir: Path | None = None,
) -> str:
    direction = (spec.get("dir") or "rtl").lower()
    is_rtl = direction != "ltr"
    lang = (spec.get("lang") or ("ar" if is_rtl else "en")).lower()
    is_ar = lang.startswith("ar")
    digits_mode = (spec.get("digits") or "western").lower()
    accent = spec.get("accent_color") or "#7a2a12"
    W = score_words(is_ar, child_gender(spec, base_dir))

    def num(v: float) -> str:
        return fmt_score_num(v, digits_mode)

    items = [it for it in (spec.get("items") or []) if isinstance(it, dict)]
    split = score_split(items)
    tot_got, tot_max = split["got"], split["max"]
    recorded = split["recorded"]
    shown = split["alone"] if recorded else tot_got
    pct = (shown / tot_max * 100.0) if tot_max > 0 else 0.0
    score_col = "#2E8B3A" if pct >= 80 else ("#E67814" if pct >= 50 else "#C8282F")

    # Score line: points alone and points with help, never mixed into one number.
    if recorded:
        parts = [
            f'<span class="pen pen-blue">{html_lib.escape(W["alone"])}: '
            f'<span dir="ltr">{num(split["alone"])} / {num(tot_max)}</span></span>'
        ]
        if split["help"] > 0 or split["n_help"]:
            parts.append(
                f'<span class="pen pen-green">{html_lib.escape(W["help"])}: '
                f'<span dir="ltr">+{num(split["help"])}</span></span>'
            )
        if split["unknown"] > 0:
            parts.append(
                f'<span class="pen pen-single">{html_lib.escape(W["unknown"])}: '
                f'<span dir="ltr">+{num(split["unknown"])}</span></span>'
            )
        parts.append(
            f'<span class="pen pen-total">{html_lib.escape(W["total"])}: '
            f'<span dir="ltr">{num(tot_got)} / {num(tot_max)}</span></span>'
        )
        score_line = '<div class="pen-bar">' + "".join(parts) + "</div>"
    else:
        score_line = f'<p class="tp-note">{html_lib.escape(W["not_recorded"])}</p>'

    # Item table. When items carry skill ids, rows are grouped by skill under a row giving that skill's
    # points alone and with help (the per-skill view); otherwise one flat table as before.
    catalog = skill_catalog(spec, base_dir)
    ncols = 5 if recorded else 4

    def item_row(it: dict[str, Any], show_tag: bool) -> str:
        sp = item_split(it)
        got, mx = sp["got"], sp["max"]
        cls = "ok" if (mx > 0 and got >= mx) else ("no" if got <= 0 else "mid")
        score_str = f"{num(got)} / {num(mx)}"
        alone_note = ""
        if sp["support"] != "none" and sp["score_alone"] is not None:
            alone_note = (
                f'<div class="alone-note">{html_lib.escape(W["alone"])}: <span dir="ltr">{num(sp["alone"])}</span></div>'
            )
        sid = item_skill_id(it, catalog)
        what = it.get("name") or ("" if sid else it.get("skill", ""))
        if not what and sid:
            what = catalog.get(sid, "")
        tag = f'<span class="sk">{html_lib.escape(sid)}</span> ' if (sid and show_tag) else ""
        help_td = f'<td class="chl">{_help_badge_html(sp["support"], is_ar)}</td>' if recorded else ""
        return (
            f'<tr class="{cls}">'
            f'<td class="cid">{fmt_text(it.get("id", ""), digits_mode)}</td>'
            f"<td>{tag}{fmt_text(what, digits_mode)}</td>"
            f'<td class="csc"><span dir="ltr">{html_lib.escape(score_str)}</span>{alone_note}</td>'
            f"{help_td}"
            f'<td>{fmt_text(it.get("note", ""), digits_mode)}</td>'
            f"</tr>"
        )

    groups: dict[str, list[dict[str, Any]]] = {}
    loose: list[dict[str, Any]] = []
    for it in items:
        sid = item_skill_id(it, catalog)
        if sid:
            groups.setdefault(sid, []).append(it)
        else:
            loose.append(it)

    row_htmls: list[str] = []
    if groups:
        order = [k for k in catalog if k in groups] + [k for k in groups if k not in catalog]
        for sid in order:
            ss = score_split(groups[sid])
            name = catalog.get(sid, "")
            if recorded:
                sums = (
                    f'<span class="gs">{html_lib.escape(W["alone"])}: '
                    f'<b dir="ltr">{num(ss["alone"])} / {num(ss["max"])}</b></span>'
                )
                if ss["help"] > 0:
                    sums += f'<span class="gs">{html_lib.escape(W["help"])}: <b dir="ltr">+{num(ss["help"])}</b></span>'
                if ss["unknown"] > 0:
                    sums += f'<span class="gs">{html_lib.escape(W["unknown"])}: <b dir="ltr">+{num(ss["unknown"])}</b></span>'
            else:
                sums = f'<span class="gs"><b dir="ltr">{num(ss["got"])} / {num(ss["max"])}</b></span>'
            row_htmls.append(
                f'<tr class="grp"><td colspan="{ncols}"><span class="sk">{html_lib.escape(sid)}</span> '
                f'<span class="gn">{fmt_text(name, digits_mode)}</span>{sums}</td></tr>'
            )
            row_htmls.extend(item_row(it, False) for it in groups[sid])
        row_htmls.extend(item_row(it, False) for it in loose)
    else:
        row_htmls = [item_row(it, False) for it in items]

    th_help = (f"<th>{'المُساعَدَة' if is_ar else 'Help'}</th>") if recorded else ""
    table_head = (
        "<colgroup>"
        + '<col style="width:10%"><col style="width:29%"><col style="width:12%">'
        + ('<col style="width:14%"><col>' if recorded else "<col>")
        + "</colgroup><tr>"
        f"<th>{'السُّؤال' if is_ar else 'Item'}</th>"
        f"<th>{'المَهارَة' if is_ar else 'Skill'}</th>"
        f"<th>{'النُّقْطَة' if is_ar else 'Score'}</th>"
        f"{th_help}"
        f"<th>{'المُلاحَظَة' if is_ar else 'Diagnosis'}</th>"
        "</tr>"
    )
    skill_html = ""

    # Title & student label
    student = (spec.get("student") or "").strip()
    title_txt = spec.get("title") or (
        "تَصْحيحُ الاِخْتِبارِ التَّشْخيصِيّ" if is_ar else "Diagnostic Exam Marking Report"
    )
    if student:
        full_title = f"{title_txt} — {student}"
    else:
        full_title = title_txt

    verdict = spec.get("summary_verdict") or ""

    # Strengths
    strengths = spec.get("strengths") or []
    strengths_heading = "✅ نِقاطُ القُوَّة" if is_ar else "✅ Strengths"
    strengths_html = (
        f"<h2>{strengths_heading}</h2><ul>"
        + "".join(f"<li>{fmt_text(s, digits_mode)}</li>" for s in strengths)
        + "</ul>"
        if strengths
        else ""
    )

    # Gaps (pedagogical focus: max 4)
    gaps = spec.get("gaps") or []
    if len(gaps) > 4:
        print(
            f"Warning: {len(gaps)} gaps listed in marking spec; Study Loop recommends max 4 focused gaps per round.",
            file=sys.stderr,
        )
    gaps_count = fmt_score_num(len(gaps), digits_mode)
    gaps_heading = (
        f"⚠️ ما يَحْتاجُ تَدْريبًا ({gaps_count} نِقاط فَقَط)"
        if is_ar
        else f"⚠️ Priority Gaps ({gaps_count} Focus Areas)"
    )
    gap_lis: list[str] = []
    for g in gaps:
        if isinstance(g, dict):
            g_title = g.get("title", "")
            g_detail = g.get("detail", "")
            if g_title and g_detail:
                gap_lis.append(
                    f"<li><b>{fmt_text(g_title, digits_mode)}</b>: {fmt_text(g_detail, digits_mode)}</li>"
                )
            else:
                gap_lis.append(f"<li>{fmt_text(g_title or g_detail, digits_mode)}</li>")
        else:
            gap_lis.append(f"<li>{fmt_text(g, digits_mode)}</li>")
    gaps_html = f"<h2>{gaps_heading}</h2><ol>{''.join(gap_lis)}</ol>" if gap_lis else ""

    # Next Round Plan
    nr = spec.get("next_round")
    nr_html = ""
    if nr:
        nr_heading = "📌 الخُطْوَةُ القادِمَة" if is_ar else "📌 Next Round Plan"
        if isinstance(nr, dict):
            nr_heading = nr.get("title") or nr_heading
            plan_p = f"<p>{fmt_text(nr.get('plan', ''), digits_mode)}</p>" if nr.get("plan") else ""
            nr_items = nr.get("items") or []
            nr_ul = (
                "<ul>" + "".join(f"<li>{fmt_text(x, digits_mode)}</li>" for x in nr_items) + "</ul>"
                if nr_items
                else ""
            )
            nr_html = f"<h2>{fmt_text(nr_heading, digits_mode)}</h2>{plan_p}{nr_ul}"
        else:
            nr_html = f"<h2>{nr_heading}</h2><p>{fmt_text(nr, digits_mode)}</p>"

    two_pen_note = spec.get("help_note") or spec.get("two_pen_note") or ""
    note_html = (
        f'<p class="tp-note">{fmt_text(two_pen_note, digits_mode)}</p>'
        if two_pen_note
        else ""
    )

    footer_l = html_lib.escape(normalize_digits(spec.get("footer_left", "study-loop-kit"), digits_mode))
    round_lbl = (
        f"round {fmt_score_num(spec['round'], digits_mode)}"
        if spec.get("round") is not None
        else "marking"
    )

    scanned_html = "".join(
        f'<div class="sc"><img src="{p.resolve().as_uri()}" alt="Marked page"></div>'
        for p in stamped_images
    )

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
body{{margin:0;direction:{direction};font-family:{body_font};color:#1f1a14;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
.pg{{width:210mm;height:297mm;padding:10mm 13mm 11mm;position:relative;page-break-after:always;overflow:hidden}}
.pg:last-child{{page-break-after:auto}}
.top{{display:flex;align-items:flex-start;justify-content:space-between;gap:4mm}}
h1{{font-family:{display_font};font-size:{"18.5pt" if is_rtl else "15.5pt"};color:var(--accent);margin:0;line-height:1.3}}
h2{{font-family:{display_font};font-size:{"13pt" if is_rtl else "11.5pt"};color:var(--accent);margin:2.6mm 0 .8mm}}
.score{{flex:none;font-family:{display_font};font-size:24pt;color:{score_col};border:1mm solid {score_col};border-radius:4mm;padding:.6mm 4.5mm 0;line-height:1.15;white-space:nowrap;text-align:center}}
.score-l{{font-size:9.5pt;line-height:1.2}}
.pen-total{{background:#fff;color:#3b342b;border:.25mm solid #bdb3a3}}
.alone-note{{font-size:{"8.4pt" if is_rtl else "7.4pt"};color:#5c554d;font-weight:400;line-height:1.1}}
.sk{{display:inline-block;font-family:{display_font};font-size:7.6pt;color:#5b5348;background:#f0ece4;border:.25mm solid #d0c6b6;border-radius:1.4mm;padding:0 1.2mm;line-height:1.35;vertical-align:middle}}
tr.grp td{{background:#f7f2e7;padding:.5mm 2mm;font-family:{display_font};font-size:{"9.4pt" if is_rtl else "8.4pt"}}}
.gn{{font-weight:700}}
.gs{{display:inline-block;margin-inline-start:4mm;color:#3b342b}}
.gs b{{font-family:{display_font};unicode-bidi:isolate}}
td.chl{{text-align:center}}
td.chl .pen{{font-size:{"8.2pt" if is_rtl else "7.4pt"};padding:0 1.4mm;white-space:normal;line-height:1.2;max-width:100%}}
p,li{{font-size:{"11.2pt" if is_rtl else "9.6pt"};line-height:{"1.36" if is_rtl else "1.32"};margin:.4mm 0}}
ul,ol{{margin:.5mm 0;padding-inline-start:6mm}}
b{{font-family:{bold_font};font-weight:700}}
.pen-bar{{display:flex;flex-wrap:wrap;gap:2mm;margin:1.5mm 0}}
.pen{{display:inline-block;font-family:{display_font};font-size:{"9pt" if is_rtl else "8.2pt"};border-radius:2mm;padding:.2mm 2.2mm;white-space:nowrap}}
.pen-blue{{background:#e3f0ff;color:#1b5bb5;border:.25mm solid #9ec4f8}}
.pen-green{{background:#e6f6ea;color:#207537;border:.25mm solid #9cd9ad}}
.pen-oral{{background:#fff4df;color:#a85d00;border:.25mm solid #f3c677}}
.pen-miss{{background:#fdeaea;color:#b8232d;border:.25mm solid #f3a6ac}}
.pen-single{{background:#f0ece4;color:#5b5348;border:.25mm solid #d0c6b6}}
table{{width:100%;border-collapse:collapse;table-layout:fixed;font-size:{"10pt" if is_rtl else "8.8pt"};margin-top:1.5mm}}
th{{background:#efe6d3;font-family:{display_font};font-size:{"9.2pt" if is_rtl else "8.5pt"};border:.3mm solid #bbb;padding:.4mm 2mm;text-align:center}}
td{{border:.3mm solid #bbb;padding:.2mm 1.6mm;line-height:1.16}}
td.cid{{font-family:{display_font};text-align:center}}
td.csc{{text-align:center;font-family:{display_font};white-space:nowrap}}
tr.ok td.csc{{color:#2E8B3A;font-weight:700}}
tr.no td.csc{{color:#C8282F;font-weight:700}}
tr.mid td.csc{{color:#E67814;font-weight:700}}
.tp-note{{font-size:{"10.5pt" if is_rtl else "8.8pt"};color:#5c554d;margin-top:2mm;background:#f7f4ee;border-radius:2mm;padding:1mm 3mm}}
.ft{{direction:ltr;position:absolute;bottom:4.5mm;left:13mm;right:13mm;font-family:{display_font};font-size:8.5pt;color:#888;display:flex;justify-content:space-between}}
.sc{{width:210mm;height:297mm;page-break-after:always;display:flex;align-items:center;justify-content:center;background:#fff}}
.sc:last-child{{page-break-after:auto}}
.sc img{{max-width:206mm;max-height:293mm;object-fit:contain}}
"""

    score_disp = f"{num(shown)} / {num(tot_max)}"
    score_lbl = W["alone"] if recorded else W["total_plain"]

    return (
        f'<!doctype html><html lang="{html_lib.escape(lang)}"><head>'
        f'<meta charset="utf-8"><style>{css}</style></head><body>'
        f'<div class="pg">'
        f'<div class="top"><h1>{fmt_text(full_title, digits_mode)}</h1>'
        f'<div class="score"><div class="score-l">{html_lib.escape(score_lbl)}</div>'
        f'<div dir="ltr">{html_lib.escape(score_disp)}</div></div></div>'
        f"{score_line}"
        f'{f"<p>{fmt_text(verdict, digits_mode)}</p>" if verdict else ""}'
        f"<table>{table_head}{''.join(row_htmls)}</table>"
        f"{skill_html}"
        f"{strengths_html}{gaps_html}{nr_html}{note_html}"
        f'<div class="ft"><span>{footer_l}</span><span>{html_lib.escape(round_lbl)}</span></div>'
        f"</div>"
        f"{scanned_html}"
        f"</body></html>"
    )


# ---------------------------------------------------------------------------
# Evidence events (contract section 5)
# ---------------------------------------------------------------------------

_B36 = "0123456789abcdefghijklmnopqrstuvwxyz"
EVENT_FIELDS = ("skill", "item", "component", "score", "max", "support", "response")


def _evidence_module():
    import slk_evidence  # type: ignore  # tools/ is on sys.path

    return slk_evidence


def stable_id(*parts: Any) -> str:
    """e- + 12 base36 characters derived from the parts (same parts -> same id)."""
    import hashlib

    h = hashlib.sha1("\x1f".join(str(p) for p in parts).encode("utf-8")).digest()
    n = int.from_bytes(h[:10], "big")
    out = ""
    for _ in range(12):
        n, r = divmod(n, 36)
        out += _B36[r]
    return "e-" + out


def _event_time(spec: dict[str, Any], now: Any = None) -> str:
    ev = _evidence_module()
    for key in ("marked_at", "date"):
        val = spec.get(key)
        if isinstance(val, str) and val.strip():
            v = normalize_digits(val).strip()
            if re.match(r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$", v):
                v += "T12:00:00Z"
            ms = ev.parse_time(v)
            if ms is not None:
                return ev.fmt_time(ms)
    if now is not None:
        ms = ev.parse_time(now)
        if ms is not None:
            return ev.fmt_time(ms)
    import time as _time

    return ev.fmt_time(int(_time.time() * 1000))


def _sitting(spec: dict[str, Any]) -> str:
    """The day the sheet was sat ("date", else "marked_at"), as YYYY-MM-DD; "" when unknown.

    It is part of every event id: a new sitting of the same sheet adds new attempts, while marking the same sitting
    again only corrects it."""
    for key in ("date", "marked_at"):
        val = spec.get(key)
        if isinstance(val, str) and val.strip():
            m = re.match(r"^\s*([0-9]{4}-[0-9]{2}-[0-9]{2})", normalize_digits(val))
            if m:
                return m.group(1)
    return ""


def marking_events(spec: dict[str, Any], base_dir: Path | None = None, now: Any = None
                   ) -> tuple[list[dict[str, Any]], list[str]]:
    """One event per marking item. Returns (events, warnings). Ids are stable: see stable_id."""
    ev_mod = _evidence_module()
    warnings: list[str] = []
    lesson = spec.get("lesson") or spec.get("subject")
    if not isinstance(lesson, str) or not lesson.strip():
        return [], ['The marking file has no "lesson" (or "subject"): add one so the marks can be filed.']
    lesson = lesson.strip()
    by = spec.get("by") if spec.get("by") in ev_mod.BY else "assistant"
    # Items keep the order of the sheet: item n is stamped n seconds after the marking time, so the skill
    # status (which reads attempts in time order) sees them in the order they were answered.
    t0 = ev_mod.parse_time(_event_time(spec, now))
    title = str(spec.get("title") or "")
    rnd = spec.get("round")
    rnd = "" if rnd is None else str(rnd)
    sitting = _sitting(spec)
    catalog = skill_catalog(spec, base_dir)
    events: list[dict[str, Any]] = []
    seen: set[str] = set()
    for i, it in enumerate(spec.get("items") or []):
        if not isinstance(it, dict):
            continue
        item_id = str(it.get("id") if it.get("id") not in (None, "") else "item-%d" % (i + 1)).strip()
        if item_id in seen:
            warnings.append(f"Item {item_id!r} appears twice; only the first is recorded.")
            continue
        seen.add(item_id)
        sid = item_skill_id(it, catalog)
        if not sid:
            warnings.append(f'Item {item_id!r} has no skill id (such as "S1"); it was not recorded.')
            continue
        got, mx = item_points(it)
        if mx <= 0:
            warnings.append(f"Item {item_id!r} has no points (max); it was not recorded.")
            continue
        sup, _ = item_support(it)
        resp = it.get("response") if it.get("response") in RESPONSE_VALUES else "selected"
        comp = it.get("component") if isinstance(it.get("component"), str) and it.get("component") else "paper"
        fields = {
            "id": stable_id(lesson, sitting, title, rnd, item_id),
            "t": ev_mod.fmt_time(t0 + 1000 * i),
            "lesson": lesson,
            "skill": sid,
            "item": item_id,
            "component": comp,
            "score": got,
            "max": mx,
            "support": sup,
            "response": resp,
            "where": "paper",
            "by": by,
            "status": "final",
        }
        for k in ("score", "max"):
            if float(fields[k]).is_integer():
                fields[k] = int(fields[k])
        ev = ev_mod.make_event(fields)
        check = ev_mod.validate(ev)
        if not check["valid"]:
            msgs = "; ".join(f'{e["path"]}: {e["fix"]}' for e in check["errors"])
            warnings.append(f"Item {item_id!r} was not recorded: {msgs}")
            continue
        events.append(ev)
    return events, warnings


def write_events(spec: dict[str, Any], path: Path, base_dir: Path | None = None, now: Any = None
                 ) -> dict[str, Any]:
    """Append the marking's events to an evidence.jsonl without duplicates.

    An event whose id is already in the file with the same content is skipped. When the mark changed, a
    correction is appended instead ("replaces" the latest earlier version), with an id derived from its content,
    so running the same file again still adds nothing."""
    ev_mod = _evidence_module()
    events, warnings = marking_events(spec, base_dir, now)
    path.parent.mkdir(parents=True, exist_ok=True)
    existing = ev_mod.read_jsonl(str(path))
    by_id = {e.get("id"): e for e in existing if isinstance(e, dict)}
    replaced_by: dict[str, str] = {}
    for e in existing:
        if isinstance(e, dict) and isinstance(e.get("replaces"), str):
            replaced_by[e["replaces"]] = e.get("id")
    to_add: list[dict[str, Any]] = []
    skipped = corrections = 0
    for ev in events:
        base = by_id.get(ev["id"])
        if base is None:
            to_add.append(ev)
            continue
        latest = base
        hops = 0
        while latest.get("id") in replaced_by and replaced_by[latest["id"]] in by_id and hops < 1000:
            latest = by_id[replaced_by[latest["id"]]]
            hops += 1
        if all(latest.get(k) == ev.get(k) for k in EVENT_FIELDS):
            skipped += 1
            continue
        # the id names the version it corrects, so A -> B -> A -> B gives four distinct events
        cid = stable_id(ev["id"], latest["id"], *[json.dumps(ev.get(k), sort_keys=True) for k in EVENT_FIELDS])
        if cid in by_id:
            skipped += 1
            continue
        corr = dict(ev)
        corr["id"] = cid
        corr["replaces"] = latest["id"]
        corr = ev_mod.make_event(corr)
        to_add.append(corr)
        corrections += 1
    added = ev_mod.append_jsonl(str(path), to_add) if to_add else 0
    return {"added": added, "skipped": skipped, "corrections": corrections, "warnings": warnings,
            "items": len(events)}


# ---------------------------------------------------------------------------
# Main CLI
# ---------------------------------------------------------------------------

def mark_exam(
    spec_path: Path,
    out_pdf: Path,
    html_out: Path | None = None,
    stamps_dir: Path | None = None,
) -> Path:
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    kind = (spec.get("kind") or "marking").strip().lower()
    if kind != "marking":
        raise ValueError(f'Expected "kind": "marking" in {spec_path}, got {kind!r}.')

    digits_mode = (spec.get("digits") or "western").lower()
    base_dir = spec_path.parent

    with tempfile.TemporaryDirectory(prefix="slk-mark-") as tmpdir:
        tmp_path = Path(tmpdir)
        target_stamps = stamps_dir.resolve() if stamps_dir else (tmp_path / "stamps")
        stamped = stamp_scanned_pages(spec, base_dir, target_stamps, digits_mode)
        html_str = build_marking_html(spec, stamped, base_dir)

        if html_out is not None:
            html_out.parent.mkdir(parents=True, exist_ok=True)
            html_out.write_text(html_str, encoding="utf-8")
            pdf_out = html_to_pdf(html_out, out_pdf)
        else:
            tmp_html = tmp_path / "correction.html"
            tmp_html.write_text(html_str, encoding="utf-8")
            pdf_out = html_to_pdf(tmp_html, out_pdf)

    return pdf_out


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Build an annotated Parent Diagnosis Report PDF (plus optional stamped scanned pages)."
    )
    parser.add_argument("spec", help="Path to marking.json")
    parser.add_argument("--out", "-o", help="Output PDF path (required unless only --events-out is wanted)")
    parser.add_argument("--html-out", help="Optional path to save intermediate HTML")
    parser.add_argument("--stamps-dir", help="Optional directory to keep stamped JPG pages")
    parser.add_argument(
        "--events-out",
        help="Append one event per item to this evidence.jsonl (re-running adds nothing new)",
    )
    args = parser.parse_args(argv)
    if not args.out and not args.events_out:
        parser.error("give --out (the report PDF), --events-out (the evidence log), or both")

    spec_p = Path(args.spec).resolve()
    html_p = Path(args.html_out).resolve() if args.html_out else None
    stamps_p = Path(args.stamps_dir).resolve() if args.stamps_dir else None

    if args.events_out:
        spec = json.loads(spec_p.read_text(encoding="utf-8"))
        ev_p = Path(args.events_out).resolve()
        res = write_events(spec, ev_p, spec_p.parent)
        for w in res["warnings"]:
            print(f"Warning: {w}", file=sys.stderr)
        extra = f", {res['corrections']} corrections" if res["corrections"] else ""
        print(f"events: {res['added']} added ({res['skipped']} already there{extra}) -> {ev_p}")

    if args.out:
        out_p = Path(args.out).resolve()
        pdf = mark_exam(spec_p, out_p, html_p, stamps_p)
        kb = max(1, pdf.stat().st_size // 1024)
        print(f"OK {pdf} ({kb} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
