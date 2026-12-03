#!/usr/bin/env python3
"""One-Page Study Hub Generator (Auto-Discovery or hub.json -> offline index.html).

Usage:
  python3 tools/build_hub.py <dir_or_hub_json> --out <index.html> \
    [--title "..."] [--subtitle "..."] [--subject "..."] [--grade "..."] \
    [--round 1] [--theme storybook|dark_tech] [--dir rtl|ltr] [--embed-fonts]

Works in two modes:
  1. Auto-discovery mode: pass any subject or output folder; automatically discovers
     relative paths to *.mp4 (+ contact poster), playable Prezi film*.html, interactive
     *app*.html, and printable *.pdf files, detects file sizes & PDF page counts, infers
     metadata/score from sibling JSON specs, and builds a polished one-page Study Hub.
  2. Config mode: pass a hub.json with "kind": "study_hub" to customize title, subtitle,
     round status, mastery score ring, artifact cards, related hub links, and copy-paste
     parent prompts (while still auto-filling file sizes, PDF page counts, and durations).

Zero hardcoded user paths: all asset and font links are clean relative POSIX paths
(or embedded base64 woff2 fonts with --embed-fonts). Western 0-9 digits enforced by default.
"""

from __future__ import annotations

import argparse
import html
import json
import os
import re
import subprocess
import sys
from pathlib import Path
from typing import Any, Optional

TOOLS_DIR = Path(__file__).resolve().parent
REPO_ROOT = TOOLS_DIR.parent
FONTS_DIR = REPO_ROOT / "assets" / "fonts"

if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from common import (  # noqa: E402
    font_face_css,
    normalize_digits,
)
from mark_exam import item_split as _item_split, score_split as _score_split  # noqa: E402

# --------------------------------------------------------------------------- Helpers
EXCLUDED_DIRS = {
    ".git",
    "node_modules",
    "__pycache__",
    ".DS_Store",
    "voice",
    "audio",
    "sources",
    "answers",
}


def esc(val: Any) -> str:
    return html.escape(str(val if val is not None else ""), quote=True)


def rel_posix(target: Path, base_dir: Path) -> str:
    """Return a clean relative POSIX path from base_dir to target (never absolute)."""
    rel = os.path.relpath(target.resolve(), base_dir.resolve())
    return Path(rel).as_posix()


def format_size(num_bytes: int) -> str:
    if num_bytes < 1024:
        return f"{num_bytes} B"
    kb = num_bytes / 1024.0
    if kb < 1024:
        return f"{kb:.0f} KB" if kb >= 100 else f"{kb:.1f} KB"
    mb = kb / 1024.0
    return f"{mb:.1f} MB"


def format_duration(seconds: float) -> str:
    total = max(0, int(round(seconds)))
    m, s = divmod(total, 60)
    h, m = divmod(m, 60)
    if h:
        return f"{h}:{m:02d}:{s:02d}"
    return f"{m}:{s:02d}"


def detect_pdf_pages(pdf_path: Path) -> Optional[int]:
    """Detect PDF page count via PyMuPDF (fitz), pypdf, or binary PDF fallback."""
    if not pdf_path.is_file():
        return None
    try:
        import fitz  # type: ignore

        with fitz.open(str(pdf_path)) as doc:
            return int(doc.page_count)
    except Exception:
        pass
    try:
        import pypdf  # type: ignore

        reader = pypdf.PdfReader(str(pdf_path))
        return len(reader.pages)
    except Exception:
        pass
    try:
        raw = pdf_path.read_bytes()
        # Look for /Pages dictionary /Count N (take maximum, which is root /Pages)
        counts = [
            int(m.group(1))
            for m in re.finditer(rb"/Type\s*/Pages\b[^>]*?/Count\s+(\d+)", raw, re.DOTALL)
        ]
        if not counts:
            counts = [
                int(m.group(1))
                for m in re.finditer(rb"/Count\s+(\d+)[^>]*?/Type\s*/Pages\b", raw, re.DOTALL)
            ]
        if counts:
            return max(counts)
        pages = len(re.findall(rb"/Type\s*/Page(?![sA-Za-z])", raw))
        return pages if pages > 0 else None
    except OSError:
        return None


def detect_mp4_duration(mp4_path: Path) -> Optional[float]:
    """Read video duration from sibling *-render.json or ffprobe if available."""
    stem = mp4_path.stem
    render_json = mp4_path.parent / f"{stem}-render.json"
    if render_json.is_file():
        try:
            meta = json.loads(render_json.read_text(encoding="utf-8"))
            if isinstance(meta.get("duration"), (int, float)) and meta["duration"] > 0:
                return float(meta["duration"])
        except Exception:
            pass
    try:
        res = subprocess.run(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=noprint_wrappers=1:nokey=1",
                str(mp4_path),
            ],
            capture_output=True,
            text=True,
            timeout=5,
        )
        if res.returncode == 0 and res.stdout.strip():
            return float(res.stdout.strip())
    except Exception:
        pass
    return None


def extract_html_title(html_path: Path) -> Optional[str]:
    if not html_path.is_file():
        return None
    try:
        head = html_path.read_text(encoding="utf-8", errors="ignore")[:8192]
        m = re.search(r"<title[^>]*>(.*?)</title>", head, re.IGNORECASE | re.DOTALL)
        if m:
            cleaned = re.sub(r"\s+", " ", html.unescape(m.group(1))).strip()
            return cleaned or None
    except OSError:
        return None
    return None


def extract_prezi_duration(html_path: Path) -> Optional[float]:
    if not html_path.is_file():
        return None
    try:
        text = html_path.read_text(encoding="utf-8", errors="ignore")
        m = re.search(r'"D"\s*:\s*([0-9]+(?:\.[0-9]+)?)', text)
        if m:
            return float(m.group(1))
        m2 = re.search(r"duration\s*:\s*([0-9]+(?:\.[0-9]+)?)", text)
        if m2:
            return float(m2.group(1))
    except OSError:
        return None
    return None


def build_hub_font_css(out_html: Path, embed_fonts: bool) -> str:
    """Build offline @font-face CSS via common.font_face_css (relative or embedded woff2)."""
    if embed_fonts:
        full_css = font_face_css(embed_base64=True)
        # Keep lean web UI fonts (Baloo, Readex, JBMono); drop heavy print TTFs (~1.8 MB b64)
        lines = [
            ln
            for ln in full_css.splitlines()
            if "'Scheherazade'" not in ln and "'Sch'" not in ln and "'SchB'" not in ln
        ]
        return "\n  ".join(lines)
    try:
        rel_fonts = rel_posix(FONTS_DIR, out_html.parent)
    except ValueError:
        return build_hub_font_css(out_html, embed_fonts=True)
    return "\n  ".join(font_face_css(rel_prefix=rel_fonts, embed_base64=False).splitlines())


# --------------------------------------------------------------------------- Auto-Discovery
def _scan_files(base_dir: Path, out_html: Path) -> list[Path]:
    """Scan base_dir up to depth 2 (covering base_dir and base_dir/out) cleanly."""
    found: list[Path] = []
    out_resolved = out_html.resolve()

    def walk(cur: Path, depth: int) -> None:
        if depth > 2:
            return
        try:
            entries = sorted(cur.iterdir(), key=lambda p: p.name.lower())
        except OSError:
            return
        for entry in entries:
            if entry.name.startswith("."):
                continue
            if entry.is_dir():
                if entry.name in EXCLUDED_DIRS:
                    continue
                walk(entry, depth + 1)
            elif entry.is_file():
                if entry.resolve() == out_resolved:
                    continue
                found.append(entry)

    walk(base_dir.resolve(), 0)
    return found


def _classify_pdf(path: Path, is_rtl: bool) -> dict[str, Any]:
    name = path.stem.lower()
    if any(k in name for k in ("summary", "mulakhas", "recap", "resume")):
        return {
            "order": 10,
            "color": "teal",
            "icon": "summary",
            "tag": "ملخّص بصري" if is_rtl else "Visual Summary",
            "title": "ملخّص الصفحة الواحدة" if is_rtl else "1-Page Visual Summary",
            "description": (
                "خلاصة الدرس كاملة في صفحة A4 ملونة للمراجعة السريعة قبل الاختبار."
                if is_rtl
                else "Complete single-page A4 visual summary for quick review before practice."
            ),
        }
    if any(k in name for k in ("diag", "exam", "test", "quiz", "eval")):
        return {
            "order": 20,
            "color": "blue",
            "icon": "exam",
            "tag": "اختبار للطباعة" if is_rtl else "Diagnostic Exam",
            "title": "الاختبار التشخيصي (مع مربّعَي المساعدة)" if is_rtl else "Diagnostic Exam (with help boxes)",
            "description": (
                "أوراق اختبار مطبوعة، بجانب كل سؤال مربّعان لتسجيل المساعدة، مع دليل وليّ الأمر ومفتاح التصحيح."
                if is_rtl
                else "Print-ready diagnostic exam with two help boxes beside each question, a parent guide and the answer key."
            ),
        }
    if any(k in name for k in ("correction", "marking", "report", "grade", "diag-report")):
        return {
            "order": 30,
            "color": "crimson",
            "icon": "marking",
            "tag": "تقرير التصحيح" if is_rtl else "Marking Report",
            "title": "تقرير التصحيح: دون مساعدة وبمساعدة" if is_rtl else "Marking Report: Alone and With Help",
            "description": (
                "لكل مهارة: النقاط دون مساعدة والنقاط بمساعدة كلٌّ على حدة، وخطة الجولة القادمة."
                if is_rtl
                else "Skill by skill: points earned alone and points with help, kept apart, plus the next-round plan."
            ),
        }
    if any(k in name for k in ("cheatsheet", "guide", "parent", "quickstart")):
        return {
            "order": 15,
            "color": "amber",
            "icon": "guide",
            "tag": "دليل سريع A4" if is_rtl else "Quick-Start A4",
            "title": "دليل ولي الأمر السريع" if is_rtl else "Parent Quick-Start Guide",
            "description": (
                "مرجع عملي في صفحة واحدة: الخطوات الأربع، تسجيل المساعدة، وأوامر جاهزة للنسخ."
                if is_rtl
                else "One-page printable cheat sheet with the 4-step loop, how to record help, and starter prompts."
            ),
        }
    pretty = path.stem.replace("-", " ").replace("_", " ").strip().title()
    return {
        "order": 50,
        "color": "plum",
        "icon": "doc",
        "tag": "ملف PDF" if is_rtl else "Printable PDF",
        "title": pretty,
        "description": "وثيقة جاهزة للمعاينة والطباعة على ورق A4." if is_rtl else "Print-ready A4 PDF document.",
    }


def _round_num(v: float) -> Any:
    v = round(float(v), 2)
    return int(v) if v.is_integer() else v


def _read_json_safe(path: Path) -> Optional[dict[str, Any]]:
    try:
        obj = json.loads(path.read_text(encoding="utf-8"))
        return obj if isinstance(obj, dict) else None
    except Exception:
        return None


def _default_prompts(is_rtl: bool, subject_hint: str, round_num: int) -> list[dict[str, str]]:
    next_r = round_num + 1
    if is_rtl:
        subj = subject_hint or "هذه المادة"
        return [
            {
                "tag": "الخطوة 3 · التصحيح",
                "title": f"صحّح إجابات طفلي وابنِ الجولة {next_r}",
                "text": (
                    f"رفعت صور إجابات طفلي على الاختبار التشخيصي لـ({subj}) في مجلد answers/round-{round_num}/ "
                    f"(مربّعا المساعدة: «قُرِئَ لَهُ السُّؤال» و«أَجابَ شَفَهِيًّا»؛ مربّعان فارغان = دون مساعدة). صحّح كل سؤال وسجّل المساعدة منفصلةً عن النقاط، "
                    f"وأصدر تقرير التصحيح PDF عبر tools/mark_exam.py مع --events-out، ثم حدّد أهم 3 فجوات فقط للجولة {next_r}."
                ),
            },
            {
                "tag": f"الخطوة 4 · الجولة {next_r} المركّزة",
                "title": f"أعدّ حزمة المعالجة المخصّصة (الجولة {next_r})",
                "text": (
                    f"بناءً على الفجوات المحدّدة في تقرير الجولة {round_num} فقط، لا تُعد شرح ما يجيب عنه طفلي دون مساعدة! "
                    f"أعدّ حزمة الجولة {next_r} المركّزة: فيديو شرح قصير (3 دقائق)، تطبيق ألعاب مخصّص للفجوات، "
                    f"واختبار تشخيصي قصير جديد، ثم حدّث صفحة المركز عبر tools/build_hub.py."
                ),
            },
            {
                "tag": "مادة جديدة · الجولة 1",
                "title": "ابدأ حزمة جديدة لمادة أخرى",
                "text": (
                    "وضعت صور صفحات الكتاب المدرسي والامتحانات السابقة في subjects/<subject>/sources/. "
                    "استعمل مهارة mastery-tutor لبناء خريطة المهارات وحزمة الجولة 1 كاملة "
                    "(ملخّص A4 + فيديو Prezi + تطبيق تفاعلي + اختبار تشخيصي + صفحة المركز index.html)."
                ),
            },
        ]
    subj = subject_hint or "this subject"
    return [
        {
            "tag": "Step 3 · Marking",
            "title": f"Mark completed exam & diagnose Round {round_num}",
            "text": (
                f"I placed photos of my child's completed Round {round_num} diagnostic for {subj} in "
                f"answers/round-{round_num}/ (help boxes: question read aloud / answered orally; both empty = alone). "
                f"Mark every item with the help kept apart from the points, generate the PDF via tools/mark_exam.py --events-out, "
                f"and pick the top 3 gaps for Round {next_r}."
            ),
        },
        {
            "tag": f"Step 4 · Focused Round {next_r}",
            "title": f"Build targeted Round {next_r} remediation pack",
            "text": (
                f"Skip every skill answered alone. Build a focused Round {next_r} pack for the top gaps only: "
                f"a short 3-minute explainer video, a targeted interactive mini-game, a fresh diagnostic quiz, "
                f"and rebuild the One-Page Study Hub with tools/build_hub.py."
            ),
        },
        {
            "tag": "New Subject · Round 1",
            "title": "Start a new subject from textbook scans",
            "text": (
                "I dropped textbook pages and past exam photos into subjects/<subject>/sources/. "
                "Use mastery-tutor to build the Skill Map and complete Round 1 pack "
                "(1-page summary PDF, Prezi explainer video, offline study app, diagnostic exam, and index.html hub)."
            ),
        },
    ]


