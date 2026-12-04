"""slk.py exam - a mock exam for a subject, in the real exam's format (contract section 8.17). Python 3.9 stdlib only.

    python3 slk.py exam <subject> [--seed S] [--pdf] [-o FILE] [--json]

Assembled from the subject's ready lessons (KIT/subjects/<subject>/<unit>/lesson.json, the plan's order, its lessons
not on the exam left out): their own items, the kinds of the plan's subject "exam" {"formats", "minutes", "points",
"exercises", "level"} (or "exam_formats"; defaults: 45 minutes, 10 points), plus the optional small exam file
subjects/<subject>/exam.json (python3 slk.py card exam). Writes subjects/<subject>/exam.html; --pdf: exam.pdf (the
child's pages) and exam-key.pdf (how to give it, the marking scheme, the key). The seed is printed in the footer: the
same seed draws the same exam again.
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

import slk_papers as P  # noqa: E402


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("subject", help="the subject's folder name in subjects/ (history, science, islamic…)")
    p.add_argument("--seed", default=None, help="the exam's seed (default: a fresh one; printed)")
    p.add_argument("--pdf", action="store_true", help="also exam.pdf and exam-key.pdf with a Chromium browser already here")
    p.add_argument("-o", "--out", default=None, help="the page to write (default: subjects/<subject>/exam.html)")
    p.add_argument("--json", action="store_true", help="print the result as JSON")


def run(args: argparse.Namespace) -> int:
    if not re.match(r"^[a-z0-9][a-z0-9_-]{0,40}$", args.subject or ""):
        sys.stderr.write("subject: the folder name in subjects/ (a-z, 0-9, -)\n")
        return 2
    r = P.exam(args.subject, seed=args.seed, out=args.out, pdf=args.pdf)
    if args.json:
        print(json.dumps(r, ensure_ascii=False, indent=1))
        return 0 if r["ok"] else 1
    for p in r["problems"]:
        print("  - " + p)
    if not r["html"]:
        print("EXAM NOT OK: " + r["note"])
        return 1
    print("wrote %s (%d exercises: %s; %d minutes; seed %s)" % (r["html"], r["exercises"], ", ".join(r["kinds"]),
                                                                 r["minutes"], r["seed"]))
    for k in ("pdf", "key_pdf"):
        if r[k]:
            print("wrote %s" % r[k])
    if args.pdf and not r["pdf"]:
        print("No PDF: %s. The .html page prints from any browser (?part=sheet or ?part=key)." % r["note"])
    print("EXAM OK" if r["ok"] and not r["problems"] else "EXAM OK (fix the exam.json lines above)" if r["ok"] else "EXAM NOT OK")
    return 0 if r["ok"] else 1


COMMAND = {"name": "exam", "help": "a mock exam for a subject in the real exam's format, with its key: page + optional PDFs",
           "args": _add_args, "run": run}
