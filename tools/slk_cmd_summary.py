"""`python3 slk.py summary <lesson.json> [-o FILE] [--seed S]`: the lesson summary + a practice sheet + its key, as
one static HTML page that prints to PDF from any browser (contract §8.9). Python 3.9, standard library only.

The page carries the app's own scripts (core, the lesson's components, the paper shell, app/core/summary.js,
app/ui/summary.js), app.css and the fonts, inlined: no install, no network, no headless browser. When it opens, the
browser lays out the A4 pages exactly as the app's "Download as PDF" does: the summary «مُلَخَّصُ الدَّرْس», then a
practice sheet (the paper shell's review recipe, with the seed printed here: the same file always prints the same
sheet), then its answer key on a page of its own. The parent presses Print and picks «حفظ بصيغة PDF» / Save as PDF.

Pictures next to the lesson file (an item's "media" or a label_image picture, png/jpg/gif/webp up to 2 MB) are
embedded; a missing one is described in words (media) or its question is left off the sheet (label_image).
"""
from __future__ import annotations

import argparse
import base64
import os
import random
import re
import sys
import time
from typing import Any, Dict, List

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_film as F  # noqa: E402  (the film pages' inlining helpers: _read, components_js, script_json, load_lesson)

PAGE_SCRIPTS = ["app/core/slk.js", "app/core/schema.js", "app/core/lesson.js", "app/core/evidence.js",
                "app/core/compare.js", "app/core/kit.js", "app/core/scheduler.js", "app/core/summary.js",
                "app/components.js", "app/ui/i18n.js", "app/ui/paper.js", "app/ui/summary.js"]
FONTS = [("Readex", "300 700", "readex-arabic-400.woff2", "woff2", ""),
         ("Readex", "300 700", "readex-latin-400.woff2", "woff2",
          "U+0000-00FF, U+0131, U+0152-0153, U+02C6, U+2000-206F, U+20AC, U+2122"),
         ("Baloo", "700", "baloo-arabic-700.woff2", "woff2", ""),
         ("Scheherazade", "400", "ScheherazadeNew-Regular.ttf", "truetype", "")]
PICTURE = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp"}
MAX_PICTURE = 2 * 1024 * 1024
WORDS = {"ar": ("مُلَخَّصُ الدَّرْس", "طِباعَة"), "fr": ("Résumé de la leçon", "Imprimer"), "en": ("Lesson summary", "Print")}


def _esc(s: Any) -> str:
    return (str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")
            .replace("'", "&#39;"))


def _font_css() -> str:
    out = []
    for fam, weight, name, fmt, rng in FONTS:
        p = os.path.join(ROOT, "assets", "fonts", name)
        if not os.path.isfile(p):
            continue
        with open(p, "rb") as fh:
            b64 = base64.b64encode(fh.read()).decode("ascii")
        mime = "font/woff2" if fmt == "woff2" else "font/ttf"
        out.append('@font-face{font-family:"%s";src:url(data:%s;base64,%s) format("%s");font-weight:%s;font-display:swap;%s}'
                   % (fam, mime, b64, fmt, weight, ("unicode-range:%s;" % rng) if rng else ""))
    return "\n".join(out)


def _app_css() -> str:
    """app.css without its @font-face rules (their addresses point into the kit; the page embeds its fonts)."""
    css = F._read("app/app.css")
    return re.sub(r"@font-face\s*\{[^}]*\}\s*", "", css)


def pictures(lesson: Dict[str, Any], folder: str) -> Dict[str, str]:
    """{path: data URL} for the pictures the lesson's items name that sit next to the lesson file (safe paths only)."""
    out: Dict[str, str] = {}
    base = os.path.realpath(folder)
    for it in lesson.get("items") or []:
        if not isinstance(it, dict):
            continue
        names = []
        if isinstance(it.get("media"), dict) and isinstance(it["media"].get("image"), str):
            names.append(it["media"]["image"])
        if isinstance(it.get("image"), str):
            names.append(it["image"])
        for rel in names:
            if rel in out or not rel or rel.startswith(("/", "\\")) or ".." in rel.split("/") or "\\" in rel:
                continue
            ext = os.path.splitext(rel)[1].lower()
            p = os.path.realpath(os.path.join(base, rel))
            if ext not in PICTURE or not p.startswith(base + os.sep) or not os.path.isfile(p):
                continue
            if os.path.getsize(p) > MAX_PICTURE:
                continue
            with open(p, "rb") as fh:
                out[rel] = "data:%s;base64,%s" % (PICTURE[ext], base64.b64encode(fh.read()).decode("ascii"))
    return out