def auto_discover_spec(base_dir: Path, out_html: Path, cli_dir: Optional[str] = None) -> dict[str, Any]:
    """Scan a subject/output directory and synthesize a complete study_hub spec."""
    files = _scan_files(base_dir, out_html)

    # Peek at sibling JSON plans for rich metadata (title, dir, theme, round, score)
    meta_title: Optional[str] = None
    meta_subtitle: Optional[str] = None
    meta_subject: Optional[str] = None
    meta_grade: Optional[str] = None
    meta_round: int = 1
    meta_dir: Optional[str] = None
    meta_theme: str = "storybook"
    score_obj: Optional[dict[str, Any]] = None
    gaps_count: int = 0
    mastered_count: int = 0
    items_total: int = 0
    next_round_plan: Optional[str] = None

    json_files = [f for f in files if f.suffix.lower() == ".json"]
    for jf in json_files:
        jdata = _read_json_safe(jf)
        if not jdata:
            continue
        k = str(jdata.get("kind") or "").lower()
        if jdata.get("dir") in ("rtl", "ltr") and not meta_dir:
            meta_dir = jdata["dir"]
        if jdata.get("theme") in ("storybook", "dark_tech"):
            meta_theme = jdata["theme"]
        if k == "video_plan":
            if jdata.get("title") and not meta_title:
                meta_title = str(jdata["title"])
            if jdata.get("hud_badge") and not meta_grade:
                meta_grade = str(jdata["hud_badge"])
        elif k == "study_app":
            if jdata.get("title") and not meta_title:
                meta_title = str(jdata["title"])
            if jdata.get("subtitle") and not meta_subtitle:
                meta_subtitle = str(jdata["subtitle"])
            if jdata.get("subject") and not meta_subject:
                meta_subject = str(jdata["subject"])
            if jdata.get("grade") and not meta_grade:
                meta_grade = str(jdata["grade"])
        elif k == "summary":
            if jdata.get("title") and not meta_title:
                meta_title = str(jdata["title"]).lstrip("📌 ").strip()
            if jdata.get("subtitle") and not meta_subtitle:
                meta_subtitle = str(jdata["subtitle"])
        elif k == "marking":
            if isinstance(jdata.get("round"), int):
                meta_round = jdata["round"]
            items = jdata.get("items") or []
            if isinstance(items, list) and items:
                sp = _score_split(items)
                max_sum = sp["max"]
                if max_sum > 0:
                    # Points earned alone, never mixed with points after help (plan 4.5).
                    shown = sp["alone"] if sp["recorded"] else sp["got"]
                    pct = int(round((shown / max_sum) * 100))
                    items_total = sum(1 for it in items if isinstance(it, dict))
                    mastered_count = sum(
                        1
                        for it in items
                        if isinstance(it, dict)
                        and _item_split(it)["support"] == "none"
                        and _item_split(it)["got"] >= _item_split(it)["max"] * 0.99
                    )
                    score_obj = {
                        "got": _round_num(shown),
                        "max": _round_num(max_sum),
                        "percent": pct,
                        "help": _round_num(sp["help"]) if sp["recorded"] else None,
                        "alone": bool(sp["recorded"]),
                    }
            gaps = jdata.get("gaps") or []
            if isinstance(gaps, list):
                gaps_count = len(gaps)
            nr = jdata.get("next_round")
            if isinstance(nr, dict) and nr.get("plan"):
                next_round_plan = str(nr["plan"])

    direction = (cli_dir or meta_dir or "rtl").lower()
    is_rtl = direction != "ltr"

    # Categorize deliverables
    mp4s = [f for f in files if f.suffix.lower() == ".mp4"]
    posters = [
        f
        for f in files
        if f.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp")
        and any(k in f.stem.lower() for k in ("contact", "poster", "thumb", "cover"))
    ]
    prezi_htmls = [
        f
        for f in files
        if f.suffix.lower() == ".html"
        and (f.name.lower().startswith("film") or "prezi" in f.name.lower())
    ]
    # the film's storyboard page (`slk.py storyboard`): a link beside the film, never the film itself
    storyboard_htmls = sorted(f for f in files if f.suffix.lower() == ".html" and f.name.lower().startswith("storyboard"))
    app_htmls = [
        f
        for f in files
        if f.suffix.lower() == ".html"
        and "app" in f.name.lower()
        and f not in prezi_htmls
    ]
    pdf_files = [f for f in files if f.suffix.lower() == ".pdf"]

    # Pick primary MP4 (prefer files in out/ or largest)
    mp4s.sort(key=lambda p: (0 if "out" in p.parts else 1, -p.stat().st_size))
    prezi_htmls.sort(key=lambda p: (0 if "out" in p.parts else 1, p.name.lower()))
    app_htmls.sort(key=lambda p: (0 if "out" in p.parts else 1, p.name.lower()))

    hero_video: Optional[dict[str, Any]] = None
    if mp4s:
        vid = mp4s[0]
        # Prefer *-contact.jpg matching stem, else final-contact.jpg, else any poster
        poster_path: Optional[Path] = None
        contact_path: Optional[Path] = None
        for p in posters:
            if p.stem.lower() == f"{vid.stem.lower()}-contact":
                contact_path = p
            elif "final-contact" in p.stem.lower():
                poster_path = poster_path or p
                contact_path = contact_path or p
        if not poster_path and posters:
            poster_path = posters[0]
        if not contact_path:
            contact_path = poster_path
        hero_video = {
            "kind": "mp4",
            "src": rel_posix(vid, out_html.parent),
            "title": (
                "فيديو الشرح البصري الكامل" if is_rtl else "Visual Explainer Video"
            ),
            "subtitle": (
                "شاهد الشرح مع طفلك قبل التطبيق التفاعلي والاختبار التشخيصي."
                if is_rtl
                else "Watch together before playing the interactive study app and diagnostic exam."
            ),
        }
        if poster_path:
            hero_video["poster"] = rel_posix(poster_path, out_html.parent)
        if contact_path:
            hero_video["contact_sheet"] = rel_posix(contact_path, out_html.parent)
        if prezi_htmls:
            hero_video["prezi_src"] = rel_posix(prezi_htmls[0], out_html.parent)
    elif prezi_htmls:
        prezi = prezi_htmls[0]
        ptitle = extract_html_title(prezi)
        hero_video = {
            "kind": "prezi",
            "storyboard_src": rel_posix(storyboard_htmls[0], out_html.parent) if storyboard_htmls else "",
            "src": rel_posix(prezi, out_html.parent),
            "title": ptitle or ("فيديو الشرح التفاعلي (Prezi)" if is_rtl else "Interactive Prezi Explainer"),
            "subtitle": (
                "معاينة حيّة متزامنة لكاميرا Prezi — اضغط للتشغيل المباشر أو افتحه بملء الشاشة."
                if is_rtl
                else "Live deterministic Prezi-canvas preview — play inline or open fullscreen."
            ),
        }

    study_app: Optional[dict[str, Any]] = None
    if app_htmls:
        app_f = app_htmls[0]
        atitle = extract_html_title(app_f)
        study_app = {
            "src": rel_posix(app_f, out_html.parent),
            "title": atitle or ("تطبيق المراجعة التفاعلي" if is_rtl else "Offline Interactive Study App"),
            "subtitle": (
                "ملف HTML واحد يعمل بدون إنترنت على الهاتف أو اللوحة أو الحاسوب: تصنيف بطاقات، خط زمني، بطاقات قلب 3D، ومسابقة أبطال."
                if is_rtl
                else "Single-file offline HTML5 study game for phone, tablet, or laptop: Sort, Timeline, 3D Flashcards & Quiz Arena."
            ),
            "badges": (
                ["تصنيف البطاقات", "الخط الزمني", "بطاقات القلب 3D", "مسابقة الأبطال"]
                if is_rtl
                else ["Sort Cards", "Timeline Builder", "3D Flashcards", "Quiz Arena"]
            ),
        }

    pdfs: list[dict[str, Any]] = []
    for pf in pdf_files:
        cls = _classify_pdf(pf, is_rtl)
        pdfs.append(
            {
                "src": rel_posix(pf, out_html.parent),
                "title": cls["title"],
                "description": cls["description"],
                "tag": cls["tag"],
                "color": cls["color"],
                "icon": cls["icon"],
                "_order": cls["order"],
            }
        )
    pdfs.sort(key=lambda d: (d.get("_order", 50), d["src"]))
    for d in pdfs:
        d.pop("_order", None)

    # Determine active step in the 4-step mastery loop
    loop_step = 1
    if hero_video or study_app or pdfs:
        loop_step = 2
    if score_obj or any("correction" in p["src"].lower() or "marking" in p["src"].lower() for p in pdfs):
        loop_step = 3
        # Mastery wording: no percentage threshold. Step 4 (secure, then retained)
        # only when every item was answered alone and no gap is left.
        if score_obj and gaps_count == 0 and items_total and mastered_count == items_total:
            loop_step = 4

    folder_pretty = base_dir.resolve().name.replace("-", " ").replace("_", " ").strip().title()
    default_title = meta_title or (f"مركز المراجعة — {folder_pretty}" if is_rtl else f"Study Hub — {folder_pretty}")
    default_subtitle = meta_subtitle or (
        "صفحة واحدة تجمع كل موارد الجولة: الفيديو البصري، التطبيق التفاعلي، والملفات الجاهزة للطباعة."
        if is_rtl
        else "One clean offline page for this study round: explainer video, interactive app, and print-ready A4 PDFs."
    )

    if score_obj and not score_obj.get("label"):
        alone = score_obj.pop("alone", False)
        helped = score_obj.pop("help", None)
        if alone:
            score_obj["label"] = (
                f"الجولة {meta_round} · دون مساعدة" if is_rtl else f"Round {meta_round} · Alone"
            )
        else:
            score_obj["label"] = (
                f"نتيجة الجولة {meta_round}" if is_rtl else f"Round {meta_round} Score"
            )
        if helped:
            score_obj["sublabel"] = f"بمساعدة: +{helped}" if is_rtl else f"With help: +{helped}"
        elif gaps_count:
            score_obj["sublabel"] = (
                f"{gaps_count} فجوات للجولة {meta_round + 1}"
                if is_rtl
                else f"{gaps_count} gaps for Round {meta_round + 1}"
            )
        elif mastered_count:
            score_obj["sublabel"] = (
                f"{mastered_count} أسئلة دون مساعدة"
                if is_rtl
                else f"{mastered_count} items answered alone"
            )

    spec: dict[str, Any] = {
        "kind": "study_hub",
        "title": default_title,
        "subtitle": default_subtitle,
        "subject": meta_subject or "",
        "grade": meta_grade or "",
        "round": meta_round,
        "loop_step": loop_step,
        "theme": meta_theme,
        "dir": direction,
        "lang": "ar" if is_rtl else "en",
        "digits": "western",
        "score": score_obj,
        "next_round_note": next_round_plan,
        "hero_video": hero_video,
        "study_app": study_app,
        "pdfs": pdfs,
        "related_links": [],
        "prompts": _default_prompts(is_rtl, meta_subject or default_title, meta_round),
    }
    return spec


