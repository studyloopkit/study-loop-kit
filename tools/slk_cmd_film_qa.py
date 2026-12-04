"""slk.py film-qa - the film's quality pass, frame by frame (contract section 8.21). Python 3.9 stdlib only.

    python3 slk.py film-qa <film.html | film.json | unit folder> [--moments N] [--json]

With a Chromium browser (nothing installed), the film page is opened with ?qa=1: each beat is drawn at N moments
(default 12) as the MP4 export draws it (1920 x 1080) and measured in the page (app/ui/film.js qaMeasure, qaCaption).
It fails (exit 1) on what a child would see as a broken or unreadable film:

    empty_board   a beat whose board shows nothing (no picture, no words but a heading) for more than a quarter of the
                  time its narration plays (a recap on an empty card, a column waiting for its card)
    dashed        an empty dashed frame on the stage (a placeholder for a part not there yet)
    small_text    words drawn smaller than 18 px on the 1080p frame (the brand mark left out)
    caption       the caption band under the stage smaller than 30 px or with a contrast under 7:1 (every look)
    answer_leak   a question's answer (a filled gap, the right option's tick, a verdict, a joining line, a card placed:
                  components mark them data-ans, or a right / wrong card) visible before its moment: the question
                  flow's answer (answer_reveal), or a question part's own answer step (app/core/filmstage.js asking)

These are the kit's own drawing rules (layouts, effects, looks): a finding is a kit problem to report, not a reason to
rewrite the lesson. Exit 0 = OK, 1 = FAIL, 2 = no film page or no browser.
"""
from __future__ import annotations

import argparse
import html as HTML
import json
import os
import re
import sys
from typing import Any, Dict, List, Optional

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

EMPTY_SHARE = 0.25   # the board may be empty at most a quarter of the narration (its first moment: the beat's cut)
MIN_BODY = 4         # no picture and fewer letters than this outside a heading: an empty board (a heading alone, or
                     # nothing); a statement, an option, a card, a row or a title is content however short
MIN_TEXT_PX = 18     # app/ui/film.js QA_MIN: the smallest words on the 1080p frame
MIN_CAPTION_PX = 30
MIN_CONTRAST = 7.0


def page_of(target: str) -> Optional[str]:
    """The film page for a film.html, a film.json (its .html beside it) or a unit folder."""
    if os.path.isdir(target):
        target = os.path.join(target, "film.html")
    elif target.endswith(".json"):
        target = target[:-5] + ".html"
    return target if os.path.isfile(target) else None


