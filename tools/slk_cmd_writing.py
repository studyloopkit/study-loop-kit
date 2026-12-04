"""slk.py writing - the tracing and writing sheet of a lesson the teacher wants written («مكتوبة»; contract 8.17).
Python 3.9 stdlib only.

    python3 slk.py writing <lesson.json> [--pdf] [-o FILE]

Grey letters to trace, writing lines, a short checklist: the lesson's Qur'an verses (quran items, task write: the
kit's verified text), its texts to copy, else its key definitions. `make` writes it by itself for a lesson whose plan
requirements say it is written. Writes writing.html beside the lesson; --pdf: writing.pdf.
"""
from __future__ import annotations

import argparse
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_papers as P  # noqa: E402


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("lesson", help="lesson file (lesson.json)")
    p.add_argument("--pdf", action="store_true", help="also writing.pdf with a Chromium browser already here")
    p.add_argument("-o", "--out", default=None, help="the page to write (default: writing.html beside the lesson)")


def run(args: argparse.Namespace) -> int:
    r = P.writing(args.lesson, out=args.out, pdf=args.pdf)
    if not r["html"]:
        print("WRITING NOT OK: " + r["note"])
        return 1
    print("wrote %s (%d parts: %s)" % (r["html"], r["items"], ", ".join(r["kinds"])))
    if r["pdf"]:
        print("wrote %s" % r["pdf"])
    elif args.pdf:
        print("No PDF: %s. The .html page prints from any browser." % r["note"])
    return 0 if r["ok"] else 1


COMMAND = {"name": "writing", "help": "the tracing and writing sheet of a lesson the teacher wants written, page + optional PDF",
           "args": _add_args, "run": run}