# --------------------------------------------------------------------------- Metadata Enrichment
def _resolve_relative_to_spec(src: str, spec_dir: Path, out_dir: Path) -> tuple[str, Optional[Path]]:
    """Convert a configured path into a clean relative POSIX path from out_dir + resolved Path."""
    if not src:
        return "", None
    low = src.lower().strip()
    if low.startswith(("http://", "https://", "data:", "#")):
        return src, None
    p = Path(src)
    cand: Optional[Path] = None
    if p.is_absolute():
        cand = p if p.exists() else None
    else:
        for root in (out_dir, spec_dir, spec_dir / "out", REPO_ROOT):
            c = (root / p).resolve()
            if c.exists():
                cand = c
                break
    if cand is not None:
        return rel_posix(cand, out_dir), cand
    # Keep normalized POSIX relative string if file doesn't exist yet
    return src.replace("\\", "/"), None


def enrich_spec(spec: dict[str, Any], spec_dir: Path, out_html: Path) -> dict[str, Any]:
    """Normalize paths to relative POSIX, auto-fill sizes/page counts/durations, enforce digits."""
    digits_mode = str(spec.get("digits") or "western").lower()
    is_rtl = str(spec.get("dir") or "rtl").lower() != "ltr"
    out_dir = out_html.parent.resolve()

    # Hero video enrichment
    hv = spec.get("hero_video")
    if isinstance(hv, dict) and hv.get("src"):
        rel_src, abs_p = _resolve_relative_to_spec(str(hv["src"]), spec_dir, out_dir)
        hv["src"] = rel_src
        if not hv.get("kind"):
            hv["kind"] = "mp4" if rel_src.lower().endswith(".mp4") else "prezi"
        if abs_p and abs_p.is_file():
            hv.setdefault("size", format_size(abs_p.stat().st_size))
            if not hv.get("duration"):
                dur = (
                    detect_mp4_duration(abs_p)
                    if hv["kind"] == "mp4"
                    else extract_prezi_duration(abs_p)
                )
                if dur:
                    hv["duration"] = format_duration(dur)
        if hv.get("poster"):
            hv["poster"], _ = _resolve_relative_to_spec(str(hv["poster"]), spec_dir, out_dir)
        if hv.get("contact_sheet"):
            hv["contact_sheet"], _ = _resolve_relative_to_spec(str(hv["contact_sheet"]), spec_dir, out_dir)
        if hv.get("prezi_src"):
            hv["prezi_src"], _ = _resolve_relative_to_spec(str(hv["prezi_src"]), spec_dir, out_dir)

    # Study app enrichment
    app = spec.get("study_app")
    if isinstance(app, dict) and app.get("src"):
        rel_src, abs_p = _resolve_relative_to_spec(str(app["src"]), spec_dir, out_dir)
        app["src"] = rel_src
        if abs_p and abs_p.is_file():
            app.setdefault("size", format_size(abs_p.stat().st_size))
            if not app.get("title"):
                app["title"] = extract_html_title(abs_p) or (
                    "تطبيق المراجعة التفاعلي" if is_rtl else "Interactive Study App"
                )

    # PDFs enrichment
    enriched_pdfs: list[dict[str, Any]] = []
    for item in spec.get("pdfs") or []:
        if isinstance(item, str):
            item = {"src": item}
        if not isinstance(item, dict) or not item.get("src"):
            continue
        rel_src, abs_p = _resolve_relative_to_spec(str(item["src"]), spec_dir, out_dir)
        item["src"] = rel_src
        fallback_cls = _classify_pdf(abs_p or Path(rel_src), is_rtl)
        item.setdefault("title", fallback_cls["title"])
        item.setdefault("description", fallback_cls["description"])
        item.setdefault("tag", fallback_cls["tag"])
        item.setdefault("color", fallback_cls["color"])
        item.setdefault("icon", fallback_cls["icon"])
        if abs_p and abs_p.is_file():
            item.setdefault("size", format_size(abs_p.stat().st_size))
            if item.get("pages") is None:
                pg = detect_pdf_pages(abs_p)
                if pg is not None:
                    item["pages"] = pg
        enriched_pdfs.append(item)
    spec["pdfs"] = enriched_pdfs

    # Related links enrichment
    rel_links: list[dict[str, Any]] = []
    for lk in spec.get("related_links") or spec.get("links") or []:
        if not isinstance(lk, dict):
            continue
        href = lk.get("href") or lk.get("src") or ""
        if href:
            rel_href, _ = _resolve_relative_to_spec(str(href), spec_dir, out_dir)
            lk = dict(lk)
            lk["href"] = rel_href
            rel_links.append(lk)
    spec["related_links"] = rel_links

    # Prompts default if omitted
    if not spec.get("prompts"):
        spec["prompts"] = _default_prompts(
            is_rtl,
            str(spec.get("subject") or spec.get("title") or ""),
            int(spec.get("round") or 1),
        )

    # Normalize digits across all visible strings (preserve URLs/keys)
    def _norm(obj: Any, parent_key: str = "") -> Any:
        skip = {"src", "href", "poster", "contact_sheet", "prezi_src", "color", "theme", "dir", "lang", "digits", "kind", "icon"}
        if isinstance(obj, str):
            if parent_key in skip:
                return obj
            return normalize_digits(obj, mode=digits_mode)
        if isinstance(obj, list):
            return [_norm(x, parent_key) for x in obj]
        if isinstance(obj, dict):
            return {k: _norm(v, k) for k, v in obj.items()}
        return obj

    return _norm(spec)


# --------------------------------------------------------------------------- "Tonight" panel
# Built from evidence.jsonl (in the folder or its parent subject folder) and the skills listed in the folder's
# exam.json / app.json. Shown words stay plain: no tool or data words on screen (contract C9).

TONIGHT_MAX = 3

TONIGHT_TEXT = {
    "ar": {
        "title": "اللَّيْلَة: 10 دَقائِق",
        "lead": "بِهذا التَّرْتيب، سُؤالٌ جَديدٌ أَوْ سُؤالانِ لِكُلِّ مَهارَة:",
        "none_due": "لا شَيْءَ مُسْتَعْجِلٌ اللَّيْلَة: قِراءَةُ بِطاقَةِ المُلَخَّصِ مَرَّةً تَكْفي.",
        "secure": "تُنْجَزُ دونَ مُساعَدَة:",
        "retained": "راسِخَة",
        "recall": "كِتابَةُ الجَوابِ مِنَ الذّاكِرَة، دونَ كَلِماتٍ مُساعِدَة، ثُمَّ المُقارَنَةُ بِالبِطاقَة.",
        "reading": "قِراءَةُ التَّعْليمَةِ أَوَّلًا (ما المَطْلوب: أُحيطُ، أَرْبِطُ، أَكْتُبُ؟)، ثُمَّ التَّنْفيذ.",
        "writing": "نَسْخُ الجَوابِ مَرَّةً، ثُمَّ كِتابَتُهُ دونَ نَموذَج.",
        "concept": "إِعادَةُ قِراءَةِ بِطاقَةِ المُلَخَّص، ثُمَّ تَصْنيفُ أَمْثِلَةٍ جَديدَة.",
        "format": "سُؤالٌ جَديدٌ بِشَكْلٍ آخَر (كِتابَةٌ بَدَلَ اخْتِيار)، دونَ مُساعَدَة.",
        "check": "مُراجَعَةٌ قَصيرَة: سُؤالٌ جَديدٌ واحِدٌ دونَ مُساعَدَة.",
        "new": "أَوَّلُ مُحاوَلَة: سُؤالانِ جَديدانِ دونَ مُساعَدَة.",
    },
    "en": {
        "title": "Tonight: 10 minutes",
        "lead": "In this order, one or two fresh questions per skill:",
        "none_due": "Nothing is due tonight: one read of the summary card is enough.",
        "secure": "Already alone:",
        "retained": "kept a week",
        "recall": "Write the answer from memory, with no word list, then compare with the card.",
        "reading": "Read the instruction first (what to do: circle, link, write?), then do it.",
        "writing": "Copy the answer once, then write it alone without the model.",
        "concept": "Re-read the summary card, then sort fresh examples.",
        "format": "One fresh question in another format (writing instead of choosing), alone.",
        "check": "Quick check: one fresh question, alone.",
        "new": "First try: two fresh questions, alone.",
    },
}


def _evidence_mod():
    import slk_evidence  # type: ignore  # tools/ is on sys.path

    return slk_evidence


def find_evidence_file(folder: Path) -> Optional[Path]:
    """evidence.jsonl in the folder, else in its parent subject folder."""
    for d in (folder, folder.parent):
        p = d / "evidence.jsonl"
        if p.is_file():
            return p
    return None


def tonight_data(folder: Path, now: Any = None, lang: str = "ar") -> Optional[dict[str, Any]]:
    """What to practise tonight, or None when there is nothing to show (no log, no skills, no marks)."""
    ev_path = find_evidence_file(folder)
    if ev_path is None:
        return None
    skills: dict[str, str] = {}
    lessons: set[str] = set()
    exam_date: Optional[str] = None
    for jf in sorted(folder.glob("*.json")):
        d = _read_json_safe(jf)
        if not d:
            continue
        kind = str(d.get("kind") or "").lower()
        if kind in ("exam", "study_app", "app", "marking"):
            for sk in d.get("skills") or []:
                if (
                    isinstance(sk, dict)
                    and isinstance(sk.get("id"), str)
                    and sk["id"] not in skills
                    and not ({"got", "score", "max"} & set(sk))
                ):
                    skills[sk["id"]] = str(sk.get("name") or sk["id"])
        if isinstance(d.get("lesson"), str) and d["lesson"].strip():
            lessons.add(d["lesson"].strip())
        elif kind == "marking" and isinstance(d.get("subject"), str) and d["subject"].strip():
            lessons.add(d["subject"].strip())
    if not skills:
        return None
    for d_dir in (folder, folder.parent):
        sp = d_dir / "scope.json"
        sd = _read_json_safe(sp) if sp.is_file() else None
        if sd and isinstance(sd.get("exam_date"), str):
            exam_date = sd["exam_date"]
            break

    E = _evidence_mod()
    events = E.read_jsonl(str(ev_path))
    if lessons:
        events = [e for e in events if e.get("lesson") in lessons]
    now_ms = E.parse_time(now) if now is not None else None
    if now_ms is None:
        import time as _time

        now_ms = int(_time.time() * 1000)
    st = E.status(events, list(skills), now_ms, {"exam_date": exam_date} if exam_date else {})
    if all(v["state"] == "new" for v in st.values()):
        return None

    T = TONIGHT_TEXT["ar" if lang.startswith("ar") else "en"]
    # Order of plan 4.6 rule 5 and contract section 6: due checks, then open gaps, then at most one new skill.
    todo: list[dict[str, str]] = []
    for sid, v in st.items():
        if v["state"] in ("secure", "retained") and v.get("next_due"):
            due = E.parse_time(v["next_due"])
            if due is not None and due <= now_ms:
                todo.append({"id": sid, "name": skills[sid], "what": "check", "line": T["check"]})
    for sid, v in st.items():
        if v["state"] == "gap":
            key = v["barrier"] if v["barrier"] in ("recall", "reading", "writing", "concept") else "format"
            todo.append({"id": sid, "name": skills[sid], "what": key, "line": T[key]})
    if len(todo) < TONIGHT_MAX:
        for sid, v in st.items():
            if v["state"] == "new":
                todo.append({"id": sid, "name": skills[sid], "what": "new", "line": T["new"]})
                break
    todo = todo[:TONIGHT_MAX]
    picked = {t["id"] for t in todo}
    secure = [
        {"id": sid, "name": skills[sid], "retained": v["state"] == "retained"}
        for sid, v in st.items()
        if v["state"] in ("secure", "retained") and sid not in picked
    ]
    return {"title": T["title"], "lead": T["lead"], "none_due": T["none_due"], "secure_label": T["secure"],
            "retained_label": T["retained"], "practise": todo, "secure": secure}


def render_tonight_html(tn: Optional[dict[str, Any]]) -> str:
    if not tn:
        return ""
    rows = "".join(
        f'<li class="tn-item tn-{esc(t["what"])}"><span class="tn-num mono">{i}</span>'
        f'<div><div class="tn-skill">{esc(t["name"])}</div><div class="tn-line">{esc(t["line"])}</div></div></li>'
        for i, t in enumerate(tn.get("practise") or [], start=1)
    )
    body = (
        f'<p class="tn-lead">{esc(tn["lead"])}</p><ol class="tn-list">{rows}</ol>'
        if rows
        else f'<p class="tn-lead">{esc(tn["none_due"])}</p>'
    )
    sec = tn.get("secure") or []
    sec_html = ""
    if sec:
        chips = "".join(
            f'<span class="tn-chip">{esc(s["name"])}'
            + (f' <small>· {esc(tn["retained_label"])}</small>' if s.get("retained") else "")
            + "</span>"
            for s in sec
        )
        sec_html = f'<div class="tn-secure"><span class="tn-secure-lbl">{esc(tn["secure_label"])}</span>{chips}</div>'
    return f"""
    <section class="section-card tonight-card" id="tonight">
      <h2 class="section-title">{svg_icon("clock", 22)} {esc(tn["title"])}</h2>
      {body}
      {sec_html}
    </section>"""