def findings(report: Dict[str, Any]) -> List[Dict[str, Any]]:
    """The findings of the page's report ({look, beats: [{beat, samples: [{content, pics, small, dashed, said}]}],
    caption: {px, contrast}}): pure, so the rules are tested without a browser."""
    out: List[Dict[str, Any]] = []

    def add(beat: Optional[str], rule: str, note: str) -> None:
        out.append({"beat": beat, "rule": rule, "note": note})

    for row in report.get("beats") or []:
        bid = str(row.get("beat"))
        samples = [s for s in row.get("samples") or [] if isinstance(s, dict)]
        said = [s for s in samples if s.get("said", True)] or samples
        empty = [s for s in said if not s.get("pics") and not s.get("cards") and int(s.get("body", s.get("content")) or 0) < MIN_BODY]
        if said and len(empty) / float(len(said)) > EMPTY_SHARE:
            add(bid, "empty_board", "the board is empty for %d%% of the narration (at %s of the beat)" % (
                round(100.0 * len(empty) / len(said)), ", ".join("%.2f" % float(s.get("u") or 0) for s in empty[:5])))
        # an answer shown before its moment: a question part still asking (the flow's thinking time, or before its
        # own answer step) whose answers (a filled gap, a tick, a verdict, a line, a placed card) are visible
        leaks = []
        for s in samples:
            asking = [str(j) for j in s.get("asking") or []]
            ans = s.get("ans") or {}
            hit = [k for k in asking if int(ans.get(k) or 0) > 0] or (["?"] if asking and int(ans.get("?") or 0) > 0 else [])
            if hit:
                leaks.append((float(s.get("u") or 0), hit[0]))
        if leaks:
            add(bid, "answer_leak", "an answer shows before its moment (part %s, at %s of the beat)" % (
                int(leaks[0][1]) + 1 if leaks[0][1].isdigit() else "?", ", ".join("%.2f" % u for u, _ in leaks[:5])))
        dashed = [d for s in samples for d in s.get("dashed") or []]
        if dashed:
            add(bid, "dashed", "an empty dashed frame (%dx%d px) waits on the stage" % (dashed[0].get("w", 0), dashed[0].get("h", 0)))
        small: Dict[str, float] = {}
        seen: Dict[str, int] = {}
        for i, s in enumerate(samples):
            for t in s.get("small") or []:
                try:
                    px = float(t.get("px"))
                except (TypeError, ValueError):
                    continue
                if px < MIN_TEXT_PX:
                    key = str(t.get("text") or "")
                    small[key] = min(px, small.get(key, px))
                    # a badge caught once while it pops in is not small text: small at the end, or twice
                    seen[key] = seen.get(key, 0) + (2 if i == len(samples) - 1 else 1)
        small = {k: v for k, v in small.items() if seen.get(k, 0) >= 2}
        if small:
            worst = sorted(small.items(), key=lambda kv: kv[1])[:3]
            add(bid, "small_text", "words smaller than %d px at 1080p: %s" % (
                MIN_TEXT_PX, "; ".join("«%s» %.1f px" % (k, v) for k, v in worst)))
    cap = report.get("caption") or {}
    try:
        px, ratio = float(cap.get("px") or 0), float(cap.get("contrast") or 0)
    except (TypeError, ValueError):
        px, ratio = 0.0, 0.0
    if cap and (px < MIN_CAPTION_PX or ratio < MIN_CONTRAST):
        add(None, "caption", "the caption band in the look %s: %.0f px, contrast %.1f:1 (at least %d px and %.0f:1)" % (
            report.get("look"), px, ratio, MIN_CAPTION_PX, MIN_CONTRAST))
    return out


def run_qa(target: str, moments: int = 12) -> Dict[str, Any]:
    import slk_chromium as C
    page = page_of(target)
    res: Dict[str, Any] = {"ok": False, "page": page, "findings": [], "note": "", "beats": 0}
    if not page:
        res["note"] = "no film page (film.html) for %s" % target
        return res
    if not C.find():
        res["note"] = "no Chromium browser on this computer"
        return res
    d = C.dom(page, "qa=1&moments=%d" % moments, budget_ms=20000)
    m = re.search(r'<pre[^>]*id="fu-qa-report"[^>]*>(.*?)</pre>', d.get("html") or "", re.S)
    if not m:
        res["note"] = "the film page made no report (%s)" % (d.get("note") or "a script error or a page that never settled")
        return res
    try:
        report = json.loads(HTML.unescape(m.group(1)))
    except ValueError:
        res["note"] = "the film page's report cannot be read"
        return res
    res["report"] = report
    res["beats"] = len(report.get("beats") or [])
    res["findings"] = findings(report)
    res["ok"] = not res["findings"]
    return res


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("film", help="film.html, film.json or the unit folder")
    p.add_argument("--moments", type=int, default=12, help="moments measured per beat (4-40, default 12)")
    p.add_argument("--json", action="store_true", help="print one JSON object")


def run(args: argparse.Namespace) -> int:
    res = run_qa(args.film, max(4, min(40, args.moments)))
    if args.json:
        res.pop("report", None)
        print(json.dumps(res, ensure_ascii=False, indent=1))
    else:
        if res["note"]:
            print("No quality pass: %s." % res["note"])
        for f in res["findings"]:
            print("  FAIL %s%s: %s" % (f["rule"], (" (" + f["beat"] + ")") if f["beat"] else "", f["note"]))
        if not res["note"]:
            print("%d beats measured. %s" % (res["beats"], "OK" if res["ok"] else "FAIL"))
    if res["note"]:
        return 2
    return 0 if res["ok"] else 1


COMMAND = {"name": "film-qa", "help": "the film frame by frame: empty boards, empty dashed frames, small words, the caption",
           "args": _add_args, "run": run}
