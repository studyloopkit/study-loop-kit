"""slk.py review - the subject's review film, assembled from its lesson films (contract section 8.20). Python 3.9
stdlib only. No new writing: the lessons' own beats, items and recorded clips, the mock exam's exercises and a few
fixed sentences.

    python3 slk.py review <subject> [--intro TEXT] [--outro TEXT] [--no-voice] [--no-frames] [--json]

The film: the map of the parts -> each ready lesson (the plan's order, the exam's lessons first) as a part: its
explain beats (picture, rule, trick) and at most 2 practice beats -> the mock exam (subjects/<s>/exam.html; made when
missing): each exercise as on paper with the thinking time -> the pause card -> the key, each answer with «made a
mistake? go back to part N» -> the recap (each part's rule) and a stamp. Writes subjects/<s>/review/film.html (+
film.json, review-lesson.json, review-script.json, youtube-chapters.txt, frames/sheet.png: LOOK at it). Voice as
`make`: a key in KIT/.env records the new lines; a line a lesson film already recorded reuses its clip. Allow it 10
minutes. Last line: REVIEW OK <film.html> or REVIEW NOT OK: <why>. Exit 0 / 1.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_review as RV  # noqa: E402


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("subject", help="the subject's folder name in subjects/ (science, history…)")
    p.add_argument("--intro", default=None, help="the opening line (default: one made from the subject's name)")
    p.add_argument("--outro", default=None, help="the closing line (default: good luck in the exam)")
    p.add_argument("--no-voice", action="store_true", help="do not record new lines even when a key exists")
    p.add_argument("--no-frames", action="store_true", help="no stills (sheet.png), even with a browser")
    p.add_argument("--env", metavar="FILE", default=None, help="a .env file with GEMINI_API_KEY (default: KIT/.env)")
    p.add_argument("--json", action="store_true", help="print one JSON object")


def run(args: argparse.Namespace) -> int:
    sub = re.sub(r"^(.*[\\/])?subjects[\\/]", "", str(args.subject or "")).strip("/\\")
    if not re.match(r"^[a-z0-9][a-z0-9_-]{0,40}$", sub):
        sys.stderr.write("subject: the folder name in subjects/ (a-z, 0-9, -)\n")
        return 2
    lines = []
    say = (lambda s: lines.append(s)) if args.json else print
    r = RV.build(sub, RV.ROOT, args.intro, args.outro, voice=not args.no_voice, frames=not args.no_frames, env=args.env, say=say)
    if args.json:
        r = dict(r, lines=lines)
        print(json.dumps(r, ensure_ascii=False, indent=1, default=str))
        return r["code"]
    chk = r.get("check")
    if chk:
        for f in chk["findings"]:
            print("  %s %s%s: %s\n    fix: %s" % ("FAIL" if f["level"] == "fail" else "warning", f["rule"],
                                                 (" (" + f["beat"] + ")") if f["beat"] else "", f["note"], f["fix"]))
    if r.get("film_html"):
        import slk_film as F
        print("Review film: %d parts, %d exam exercises, %d beats, %s; chapters: %s" % (
            r["parts"], r["exercises"], r["beats"], F.minutes(r["seconds"]), RV._show(r["chapters_file"], RV.ROOT)))
        for c in r["chapters"]:
            print("  %s %s" % (RV.stamp(c["at"]), c["title"]))
        if chk and chk.get("frames"):
            print("LOOK at %s before saying the review film is ready." % RV._show(chk["frames"][0], RV.ROOT))
    try:
        import slk_revision as REV
        if REV.build(RV.ROOT).get("ok"):
            print("READY revision page: %s" % RV._show(REV.page_path(RV.ROOT), RV.ROOT))
    except Exception:  # the revision page never stops the film
        pass
    if r["ok"]:
        print("REVIEW OK %s" % RV._show(r["film_html"], RV.ROOT))
        return 0
    print("REVIEW NOT OK: %s" % (r["note"] or "fix the FAIL lines above (the lesson's own film, then make it and "
                                 "review again)"))
    return 1


COMMAND = {"name": "review", "help": "the subject's review film from its lesson films: parts, mock exam, pause, key, recap",
           "args": _add_args, "run": run}