# --------------------------------------------------------------------------- Inline SVG Icons
def svg_icon(name: str, size: int = 24) -> str:
    s = f'width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"'
    icons = {
        "play": f'<svg {s}><polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none"/></svg>',
        "stop": f'<svg {s}><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/></svg>',
        "expand": f'<svg {s}><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>',
        "download": f'<svg {s}><path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
        "eye": f'<svg {s}><path d="M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>',
        "printer": f'<svg {s}><path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/></svg>',
        "copy": f'<svg {s}><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
        "check": f'<svg {s}><polyline points="20 6 9 17 4 12"/></svg>',
        "gamepad": f'<svg {s}><rect x="2" y="6" width="20" height="12" rx="5"/><path d="M6 12h4M8 10v4"/><circle cx="15.5" cy="11" r="1" fill="currentColor"/><circle cx="17.5" cy="13" r="1" fill="currentColor"/></svg>',
        "film": f'<svg {s}><rect x="2" y="4" width="20" height="16" rx="3"/><path d="M7 4v16M17 4v16M2 12h20M2 8h5M2 16h5M17 8h5M17 16h5"/></svg>',
        "grid": f'<svg {s}><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
        "spark": f'<svg {s}><path d="M12 2l2.2 6.6L21 11l-6.8 2.4L12 20l-2.2-6.6L3 11l6.8-2.4L12 2z"/></svg>',
        "sun": f'<svg {s}><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"/></svg>',
        "moon": f'<svg {s}><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>',
        "external": f'<svg {s}><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/></svg>',
        "close": f'<svg {s}><path d="M18 6 6 18M6 6l12 12"/></svg>',
        "refresh": f'<svg {s}><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/></svg>',
        "summary": f'<svg {s}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M8 13h8M8 17h5M8 9h2"/></svg>',
        "exam": f'<svg {s}><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/><path d="m9 14 2 2 4-4"/></svg>',
        "marking": f'<svg {s}><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
        "guide": f'<svg {s}><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>',
        "doc": f'<svg {s}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
        "clock": f'<svg {s}><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
        "compass": f'<svg {s}><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
    }
    return icons.get(name, icons["doc"])