def page(lesson: Dict[str, Any], seed: str, now: str, assets: Dict[str, str]) -> str:
    lang = lesson.get("lang") if lesson.get("lang") in WORDS else "ar"
    direction = lesson.get("dir") if lesson.get("dir") in ("rtl", "ltr") else ("rtl" if lang == "ar" else "ltr")
    used = sorted(set(it.get("type") for it in (lesson.get("items") or [])
                      if isinstance(it, dict) and isinstance(it.get("type"), str)))
    texts = [(rel, F.components_js(used) if rel == "app/components.js" else F._read(rel)) for rel in PAGE_SCRIPTS]
    scripts = "\n".join("<script>/* %s */\n%s</script>" % (rel, F._safe_script(src)) for rel, src in texts)
    kicker, print_word = WORDS[lang]
    title = "%s — %s" % (lesson.get("title") or lesson.get("id") or "", kicker)
    data = {"lesson": lesson, "seed": seed, "now": now, "assets": assets}
    return """<!doctype html>
<html lang="%s" dir="%s">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Study Loop Kit (python3 slk.py summary)">
<meta name="color-scheme" content="light">
<title>%s</title>
<style>%s
%s</style>
</head>
<body class="smu-page" data-view="paper">
<main id="view-paper" class="view">
  <div class="paper-bar">
    <button type="button" class="btn btn-small btn-primary" id="btn-paper-print">%s</button>
    <p class="hint" id="print-hint"></p>
    <p class="error" id="paper-problems" role="status" hidden></p>
  </div>
  <div id="paper-pages" class="paper-pages"></div>
</main>
<noscript><p style="padding:16px">JavaScript is needed to lay out the pages. · يَحْتاجُ المِلَفُّ إِلى JavaScript.</p></noscript>
<script>window.SLK_SUMMARY_PAGE = %s;</script>
%s
</body>
</html>
""" % (_esc(lang), _esc(direction), _esc(title), _font_css(), _app_css(), _esc(print_word),
       F.script_json(data), scripts)


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("lesson", help="lesson file (lesson.json or *.lesson.json)")
    p.add_argument("-o", "--out", default=None, help="the page to write (default: <lesson folder>/summary.html)")
    p.add_argument("--seed", default=None, help="the practice sheet's seed (default: a fresh one; printed)")


def run(args: argparse.Namespace) -> int:
    got = F.load_lesson(args.lesson)
    lesson = got["lesson"]
    if not lesson:
        sys.stderr.write(got["error"] + "\n")
        return 1
    if not lesson.get("items"):
        sys.stderr.write("the lesson has no item the app can show (python3 slk.py check %s)\n" % args.lesson)
        return 1
    # a lesson that loads with problems (a "summary" over 400 letters, a missing field): the page is still written (the
    # summary cuts what is too long), but the parent's assistant sees what to fix first
    try:
        with open(args.lesson, encoding="utf-8") as fh:
            chk = F.L.load(fh.read(), F.registry())
        errs = [e for e in (chk.get("errors") or []) if isinstance(e, dict)]
        rej = [r for r in (chk.get("rejected") or []) if isinstance(r, dict)]
    except (OSError, UnicodeDecodeError):
        errs, rej = [], []
    if errs or rej:
        sys.stderr.write("warning: the lesson has problems (python3 slk.py check %s); the page shows what loads:\n" % args.lesson)
        for e in errs[:6]:
            sys.stderr.write("  - %s: expected %s; got %s\n" % (e.get("path") or "(lesson)", e.get("expected"), e.get("got")))
        if rej:
            sys.stderr.write("  - %d item(s) left out: %s\n" % (len(rej), ", ".join(str(r.get("id")) for r in rej[:8])))
    seed = args.seed if args.seed else "pdf-" + "".join(random.SystemRandom().choice("0123456789abcdefghijklmnopqrstuvwxyz")
                                                      for _ in range(4))
    if not re.match(r"^[A-Za-z0-9._-]{1,40}$", seed):
        sys.stderr.write("--seed: letters, digits, . _ - only (at most 40)\n")
        return 2
    now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    folder = os.path.dirname(os.path.abspath(args.lesson))
    out = args.out or os.path.join(folder, "summary.html")
    html = page(lesson, seed, now, pictures(lesson, folder))
    try:
        with open(out, "w", encoding="utf-8") as fh:
            fh.write(html)
    except OSError as exc:
        sys.stderr.write("cannot write %s: %s\n" % (out, exc))
        return 1
    print("wrote %s (%d KB; practice sheet seed %s)" % (out, len(html.encode("utf-8")) // 1024, seed))
    print("Open it in a browser, press Print and choose \"Save as PDF\": the summary, a practice sheet, then its answer key.")
    return 0


COMMAND = {"name": "summary", "help": "the lesson summary + a practice sheet + its key, as a page that prints to PDF",
           "args": _add_args, "run": run}