# --------------------------------------------------------------------------- HTML Renderer
def render_hub_html(spec: dict[str, Any], out_html: Path, embed_fonts: bool = False) -> str:
    direction = str(spec.get("dir") or "rtl").lower()
    is_rtl = direction != "ltr"
    lang = str(spec.get("lang") or ("ar" if is_rtl else "en"))
    theme = str(spec.get("theme") or "storybook").lower()
    if theme not in ("storybook", "dark_tech"):
        theme = "storybook"

    title = str(spec.get("title") or ("مركز حلقة الإتقان" if is_rtl else "Study Loop Hub"))
    subtitle = str(spec.get("subtitle") or "")
    subject = str(spec.get("subject") or "")
    grade = str(spec.get("grade") or "")
    round_num = spec.get("round")
    loop_step = int(spec.get("loop_step") or 2)
    score = spec.get("score") if isinstance(spec.get("score"), dict) else None
    next_round_note = str(spec.get("next_round_note") or "")
    hv = spec.get("hero_video") if isinstance(spec.get("hero_video"), dict) else None
    app = spec.get("study_app") if isinstance(spec.get("study_app"), dict) else None
    pdfs = spec.get("pdfs") or []
    related_links = spec.get("related_links") or []
    prompts = spec.get("prompts") or []

    # Localized UI strings
    if is_rtl:
        L = {
            "brand": "Study Loop Kit · حلقة الإتقان",
            "theme_to_dark": "الوضع الليلي",
            "theme_to_light": "وضع الحكاية",
            "round_pill": f"الجولة {round_num}" if round_num else "",
            "offline_pill": "يعمل بدون إنترنت",
            "steps": [
                ("1", "المصادر", "الكتاب والامتحانات"),
                ("2", "الشرح والتشخيص", "فيديو + لعبة + اختبار"),
                ("3", "التصحيح", "دون مساعدة / بمساعدة"),
                ("4", "ثابتة ثم راسخة", "دون مساعدة، وبعد أسبوع"),
            ],
            "video_eyebrow": "الفيديو البصري",
            "prezi_eyebrow": "معاينة Prezi التفاعلية",
            "download_mp4": "تحميل الفيديو MP4",
            "contact_sheet": "عرض لوحة اللقطات",
            "open_prezi": "فتح نسخة Prezi",
            "play_preview": "تشغيل المعاينة المباشرة",
            "stop_preview": "إيقاف المعاينة",
            "restart_preview": "إعادة من البداية",
            "open_fullscreen": "فتح بملء الشاشة",
            "prezi_hint": "كاميرا Prezi تفاعلية بدقة 1920x1080 تعمل مباشرة في المتصفح بدون خادم",
            "app_eyebrow": "التطبيق التفاعلي (HTML5 بدون إنترنت)",
            "launch_app_modal": "ابدأ اللعب الآن",
            "open_new_tab": "فتح في نافذة جديدة",
            "pdfs_eyebrow": "مكتبة الأوراق الجاهزة للطباعة (A4)",
            "pdfs_title": "الملخّص، الاختبار، والتقارير المطبوعة",
            "preview_pdf": "معاينة سريعة",
            "open_print_pdf": "فتح / طباعة PDF",
            "page_one": "1 صفحة",
            "pages_n": "{} صفحات",
            "pages_many": "{} صفحة",
            "related_eyebrow": "مثال حي جاهز للاستكشاف",
            "related_title": "انتقل مباشرة إلى التطبيق العملي",
            "open_hub": "افتح الصفحة الآن",
            "prompts_eyebrow": "أوامر ذكية جاهزة للنسخ بضغطة واحدة",
            "prompts_title": "الخطوة التالية مع المساعد الذكي",
            "copy_btn": "نسخ الأمر",
            "copied_btn": "تم النسخ ✓",
            "toast_copied": "تم نسخ الأمر إلى الحافظة ✓",
            "modal_open": "فتح في نافذة جديدة",
            "modal_close": "إغلاق",
            "next_plan_label": "خطة الجولة القادمة",
            "footer": "Study Loop Kit · مركز مراجعة منزلي يعمل محلياً بدون إنترنت",
        }
    else:
        L = {
            "brand": "Study Loop Kit",
            "theme_to_dark": "Dark Tech",
            "theme_to_light": "Storybook",
            "round_pill": f"Round {round_num}" if round_num else "",
            "offline_pill": "Works offline",
            "steps": [
                ("1", "Sources", "Books & Exams"),
                ("2", "Teach & Diagnose", "Video + App + Exam"),
                ("3", "Marking", "Alone / With help"),
                ("4", "Secure, then retained", "Alone, and a week later"),
            ],
            "video_eyebrow": "Explainer Video",
            "prezi_eyebrow": "Interactive Prezi Preview",
            "download_mp4": "Download MP4",
            "contact_sheet": "View Contact Sheet",
            "open_prezi": "Open Prezi HTML",
            "play_preview": "Play Live Preview",
            "stop_preview": "Stop Preview",
            "restart_preview": "Restart",
            "open_fullscreen": "Open Fullscreen",
            "prezi_hint": "Deterministic 1920x1080 Prezi-canvas film playable directly in your browser",
            "app_eyebrow": "Offline Interactive Study App",
            "launch_app_modal": "Launch Interactive App",
            "open_new_tab": "Open in New Tab",
            "pdfs_eyebrow": "Printable A4 Library",
            "pdfs_title": "Summary, Diagnostic & Reports",
            "preview_pdf": "Quick Preview",
            "open_print_pdf": "Open / Print PDF",
            "page_one": "1 page",
            "pages_n": "{} pages",
            "pages_many": "{} pages",
            "related_eyebrow": "Companion Live Showcase",
            "related_title": "Explore the Full Study Pack",
            "open_hub": "Open Study Hub",
            "prompts_eyebrow": "1-Click Parent Action Prompts",
            "prompts_title": "Continue the Loop with Your AI Tutor",
            "copy_btn": "Copy Prompt",
            "copied_btn": "Copied ✓",
            "toast_copied": "Prompt copied to clipboard ✓",
            "modal_open": "Open in New Tab",
            "modal_close": "Close",
            "next_plan_label": "Next Round Focus",
            "footer": "Study Loop Kit · Offline local study hub",
        }

    def fmt_pages(n: int) -> str:
        if n == 1:
            return L["page_one"]
        if is_rtl and 3 <= n <= 10:
            return L["pages_n"].format(n)
        if is_rtl and n == 2:
            return "صفحتان (2)"
        return L["pages_many"].format(n)

    # Pills
    pills_html: list[str] = []
    if subject:
        pills_html.append(f'<span class="pill pill-teal">{esc(subject)}</span>')
    if grade:
        pills_html.append(f'<span class="pill pill-amber">{esc(grade)}</span>')
    if L["round_pill"]:
        pills_html.append(f'<span class="pill pill-crimson">{esc(L["round_pill"])}</span>')
    pills_html.append(f'<span class="pill pill-subtle">{svg_icon("spark", 14)} {esc(L["offline_pill"])}</span>')

    # Score Ring HTML
    score_html = ""
    if score:
        pct = max(0, min(100, int(score.get("percent") or 0)))
        got = score.get("got")
        mx = score.get("max")
        if got is not None and mx is not None and not score.get("percent"):
            pct = max(0, min(100, int(round((float(got) / max(1e-6, float(mx))) * 100))))
        r = 46
        circ = round(2 * 3.14159265 * r, 2)
        dash = round(circ * (1 - pct / 100.0), 2)
        main_num = f"{got} / {mx}" if (got is not None and mx is not None) else f"{pct}%"
        s_label = str(score.get("label") or ("دون مساعدة" if is_rtl else "Alone"))
        s_sub = str(score.get("sublabel") or f"{pct}%")
        score_html = f"""
        <div class="score-card" aria-label="{esc(s_label)}">
          <div class="score-ring-wrap">
            <svg class="score-ring" viewBox="0 0 112 112" width="112" height="112">
              <circle class="ring-track" cx="56" cy="56" r="{r}"/>
              <circle class="ring-fill" cx="56" cy="56" r="{r}" stroke-dasharray="{circ}" stroke-dashoffset="{dash}"/>
            </svg>
            <div class="score-ring-center">
              <span class="score-pct mono">{pct}%</span>
            </div>
          </div>
          <div class="score-meta">
            <div class="score-label">{esc(s_label)}</div>
            <div class="score-fraction mono">{esc(main_num)}</div>
            <div class="score-sub">{esc(s_sub)}</div>
          </div>
        </div>"""

    # 4-Step Mastery Loop Strip
    step_nodes: list[str] = []
    for idx, (num, stitle, sdesc) in enumerate(L["steps"], start=1):
        cls = "done" if idx < loop_step else ("active" if idx == loop_step else "upcoming")
        badge_inner = svg_icon("check", 16) if cls == "done" else f'<span class="mono">{num}</span>'
        step_nodes.append(
            f"""
            <div class="loop-step is-{cls}">
              <div class="loop-num">{badge_inner}</div>
              <div class="loop-text">
                <div class="loop-title">{esc(stitle)}</div>
                <div class="loop-desc">{esc(sdesc)}</div>
              </div>
            </div>"""
        )
    loop_strip_html = f'<div class="loop-strip" role="list">{"".join(step_nodes)}</div>'

    # Hero Media Showcase
    hero_media_html = ""
    if hv and hv.get("src"):
        v_src = str(hv["src"])
        v_kind = str(hv.get("kind") or "mp4").lower()
        v_title = str(hv.get("title") or "")
        v_sub = str(hv.get("subtitle") or "")
        v_dur = str(hv.get("duration") or "")
        v_size = str(hv.get("size") or "")
        v_poster = str(hv.get("poster") or "")
        v_contact = str(hv.get("contact_sheet") or "")
        v_prezi = str(hv.get("prezi_src") or "")

        meta_chips: list[str] = []
        if v_dur:
            meta_chips.append(f'<span class="meta-chip mono">{esc(v_dur)}</span>')
        if v_size:
            meta_chips.append(f'<span class="meta-chip mono">{esc(v_size)}</span>')
        meta_chips.append('<span class="meta-chip">1920x1080</span>')

        if v_kind == "mp4":
            poster_attr = f' poster="{esc(v_poster)}"' if v_poster else ""
            extra_btns = []
            if v_contact:
                extra_btns.append(
                    f'<button type="button" class="btn btn-soft" data-modal-img="{esc(v_contact)}" data-modal-title="{esc(L["contact_sheet"])}">{svg_icon("grid", 17)}<span>{esc(L["contact_sheet"])}</span></button>'
                )
            if v_prezi:
                extra_btns.append(
                    f'<a class="btn btn-soft" href="{esc(v_prezi)}?play=1" target="_blank" rel="noopener">{svg_icon("film", 17)}<span>{esc(L["open_prezi"])}</span></a>'
                )
            hero_media_html = f"""
    <section class="section-card media-card" id="media-showcase">
      <div class="section-head">
        <div>
          <div class="eyebrow eyebrow-amber">{svg_icon("film", 15)} {esc(L["video_eyebrow"])}</div>
          <h2 class="section-title">{esc(v_title)}</h2>
          {f'<p class="section-sub">{esc(v_sub)}</p>' if v_sub else ''}
        </div>
        <div class="meta-row">{"".join(meta_chips)}</div>
      </div>
      <div class="video-frame">
        <video controls playsinline preload="metadata"{poster_attr}>
          <source src="{esc(v_src)}" type="video/mp4">
        </video>
      </div>
      <div class="action-bar">
        <a class="btn btn-primary" href="{esc(v_src)}" download>{svg_icon("download", 18)}<span>{esc(L["download_mp4"])}</span></a>
        {"".join(extra_btns)}
      </div>
    </section>"""
        else:
            play_url = f"{v_src}?play=1"
            hero_media_html = f"""
    <section class="section-card media-card" id="media-showcase">
      <div class="section-head">
        <div>
          <div class="eyebrow eyebrow-amber">{svg_icon("film", 15)} {esc(L["prezi_eyebrow"])}</div>
          <h2 class="section-title">{esc(v_title)}</h2>
          {f'<p class="section-sub">{esc(v_sub)}</p>' if v_sub else ''}
        </div>
        <div class="meta-row">{"".join(meta_chips)}</div>
      </div>
      <div class="prezi-stage-wrap" id="prezi-wrap" data-src="{esc(play_url)}">
        <div class="prezi-poster" id="prezi-poster">
          <div class="prezi-poster-grid"></div>
          <div class="prezi-poster-inner">
            <div class="prezi-compass">{svg_icon("compass", 42)}</div>
            <div class="prezi-poster-title">{esc(v_title)}</div>
            <p class="prezi-poster-hint">{esc(L["prezi_hint"])}</p>
            <div class="prezi-poster-actions">
              <button type="button" class="btn btn-primary btn-lg" id="btn-prezi-play">{svg_icon("play", 19)}<span>{esc(L["play_preview"])}</span></button>
              <a class="btn btn-soft btn-lg" href="{esc(play_url)}" target="_blank" rel="noopener">{svg_icon("expand", 18)}<span>{esc(L["open_fullscreen"])}</span></a>
            </div>
          </div>
        </div>
        <div class="prezi-iframe-host" id="prezi-host" hidden></div>
      </div>
      <div class="action-bar">
        <button type="button" class="btn btn-primary" id="btn-prezi-toggle">{svg_icon("play", 17)}<span id="prezi-toggle-lbl">{esc(L["play_preview"])}</span></button>
        <button type="button" class="btn btn-soft" id="btn-prezi-restart" hidden>{svg_icon("refresh", 17)}<span>{esc(L["restart_preview"])}</span></button>
        {f'<a class="btn btn-soft" href="{esc(hv["storyboard_src"])}" target="_blank" rel="noopener">{svg_icon("grid", 17)}<span>{esc("لوحة الفيلم" if is_rtl else "Film storyboard")}</span></a>' if hv.get("storyboard_src") else ""}
        <a class="btn btn-soft" href="{esc(play_url)}" target="_blank" rel="noopener">{svg_icon("expand", 17)}<span>{esc(L["open_fullscreen"])}</span></a>
      </div>
    </section>"""

    # Interactive Study App Spotlight
    app_html = ""
    if app and app.get("src"):
        a_src = str(app["src"])
        a_title = str(app.get("title") or "")
        a_sub = str(app.get("subtitle") or "")
        a_size = str(app.get("size") or "")
        a_badges = app.get("badges") or []
        badges_html = "".join(f'<span class="app-chip">{esc(b)}</span>' for b in a_badges[:6])
        app_html = f"""
    <section class="section-card app-spotlight" id="study-app">
      <div class="app-deco" aria-hidden="true">
        <svg viewBox="0 0 220 180" width="220" height="180">
          <rect x="20" y="34" width="180" height="112" rx="34" fill="currentColor" opacity="0.12"/>
          <rect x="34" y="48" width="152" height="84" rx="24" fill="none" stroke="currentColor" stroke-width="3" opacity="0.28"/>
          <path d="M68 90h28M82 76v28" stroke="currentColor" stroke-width="6" stroke-linecap="round" opacity="0.45"/>
          <circle cx="144" cy="82" r="7" fill="currentColor" opacity="0.45"/>
          <circle cx="158" cy="98" r="7" fill="currentColor" opacity="0.45"/>
        </svg>
      </div>
      <div class="app-content">
        <div class="eyebrow eyebrow-teal">{svg_icon("gamepad", 16)} {esc(L["app_eyebrow"])}{f' · <span class="mono">{esc(a_size)}</span>' if a_size else ''}</div>
        <h2 class="section-title">{esc(a_title)}</h2>
        {f'<p class="section-sub">{esc(a_sub)}</p>' if a_sub else ''}
        {f'<div class="app-chips">{badges_html}</div>' if badges_html else ''}
        <div class="action-bar">
          <button type="button" class="btn btn-teal btn-lg" data-modal-iframe="{esc(a_src)}" data-modal-title="{esc(a_title)}" data-modal-open="{esc(a_src)}" data-modal-kind="app">{svg_icon("gamepad", 19)}<span>{esc(L["launch_app_modal"])}</span></button>
          <a class="btn btn-soft btn-lg" href="{esc(a_src)}" target="_blank" rel="noopener">{svg_icon("external", 17)}<span>{esc(L["open_new_tab"])}</span></a>
        </div>
      </div>
    </section>"""

    # Printable A4 PDFs Shelf
    pdfs_html = ""
    if pdfs:
        pdf_cards: list[str] = []
        for pf in pdfs:
            p_src = str(pf["src"])
            p_title = str(pf.get("title") or Path(p_src).stem)
            p_desc = str(pf.get("description") or "")
            p_tag = str(pf.get("tag") or "PDF")
            p_color = str(pf.get("color") or "teal")
            p_icon = str(pf.get("icon") or "doc")
            p_pages = pf.get("pages")
            p_size = str(pf.get("size") or "")

            meta_bits: list[str] = []
            if isinstance(p_pages, int) and p_pages > 0:
                meta_bits.append(f'<span class="meta-chip">{esc(fmt_pages(p_pages))}</span>')
            if p_size:
                meta_bits.append(f'<span class="meta-chip mono">{esc(p_size)}</span>')
            meta_bits.append('<span class="meta-chip mono">A4 PDF</span>')

            pdf_cards.append(
                f"""
        <article class="pdf-card accent-{esc(p_color)}">
          <div class="pdf-top">
            <div class="pdf-icon-box">{svg_icon(p_icon, 24)}</div>
            <span class="pdf-tag">{esc(p_tag)}</span>
          </div>
          <h3 class="pdf-title">{esc(p_title)}</h3>
          <p class="pdf-desc">{esc(p_desc)}</p>
          <div class="pdf-meta">{"".join(meta_bits)}</div>
          <div class="pdf-actions">
            <button type="button" class="btn btn-soft btn-sm" data-modal-iframe="{esc(p_src)}#view=FitH" data-modal-title="{esc(p_title)}" data-modal-open="{esc(p_src)}" data-modal-kind="pdf">{svg_icon("eye", 16)}<span>{esc(L["preview_pdf"])}</span></button>
            <a class="btn btn-accent btn-sm" href="{esc(p_src)}" target="_blank" rel="noopener">{svg_icon("printer", 16)}<span>{esc(L["open_print_pdf"])}</span></a>
          </div>
        </article>"""
            )

        pdfs_html = f"""
    <section class="shelf-section" id="pdfs-shelf">
      <div class="shelf-head">
        <div class="eyebrow eyebrow-crimson">{svg_icon("printer", 15)} {esc(L["pdfs_eyebrow"])}</div>
        <h2 class="section-title">{esc(L["pdfs_title"])}</h2>
      </div>
      <div class="pdf-grid">
        {"".join(pdf_cards)}
      </div>
    </section>"""

    tonight_html = render_tonight_html(spec.get("tonight") if isinstance(spec.get("tonight"), dict) else None)

    # Next-round insight callout (if marking sample gave one)
    next_note_html = ""
    if next_round_note:
        next_note_html = f"""
    <section class="callout-card">
      <div class="callout-icon">{svg_icon("spark", 22)}</div>
      <div>
        <div class="callout-label">{esc(L["next_plan_label"])}</div>
        <p class="callout-text">{esc(next_round_note)}</p>
      </div>
    </section>"""

    # Companion / Related Links
    related_html = ""
    if related_links:
        cards = []
        for lk in related_links:
            l_href = str(lk.get("href") or "#")
            l_title = str(lk.get("title") or l_href)
            l_desc = str(lk.get("description") or "")
            l_tag = str(lk.get("tag") or L["related_eyebrow"])
            l_btn = str(lk.get("button") or L["open_hub"])
            cards.append(
                f"""
        <a class="related-card" href="{esc(l_href)}">
          <div class="related-body">
            <span class="pill pill-teal">{esc(l_tag)}</span>
            <h3 class="related-title">{esc(l_title)}</h3>
            {f'<p class="related-desc">{esc(l_desc)}</p>' if l_desc else ''}
          </div>
          <span class="btn btn-primary">{svg_icon("external", 17)}<span>{esc(l_btn)}</span></span>
        </a>"""
            )
        related_html = f"""
    <section class="shelf-section" id="related-hubs">
      <div class="shelf-head">
        <div class="eyebrow eyebrow-teal">{svg_icon("compass", 15)} {esc(L["related_eyebrow"])}</div>
        <h2 class="section-title">{esc(L["related_title"])}</h2>
      </div>
      <div class="related-list">{"".join(cards)}</div>
    </section>"""

    # Quick Parent Action Prompts
    prompts_html = ""
    if prompts:
        p_cards = []
        for idx, pr in enumerate(prompts):
            if isinstance(pr, str):
                pr = {"title": f"Prompt {idx + 1}", "text": pr}
            if not isinstance(pr, dict) or not pr.get("text"):
                continue
            p_tag = str(pr.get("tag") or "")
            p_title = str(pr.get("title") or "")
            p_text = str(pr["text"])
            p_cards.append(
                f"""
        <article class="prompt-card">
          <div class="prompt-head">
            <div>
              {f'<div class="prompt-tag">{esc(p_tag)}</div>' if p_tag else ''}
              <h3 class="prompt-title">{esc(p_title)}</h3>
            </div>
            <button type="button" class="btn btn-soft btn-sm copy-btn" data-copy="{esc(p_text)}">{svg_icon("copy", 15)}<span>{esc(L["copy_btn"])}</span></button>
          </div>
          <p class="prompt-body">{esc(p_text)}</p>
        </article>"""
            )
        if p_cards:
            prompts_html = f"""
    <section class="shelf-section" id="parent-prompts">
      <div class="shelf-head">
        <div class="eyebrow eyebrow-plum">{svg_icon("copy", 15)} {esc(L["prompts_eyebrow"])}</div>
        <h2 class="section-title">{esc(L["prompts_title"])}</h2>
      </div>
      <div class="prompt-grid">{"".join(p_cards)}</div>
    </section>"""

    fonts_css = build_hub_font_css(out_html, embed_fonts=embed_fonts)
    js_labels = json.dumps(
        {
            "play": L["play_preview"],
            "stop": L["stop_preview"],
            "copy": L["copy_btn"],
            "copied": L["copied_btn"],
            "toastCopied": L["toast_copied"],
            "toDark": L["theme_to_dark"],
            "toLight": L["theme_to_light"],
        },
        ensure_ascii=False,
    )

    return f"""<!DOCTYPE html>
<html lang="{esc(lang)}" dir="{esc(direction)}" data-theme="{esc(theme)}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{esc(title)}</title>
<style>
  {fonts_css}

  :root {{
    --bg: #F5EFE2;
    --bg-dot: rgba(139, 108, 66, 0.16);
    --surface: #FFFDF8;
    --surface-2: #F9F3E6;
    --border: rgba(139, 108, 66, 0.24);
    --border-strong: rgba(139, 108, 66, 0.40);
    --ink: #1F1A14;
    --muted: #5F5344;
    --shadow: 0 10px 28px rgba(64, 44, 18, 0.08);
    --shadow-lg: 0 18px 44px rgba(64, 44, 18, 0.13);

    --teal: #0D7A6B;
    --teal-soft: #CCFBF1;
    --teal-ink: #115E59;
    --amber: #D97706;
    --amber-soft: #FEF3C7;
    --amber-ink: #92400E;
    --crimson: #B8323B;
    --crimson-soft: #FFE4E6;
    --crimson-ink: #9F1239;
    --blue: #2563EB;
    --blue-soft: #DBEAFE;
    --blue-ink: #1E40AF;
    --plum: #7C3AED;
    --plum-soft: #EDE9FE;
    --plum-ink: #5B21B6;
    --green: #15803D;
    --green-soft: #DCFCE7;
    --green-ink: #166534;

    --hero-grad: linear-gradient(135deg, #FFFDF8 0%, #FBF3E2 58%, #F4E7CF 100%);
    --app-grad: linear-gradient(135deg, #F0FDFA 0%, #FFFDF8 56%, #FEF3C7 100%);
    --btn-primary-bg: #A83B1F;
    --btn-primary-hover: #8C2E16;
    --radius-xl: 28px;
    --radius-lg: 20px;
    --radius-md: 14px;
  }}

  html[data-theme="dark_tech"] {{
    --bg: #070D19;
    --bg-dot: rgba(56, 189, 248, 0.14);
    --surface: #0F172A;
    --surface-2: #162137;
    --border: rgba(148, 163, 184, 0.22);
    --border-strong: rgba(56, 189, 248, 0.42);
    --ink: #F8FAFC;
    --muted: #94A3B8;
    --shadow: 0 12px 32px rgba(2, 6, 23, 0.45);
    --shadow-lg: 0 22px 54px rgba(2, 6, 23, 0.65);

    --teal: #2DD4BF;
    --teal-soft: rgba(45, 212, 191, 0.16);
    --teal-ink: #99F6E4;
    --amber: #FBBF24;
    --amber-soft: rgba(251, 191, 36, 0.16);
    --amber-ink: #FDE68A;
    --crimson: #FB7185;
    --crimson-soft: rgba(251, 113, 133, 0.16);
    --crimson-ink: #FECDD3;
    --blue: #60A5FA;
    --blue-soft: rgba(96, 165, 250, 0.16);
    --blue-ink: #BFDBFE;
    --plum: #A78BFA;
    --plum-soft: rgba(167, 139, 250, 0.16);
    --plum-ink: #DDD6FE;
    --green: #4ADE80;
    --green-soft: rgba(74, 222, 128, 0.16);
    --green-ink: #BBF7D0;

    --hero-grad: linear-gradient(135deg, #0F172A 0%, #111F38 58%, #172542 100%);
    --app-grad: linear-gradient(135deg, rgba(13, 148, 136, 0.20) 0%, #0F172A 58%, rgba(37, 99, 235, 0.18) 100%);
    --btn-primary-bg: #0284C7;
    --btn-primary-hover: #0369A1;
  }}

  * {{ box-sizing: border-box; }}
  [hidden] {{ display: none !important; }}
  html, body {{
    margin: 0; padding: 0;
    background-color: var(--bg);
    background-image: radial-gradient(var(--bg-dot) 1.3px, transparent 1.3px);
    background-size: 24px 24px;
    color: var(--ink);
    font-family: 'Readex', system-ui, -apple-system, sans-serif;
    line-height: 1.65;
    -webkit-font-smoothing: antialiased;
  }}
  a {{ color: inherit; text-decoration: none; }}
  button {{ font-family: inherit; cursor: pointer; }}
  .mono {{ font-family: 'JBMono', ui-monospace, monospace; font-variant-numeric: tabular-nums; direction: ltr; unicode-bidi: embed; }}

  .page-wrap {{
    max-width: 1120px;
    margin: 0 auto;
    padding: 20px 20px 56px;
    display: flex;
    flex-direction: column;
    gap: 28px;
  }}

  /* Top Bar */
  .topbar {{
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }}
  .brand-badge {{
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 8px 16px;
    border-radius: 999px;
    background: var(--surface);
    border: 1.5px solid var(--border);
    box-shadow: var(--shadow);
    font-family: 'Baloo', 'Readex', sans-serif;
    font-weight: 700;
    font-size: 0.95rem;
    color: var(--ink);
  }}
  .brand-dot {{
    width: 10px; height: 10px; border-radius: 50%;
    background: var(--teal);
    box-shadow: 0 0 0 4px var(--teal-soft);
  }}
  .theme-btn {{
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 8px 15px;
    border-radius: 999px;
    background: var(--surface);
    border: 1.5px solid var(--border);
    color: var(--ink);
    font-weight: 600;
    font-size: 0.88rem;
    box-shadow: var(--shadow);
    transition: transform 0.16s ease, border-color 0.16s ease;
  }}
  .theme-btn:hover {{ transform: translateY(-1px); border-color: var(--border-strong); }}

  /* Hero */
  .hero-card {{
    position: relative;
    overflow: hidden;
    background: var(--hero-grad);
    border: 2px solid var(--border);
    border-radius: var(--radius-xl);
    padding: 30px 32px 26px;
    box-shadow: var(--shadow-lg);
  }}
  .hero-watermark {{
    position: absolute;
    inset-inline-end: -34px;
    top: -34px;
    color: var(--amber);
    opacity: 0.08;
    pointer-events: none;
  }}
  .hero-grid {{
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
    flex-wrap: wrap;
  }}
  .hero-main {{ flex: 1 1 520px; min-width: 0; }}
  .pills-row {{
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 14px;
  }}
  .pill {{
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 13px;
    border-radius: 999px;
    font-size: 0.82rem;
    font-weight: 700;
    border: 1.5px solid transparent;
  }}
  .pill-teal {{ background: var(--teal-soft); color: var(--teal-ink); border-color: rgba(13,122,107,0.22); }}
  .pill-amber {{ background: var(--amber-soft); color: var(--amber-ink); border-color: rgba(217,119,6,0.24); }}
  .pill-crimson {{ background: var(--crimson-soft); color: var(--crimson-ink); border-color: rgba(184,50,59,0.24); }}
  .pill-subtle {{ background: var(--surface); color: var(--muted); border-color: var(--border); }}

  .hero-title {{
    margin: 0 0 8px;
    font-family: 'Baloo', 'Readex', sans-serif;
    font-size: clamp(1.75rem, 3.4vw, 2.55rem);
    font-weight: 800;
    line-height: 1.24;
    color: var(--ink);
  }}
  .hero-sub {{
    margin: 0;
    font-size: 1.03rem;
    color: var(--muted);
    max-width: 68ch;
  }}

  /* Mastery Score Ring */
  .score-card {{
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 14px 18px;
    border-radius: var(--radius-lg);
    background: var(--surface);
    border: 1.5px solid var(--border);
    box-shadow: var(--shadow);
    flex-shrink: 0;
  }}
  .score-ring-wrap {{ position: relative; width: 92px; height: 92px; flex-shrink: 0; }}
  .score-ring {{ width: 92px; height: 92px; transform: rotate(-90deg); }}
  .ring-track {{ fill: none; stroke: var(--border); stroke-width: 9; }}
  .ring-fill {{ fill: none; stroke: var(--teal); stroke-width: 9; stroke-linecap: round; }}
  .score-ring-center {{
    position: absolute; inset: 0;
    display: flex; align-items: center; justify-content: center;
  }}
  .score-pct {{ font-size: 1.22rem; font-weight: 700; color: var(--teal); }}
  .score-label {{ font-size: 0.8rem; font-weight: 700; color: var(--muted); }}
  .score-fraction {{ font-size: 1.38rem; font-weight: 700; color: var(--ink); line-height: 1.2; margin: 2px 0; }}
  .score-sub {{ font-size: 0.82rem; color: var(--teal-ink); background: var(--teal-soft); padding: 2px 9px; border-radius: 999px; display: inline-block; font-weight: 600; }}

  /* 4-Step Mastery Loop Strip */
  .loop-strip {{
    position: relative;
    z-index: 1;
    margin-top: 24px;
    padding-top: 20px;
    border-top: 1.5px dashed var(--border-strong);
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
  }}
  .loop-step {{
    display: flex;
    align-items: center;
    gap: 11px;
    padding: 11px 13px;
    border-radius: var(--radius-md);
    background: var(--surface);
    border: 1.5px solid var(--border);
    transition: transform 0.16s ease;
  }}
  .loop-step.is-done {{ border-color: rgba(21, 128, 61, 0.35); background: var(--surface); }}
  .loop-step.is-active {{
    border-color: var(--amber);
    background: var(--amber-soft);
    box-shadow: 0 6px 16px rgba(217, 119, 6, 0.14);
  }}
  .loop-step.is-upcoming {{ opacity: 0.72; }}
  .loop-num {{
    width: 32px; height: 32px; border-radius: 50%;
    display: flex; align-items: center; justify-content: center;
    flex-shrink: 0; font-weight: 700; font-size: 0.9rem;
    background: var(--surface-2); color: var(--muted); border: 1.5px solid var(--border);
  }}
  .loop-step.is-done .loop-num {{ background: var(--green); color: #fff; border-color: var(--green); }}
  .loop-step.is-active .loop-num {{ background: var(--amber); color: #fff; border-color: var(--amber); }}
  .loop-title {{ font-family: 'Baloo', 'Readex', sans-serif; font-weight: 700; font-size: 0.95rem; line-height: 1.2; color: var(--ink); }}
  .loop-desc {{ font-size: 0.76rem; color: var(--muted); line-height: 1.3; }}

  /* Shared Sections */
  .section-card {{
    background: var(--surface);
    border: 2px solid var(--border);
    border-radius: var(--radius-xl);
    padding: 26px 28px;
    box-shadow: var(--shadow);
  }}
  .section-head {{
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
    margin-bottom: 18px;
  }}
  .shelf-section {{ display: flex; flex-direction: column; gap: 16px; }}
  .shelf-head {{ padding-inline: 4px; }}
  .eyebrow {{
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: 0.82rem;
    font-weight: 700;
    margin-bottom: 6px;
    letter-spacing: 0.01em;
  }}
  .eyebrow-amber {{ color: var(--amber); }}
  .eyebrow-teal {{ color: var(--teal); }}
  .eyebrow-crimson {{ color: var(--crimson); }}
  .eyebrow-plum {{ color: var(--plum); }}

  .section-title {{
    margin: 0;
    font-family: 'Baloo', 'Readex', sans-serif;
    font-size: clamp(1.3rem, 2.3vw, 1.7rem);
    font-weight: 800;
    line-height: 1.28;
    color: var(--ink);
  }}
  .section-sub {{
    margin: 6px 0 0;
    color: var(--muted);
    font-size: 0.95rem;
    max-width: 66ch;
  }}

  .meta-row {{ display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }}
  .meta-chip {{
    display: inline-flex;
    align-items: center;
    padding: 4px 10px;
    border-radius: 999px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    color: var(--muted);
    font-size: 0.78rem;
    font-weight: 600;
  }}

  /* Buttons */
  .action-bar {{
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    margin-top: 18px;
  }}
  .btn {{
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 10px 18px;
    border-radius: 13px;
    border: 1.5px solid transparent;
    font-weight: 700;
    font-size: 0.92rem;
    line-height: 1.2;
    transition: transform 0.15s ease, background-color 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
  }}
  .btn:hover {{ transform: translateY(-1.5px); }}
  .btn:active {{ transform: translateY(0); }}
  .btn-lg {{ padding: 12px 22px; font-size: 0.98rem; border-radius: 15px; }}
  .btn-sm {{ padding: 8px 13px; font-size: 0.84rem; border-radius: 11px; }}

  .btn-primary {{
    background: var(--btn-primary-bg);
    color: #FFFDF8;
    box-shadow: 0 6px 16px rgba(168, 59, 31, 0.24);
  }}
  .btn-primary:hover {{ background: var(--btn-primary-hover); }}

  .btn-teal {{
    background: var(--teal);
    color: #06211D;
    box-shadow: 0 6px 16px rgba(13, 122, 107, 0.24);
  }}
  html[data-theme="storybook"] .btn-teal {{ color: #FFFDF8; }}
  .btn-teal:hover {{ filter: brightness(1.06); }}

  .btn-soft {{
    background: var(--surface-2);
    color: var(--ink);
    border-color: var(--border);
  }}
  .btn-soft:hover {{ border-color: var(--border-strong); background: var(--surface); }}

  /* Hero Video & Prezi Stage */
  .video-frame {{
    position: relative;
    width: 100%;
    aspect-ratio: 16 / 9;
    border-radius: var(--radius-lg);
    overflow: hidden;
    background: #0B111E;
    border: 2px solid var(--border);
    box-shadow: var(--shadow);
  }}
  .video-frame video {{
    width: 100%; height: 100%; display: block; object-fit: contain; background: #0B111E;
  }}

  .prezi-stage-wrap {{
    position: relative;
    width: 100%;
    aspect-ratio: 16 / 9;
    border-radius: var(--radius-lg);
    overflow: hidden;
    background: var(--surface-2);
    border: 2px solid var(--border);
    box-shadow: var(--shadow);
  }}
  .prezi-poster {{
    position: absolute; inset: 0;
    display: flex; align-items: center; justify-content: center;
    padding: 24px;
    background: radial-gradient(circle at 25% 20%, var(--amber-soft), transparent 55%),
                radial-gradient(circle at 80% 80%, var(--teal-soft), transparent 55%),
                var(--surface-2);
  }}
  .prezi-poster-grid {{
    position: absolute; inset: 0; pointer-events: none;
    background-image: linear-gradient(var(--border) 1px, transparent 1px),
                      linear-gradient(90deg, var(--border) 1px, transparent 1px);
    background-size: 40px 40px;
    opacity: 0.45;
  }}
  .prezi-poster-inner {{
    position: relative; z-index: 1; text-align: center;
    display: flex; flex-direction: column; align-items: center; gap: 12px;
    max-width: 580px;
  }}
  .prezi-compass {{
    width: 76px; height: 76px; border-radius: 24px;
    display: flex; align-items: center; justify-content: center;
    background: var(--surface); color: var(--amber);
    border: 2px solid var(--border-strong);
    box-shadow: var(--shadow);
  }}
  .prezi-poster-title {{
    font-family: 'Baloo', 'Readex', sans-serif;
    font-size: clamp(1.25rem, 2.5vw, 1.85rem);
    font-weight: 800; color: var(--ink); line-height: 1.25;
  }}
  .prezi-poster-hint {{ margin: 0; color: var(--muted); font-size: 0.92rem; }}
  .prezi-poster-actions {{ display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; margin-top: 6px; }}
  .prezi-iframe-host {{
    position: absolute; inset: 0; overflow: hidden; background: #0B111E;
  }}
  .prezi-iframe-host iframe {{
    position: absolute; left: 0; top: 0;
    width: 1920px; height: 1080px; border: 0;
    transform-origin: 0 0;
  }}

  /* Study App Spotlight */
  .app-spotlight {{
    position: relative;
    overflow: hidden;
    background: var(--app-grad);
    border-color: rgba(13, 122, 107, 0.34);
  }}
  .app-deco {{
    position: absolute;
    inset-inline-end: 18px;
    top: 50%;
    transform: translateY(-50%);
    color: var(--teal);
    pointer-events: none;
  }}
  .app-content {{ position: relative; z-index: 1; max-width: 720px; }}
  .app-chips {{ display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }}
  .app-chip {{
    padding: 5px 12px; border-radius: 999px;
    background: var(--surface); border: 1.5px solid var(--border);
    font-size: 0.83rem; font-weight: 700; color: var(--ink);
  }}

  /* Printable PDFs Shelf */
  .pdf-grid {{
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
    gap: 18px;
  }}
  .pdf-card {{
    --c-main: var(--teal);
    --c-soft: var(--teal-soft);
    --c-ink: var(--teal-ink);
    display: flex;
    flex-direction: column;
    background: var(--surface);
    border: 2px solid var(--border);
    border-top: 5px solid var(--c-main);
    border-radius: var(--radius-lg);
    padding: 20px;
    box-shadow: var(--shadow);
    transition: transform 0.16s ease, box-shadow 0.16s ease;
  }}
  .pdf-card:hover {{ transform: translateY(-3px); box-shadow: var(--shadow-lg); }}
  .pdf-card.accent-teal {{ --c-main: var(--teal); --c-soft: var(--teal-soft); --c-ink: var(--teal-ink); }}
  .pdf-card.accent-blue {{ --c-main: var(--blue); --c-soft: var(--blue-soft); --c-ink: var(--blue-ink); }}
  .pdf-card.accent-crimson {{ --c-main: var(--crimson); --c-soft: var(--crimson-soft); --c-ink: var(--crimson-ink); }}
  .pdf-card.accent-amber {{ --c-main: var(--amber); --c-soft: var(--amber-soft); --c-ink: var(--amber-ink); }}
  .pdf-card.accent-plum {{ --c-main: var(--plum); --c-soft: var(--plum-soft); --c-ink: var(--plum-ink); }}
  .pdf-card.accent-green {{ --c-main: var(--green); --c-soft: var(--green-soft); --c-ink: var(--green-ink); }}

  .pdf-top {{
    display: flex; align-items: center; justify-content: space-between;
    gap: 10px; margin-bottom: 14px;
  }}
  .pdf-icon-box {{
    width: 44px; height: 44px; border-radius: 13px;
    display: flex; align-items: center; justify-content: center;
    background: var(--c-soft); color: var(--c-main);
  }}
  .pdf-tag {{
    padding: 4px 11px; border-radius: 999px;
    background: var(--c-soft); color: var(--c-ink);
    font-size: 0.78rem; font-weight: 700;
  }}
  .pdf-title {{
    margin: 0 0 6px;
    font-family: 'Baloo', 'Readex', sans-serif;
    font-size: 1.15rem; font-weight: 800; line-height: 1.3; color: var(--ink);
  }}
  .pdf-desc {{
    margin: 0 0 14px;
    font-size: 0.88rem; color: var(--muted); flex: 1;
  }}
  .pdf-meta {{ display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 14px; }}
  .pdf-actions {{ display: flex; gap: 8px; flex-wrap: wrap; }}
  .pdf-actions .btn {{ flex: 1 1 auto; }}
  .btn-accent {{ background: var(--c-main); color: #FFFDF8; }}
  html[data-theme="dark_tech"] .btn-accent {{ color: #07101E; }}
  .btn-accent:hover {{ filter: brightness(1.07); }}

  /* Tonight panel */
  .tonight-card {{ border: 2px solid var(--teal); display: flex; flex-direction: column; gap: 10px; }}
  .tonight-card .section-title {{ display: flex; align-items: center; gap: 10px; color: var(--teal-ink); margin: 0; }}
  html[data-theme="dark_tech"] .tonight-card .section-title {{ color: var(--teal); }}
  .tn-lead {{ margin: 0; color: var(--muted); font-size: 0.95rem; }}
  .tn-list {{ list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }}
  .tn-item {{
    display: flex; align-items: flex-start; gap: 12px; padding: 12px 14px;
    border-radius: var(--radius-md); background: var(--surface-2); border: 1.5px solid var(--border);
  }}
  .tn-num {{
    width: 30px; height: 30px; border-radius: 50%; flex-shrink: 0; display: flex; align-items: center;
    justify-content: center; background: var(--teal); color: var(--surface); font-weight: 700;
  }}
  .tn-skill {{ font-family: 'Baloo', 'Readex', sans-serif; font-weight: 800; font-size: 1.02rem; color: var(--ink); line-height: 1.35; }}
  .tn-line {{ font-size: 0.94rem; color: var(--ink); line-height: 1.55; margin-top: 2px; }}
  .tn-secure {{ display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }}
  .tn-secure-lbl {{ font-weight: 700; color: var(--muted); font-size: 0.9rem; }}
  .tn-chip {{
    display: inline-block; padding: 3px 11px; border-radius: 999px; font-size: 0.86rem; font-weight: 600;
    background: var(--green-soft); color: var(--green-ink); border: 1px solid var(--border);
  }}
  html[data-theme="dark_tech"] .tn-chip {{ color: var(--green); }}

  /* Next Round Callout */
  .callout-card {{
    display: flex;
    align-items: flex-start;
    gap: 14px;
    padding: 18px 22px;
    border-radius: var(--radius-lg);
    background: var(--amber-soft);
    border: 1.5px solid rgba(217, 119, 6, 0.34);
  }}
  .callout-icon {{
    width: 40px; height: 40px; border-radius: 12px; flex-shrink: 0;
    display: flex; align-items: center; justify-content: center;
    background: var(--amber); color: #FFFDF8;
  }}
  .callout-label {{ font-family: 'Baloo', 'Readex', sans-serif; font-weight: 800; font-size: 1rem; color: var(--amber-ink); }}
  .callout-text {{ margin: 4px 0 0; font-size: 0.92rem; color: var(--ink); }}

  /* Related Links */
  .related-list {{ display: flex; flex-direction: column; gap: 14px; }}
  .related-card {{
    display: flex; align-items: center; justify-content: space-between;
    gap: 18px; flex-wrap: wrap;
    padding: 22px 24px;
    border-radius: var(--radius-lg);
    background: var(--surface);
    border: 2px solid var(--border);
    box-shadow: var(--shadow);
    transition: transform 0.16s ease, border-color 0.16s ease;
  }}
  .related-card:hover {{ transform: translateY(-2px); border-color: var(--teal); }}
  .related-body {{ flex: 1 1 420px; }}
  .related-title {{
    margin: 10px 0 4px;
    font-family: 'Baloo', 'Readex', sans-serif;
    font-size: 1.25rem; font-weight: 800; color: var(--ink);
  }}
  .related-desc {{ margin: 0; font-size: 0.92rem; color: var(--muted); }}

  /* Parent Prompts */
  .prompt-grid {{
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
    gap: 16px;
  }}
  .prompt-card {{
    display: flex; flex-direction: column; gap: 12px;
    padding: 18px 20px;
    border-radius: var(--radius-lg);
    background: var(--surface);
    border: 1.5px solid var(--border);
    box-shadow: var(--shadow);
  }}
  .prompt-head {{ display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }}
  .prompt-tag {{ font-size: 0.76rem; font-weight: 700; color: var(--plum); margin-bottom: 2px; }}
  .prompt-title {{ margin: 0; font-family: 'Baloo', 'Readex', sans-serif; font-size: 1.04rem; font-weight: 800; color: var(--ink); }}
  .prompt-body {{
    margin: 0; padding: 12px 14px;
    border-radius: 12px;
    background: var(--surface-2);
    border: 1px dashed var(--border-strong);
    font-size: 0.87rem; color: var(--ink); line-height: 1.62;
  }}
  .copy-btn.is-copied {{ background: var(--green-soft); color: var(--green-ink); border-color: var(--green); }}

  /* Footer */
  .hub-footer {{
    text-align: center;
    padding-top: 12px;
    font-size: 0.84rem;
    color: var(--muted);
  }}

  /* Modal */
  .modal-backdrop {{
    position: fixed; inset: 0; z-index: 1000;
    background: rgba(15, 23, 42, 0.76);
    backdrop-filter: blur(6px);
    display: flex; align-items: center; justify-content: center;
    padding: 18px;
  }}
  .modal-backdrop[hidden] {{ display: none; }}
  .modal-shell {{
    width: min(1160px, 100%);
    height: min(88vh, 860px);
    background: var(--surface);
    border: 2px solid var(--border-strong);
    border-radius: 22px;
    box-shadow: 0 28px 80px rgba(0, 0, 0, 0.45);
    display: flex; flex-direction: column; overflow: hidden;
  }}
  .modal-bar {{
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: 12px 18px;
    background: var(--surface-2);
    border-bottom: 1.5px solid var(--border);
  }}
  .modal-title {{ font-family: 'Baloo', 'Readex', sans-serif; font-weight: 800; font-size: 1.05rem; color: var(--ink); }}
  .modal-actions {{ display: flex; align-items: center; gap: 8px; }}
  .modal-body {{
    flex: 1; position: relative; background: #111827;
    display: flex; align-items: center; justify-content: center; overflow: auto;
  }}
  .modal-body iframe {{ width: 100%; height: 100%; border: 0; background: #fff; }}
  .modal-body img {{ max-width: 100%; max-height: 100%; object-fit: contain; display: block; }}

  /* Toast */
  .toast {{
    position: fixed; bottom: 24px; inset-inline-end: 24px; z-index: 1200;
    padding: 11px 18px; border-radius: 13px;
    background: var(--ink); color: var(--surface);
    font-weight: 700; font-size: 0.88rem;
    box-shadow: var(--shadow-lg);
    opacity: 0; transform: translateY(12px); pointer-events: none;
    transition: opacity 0.2s ease, transform 0.2s ease;
  }}
  .toast.show {{ opacity: 1; transform: translateY(0); }}

  /* Responsive */
  @media (max-width: 860px) {{
    .loop-strip {{ grid-template-columns: repeat(2, minmax(0, 1fr)); }}
    .app-deco {{ display: none; }}
    .hero-card, .section-card {{ padding: 22px 20px; }}
  }}
  @media (max-width: 640px) {{
    .prezi-poster {{ padding: 14px; }}
    .prezi-poster-inner {{ gap: 8px; max-width: 100%; }}
    .prezi-compass {{ width: 48px; height: 48px; border-radius: 15px; }}
    .prezi-compass svg {{ width: 26px; height: 26px; }}
    .prezi-poster-title {{ font-size: 1.05rem; line-height: 1.25; }}
    .prezi-poster-hint, .prezi-poster-actions {{ display: none; }}
  }}
  @media (max-width: 560px) {{
    .page-wrap {{ padding: 14px 12px 44px; gap: 20px; }}
    .loop-strip {{ grid-template-columns: 1fr; }}
    .score-card {{ width: 100%; }}
    .modal-backdrop {{ padding: 8px; }}
    .modal-shell {{ height: 92vh; border-radius: 16px; }}
  }}
</style>
</head>
<body>
  <div class="page-wrap">
    <header class="topbar">
      <div class="brand-badge">
        <span class="brand-dot"></span>
        <span>{esc(L["brand"])}</span>
      </div>
      <button type="button" class="theme-btn" id="theme-toggle">
        <span id="theme-icon">{svg_icon("moon" if theme == "storybook" else "sun", 16)}</span>
        <span id="theme-lbl">{esc(L["theme_to_dark"] if theme == "storybook" else L["theme_to_light"])}</span>
      </button>
    </header>

    <section class="hero-card">
      <div class="hero-watermark" aria-hidden="true">{svg_icon("compass", 210)}</div>
      <div class="hero-grid">
        <div class="hero-main">
          <div class="pills-row">{"".join(pills_html)}</div>
          <h1 class="hero-title">{esc(title)}</h1>
          {f'<p class="hero-sub">{esc(subtitle)}</p>' if subtitle else ''}
        </div>
        {score_html}
      </div>
      {loop_strip_html}
    </section>

    {tonight_html}
    {hero_media_html}
    {app_html}
    {pdfs_html}
    {next_note_html}
    {related_html}
    {prompts_html}

    <footer class="hub-footer">{esc(L["footer"])}</footer>
  </div>

  <div class="modal-backdrop" id="hub-modal" hidden role="dialog" aria-modal="true" aria-labelledby="modal-title">
    <div class="modal-shell">
      <div class="modal-bar">
        <div class="modal-title" id="modal-title"></div>
        <div class="modal-actions">
          <a class="btn btn-soft btn-sm" id="modal-open-link" href="#" target="_blank" rel="noopener">{svg_icon("external", 15)}<span>{esc(L["modal_open"])}</span></a>
          <button type="button" class="btn btn-soft btn-sm" id="modal-close-btn">{svg_icon("close", 16)}<span>{esc(L["modal_close"])}</span></button>
        </div>
      </div>
      <div class="modal-body" id="modal-body"></div>
    </div>
  </div>

  <div class="toast" id="hub-toast" role="status" aria-live="polite"></div>

<script>
(() => {{
  const L = {js_labels};
  const root = document.documentElement;
  const themeBtn = document.getElementById('theme-toggle');
  const themeLbl = document.getElementById('theme-lbl');
  const themeIcon = document.getElementById('theme-icon');
  const SUN_SVG = '{svg_icon("sun", 16)}';
  const MOON_SVG = '{svg_icon("moon", 16)}';

  function applyTheme(t) {{
    root.setAttribute('data-theme', t);
    const isDark = t === 'dark_tech';
    themeLbl.textContent = isDark ? L.toLight : L.toDark;
    themeIcon.innerHTML = isDark ? SUN_SVG : MOON_SVG;
    try {{ localStorage.setItem('slk_hub_theme', t); }} catch (_) {{}}
  }}
  themeBtn.addEventListener('click', () => {{
    const cur = root.getAttribute('data-theme') === 'dark_tech' ? 'storybook' : 'dark_tech';
    applyTheme(cur);
  }});

  // Toast helper
  const toastEl = document.getElementById('hub-toast');
  let toastTimer = null;
  function showToast(msg) {{
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }}

  // 1-Click Copy Prompts (works both offline locally and via HTTP)
  document.querySelectorAll('.copy-btn').forEach(btn => {{
    btn.addEventListener('click', async () => {{
      const txt = btn.getAttribute('data-copy') || '';
      let ok = false;
      if (navigator.clipboard && navigator.clipboard.writeText) {{
        try {{ await navigator.clipboard.writeText(txt); ok = true; }} catch (_) {{}}
      }}
      if (!ok) {{
        const ta = document.createElement('textarea');
        ta.value = txt;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {{ ok = document.execCommand('copy'); }} catch (_) {{}}
        document.body.removeChild(ta);
      }}
      if (ok) {{
        const span = btn.querySelector('span');
        const old = span.textContent;
        btn.classList.add('is-copied');
        span.textContent = L.copied;
        showToast(L.toastCopied);
        setTimeout(() => {{
          btn.classList.remove('is-copied');
          span.textContent = old;
        }}, 1800);
      }}
    }});
  }});

  // Prezi Live Preview (1920x1080 auto-scaled into 16:9 box)
  const preziWrap = document.getElementById('prezi-wrap');
  if (preziWrap) {{
    const preziPoster = document.getElementById('prezi-poster');
    const preziHost = document.getElementById('prezi-host');
    const btnPlay = document.getElementById('btn-prezi-play');
    const btnToggle = document.getElementById('btn-prezi-toggle');
    const btnRestart = document.getElementById('btn-prezi-restart');
    const toggleLbl = document.getElementById('prezi-toggle-lbl');
    let preziActive = false;

    function scalePrezi() {{
      const ifr = preziHost.querySelector('iframe');
      if (!ifr) return;
      const w = preziWrap.clientWidth || 960;
      const s = w / 1920;
      ifr.style.transform = `scale(${{s.toFixed(5)}})`;
    }}

    function startPrezi() {{
      const src = preziWrap.getAttribute('data-src');
      preziHost.innerHTML = '';
      const ifr = document.createElement('iframe');
      ifr.src = src;
      ifr.title = 'Prezi Live Preview';
      ifr.setAttribute('allowfullscreen', '');
      preziHost.appendChild(ifr);
      preziPoster.hidden = true;
      preziHost.hidden = false;
      btnRestart.hidden = false;
      toggleLbl.textContent = L.stop;
      preziActive = true;
      scalePrezi();
    }}

    function stopPrezi() {{
      preziHost.innerHTML = '';
      preziHost.hidden = true;
      preziPoster.hidden = false;
      btnRestart.hidden = true;
      toggleLbl.textContent = L.play;
      preziActive = false;
    }}

    btnPlay.addEventListener('click', startPrezi);
    preziPoster.addEventListener('click', e => {{ if (!e.target.closest('a,button')) startPrezi(); }});
    btnToggle.addEventListener('click', () => (preziActive ? stopPrezi() : startPrezi()));
    btnRestart.addEventListener('click', startPrezi);
    window.addEventListener('resize', scalePrezi);
  }}

  // Shared Modal (PDF Preview / Interactive Study App / Contact Sheet Image)
  const modal = document.getElementById('hub-modal');
  const modalTitle = document.getElementById('modal-title');
  const modalBody = document.getElementById('modal-body');
  const modalOpenLink = document.getElementById('modal-open-link');
  const modalCloseBtn = document.getElementById('modal-close-btn');

  function closeModal() {{
    modal.hidden = true;
    modalBody.innerHTML = '';
    document.body.style.overflow = '';
  }}

  function openIframeModal(src, title, openHref) {{
    modalTitle.textContent = title || '';
    modalOpenLink.href = openHref || src;
    modalBody.innerHTML = '';
    const ifr = document.createElement('iframe');
    ifr.src = src;
    ifr.title = title || 'Preview';
    modalBody.appendChild(ifr);
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
  }}

  function openImgModal(src, title) {{
    modalTitle.textContent = title || '';
    modalOpenLink.href = src;
    modalBody.innerHTML = '';
    const img = document.createElement('img');
    img.src = src;
    img.alt = title || 'Preview';
    modalBody.appendChild(img);
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
  }}

  document.querySelectorAll('[data-modal-iframe]').forEach(el => {{
    el.addEventListener('click', () => {{
      openIframeModal(
        el.getAttribute('data-modal-iframe'),
        el.getAttribute('data-modal-title'),
        el.getAttribute('data-modal-open')
      );
    }});
  }});

  document.querySelectorAll('[data-modal-img]').forEach(el => {{
    el.addEventListener('click', () => {{
      openImgModal(
        el.getAttribute('data-modal-img'),
        el.getAttribute('data-modal-title')
      );
    }});
  }});

  modalCloseBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', e => {{ if (e.target === modal) closeModal(); }});
  window.addEventListener('keydown', e => {{ if (e.key === 'Escape' && !modal.hidden) closeModal(); }});
}})();
</script>
</body>
</html>
"""


# --------------------------------------------------------------------------- CLI
def main(argv: Optional[list[str]] = None) -> int:
    ap = argparse.ArgumentParser(
        description="Build an offline, one-page Study Hub (index.html) from a directory or hub.json."
    )
    ap.add_argument("source", help="Subject/output directory (auto-discovery) OR hub.json config")
    ap.add_argument("--out", required=True, help="Output HTML file path (e.g. index.html)")
    ap.add_argument("--title", default=None, help="Override hub title")
    ap.add_argument("--subtitle", default=None, help="Override hub subtitle")
    ap.add_argument("--subject", default=None, help="Subject badge label")
    ap.add_argument("--grade", default=None, help="Grade / term badge label")
    ap.add_argument("--round", dest="round_num", type=int, default=None, help="Round number (e.g. 1, 2)")
    ap.add_argument(
        "--theme",
        choices=["storybook", "dark_tech"],
        default=None,
        help="Initial visual theme (default: storybook)",
    )
    ap.add_argument(
        "--dir",
        dest="direction",
        choices=["rtl", "ltr"],
        default=None,
        help="Page layout direction (default: rtl or inferred)",
    )
    ap.add_argument(
        "--now",
        default=None,
        help="Date used for the Tonight panel (YYYY-MM-DD or ISO time; default: now)",
    )
    ap.add_argument(
        "--embed-fonts",
        action="store_true",
        help="Embed offline woff2 fonts as base64 data URIs for standalone single-file portability",
    )
    args = ap.parse_args(argv)

    src_path = Path(args.source).resolve()
    out_path = Path(args.out).resolve()
    out_path.parent.mkdir(parents=True, exist_ok=True)

    if src_path.is_dir():
        spec = auto_discover_spec(src_path, out_path, cli_dir=args.direction)
        spec_dir = src_path
    elif src_path.is_file():
        data = json.loads(src_path.read_text(encoding="utf-8"))
        if not isinstance(data, dict):
            print("ERROR: hub.json must be a top-level JSON object.", file=sys.stderr)
            return 1
        kind = str(data.get("kind") or "study_hub").lower()
        if kind not in ("study_hub", "hub"):
            print(f"ERROR: expected kind='study_hub', got {kind!r}.", file=sys.stderr)
            return 1
        spec_dir = src_path.parent
        # Optional auto-discovery merge when config requests it or omits media/pdfs
        if data.get("auto_discover"):
            auto = auto_discover_spec(spec_dir, out_path, cli_dir=args.direction or data.get("dir"))
            for key in ("hero_video", "study_app", "pdfs", "score", "next_round_note"):
                if not data.get(key) and auto.get(key):
                    data[key] = auto[key]
        spec = data
    else:
        print(f"ERROR: source path not found: {src_path}", file=sys.stderr)
        return 1

    # Apply CLI overrides
    if args.title is not None:
        spec["title"] = args.title
    if args.subtitle is not None:
        spec["subtitle"] = args.subtitle
    if args.subject is not None:
        spec["subject"] = args.subject
    if args.grade is not None:
        spec["grade"] = args.grade
    if args.round_num is not None:
        spec["round"] = args.round_num
    if args.theme is not None:
        spec["theme"] = args.theme
    if args.direction is not None:
        spec["dir"] = args.direction
        spec["lang"] = "ar" if args.direction == "rtl" else "en"

    # "Tonight" panel: only when an evidence.jsonl and the folder's skills are found (never an empty box).
    if spec.get("tonight") is not False and not isinstance(spec.get("tonight"), dict):
        tn_lang = str(spec.get("lang") or ("ar" if str(spec.get("dir") or "rtl").lower() != "ltr" else "en"))
        tn = tonight_data(spec_dir, now=args.now, lang=tn_lang)
        if tn:
            spec["tonight"] = tn
        else:
            spec.pop("tonight", None)
    elif spec.get("tonight") is False:
        spec.pop("tonight", None)

    spec = enrich_spec(spec, spec_dir, out_path)
    html_doc = render_hub_html(spec, out_path, embed_fonts=args.embed_fonts)
    out_path.write_text(html_doc, encoding="utf-8")

    pdf_count = len(spec.get("pdfs") or [])
    has_vid = bool(spec.get("hero_video"))
    has_app = bool(spec.get("study_app"))
    print(
        f"built {out_path} ({format_size(out_path.stat().st_size)}, "
        f"theme={spec.get('theme', 'storybook')}, dir={spec.get('dir', 'rtl')}, "
        f"video={'yes' if has_vid else 'no'}, app={'yes' if has_app else 'no'}, pdfs={pdf_count}, "
        f"tonight={'yes' if spec.get('tonight') else 'no'})"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
