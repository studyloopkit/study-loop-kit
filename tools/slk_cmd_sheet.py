"""slk.py sheet - a sheet alone, with its key, as a page that prints (contract section 8.13). Python 3.9 stdlib only.

    python3 slk.py sheet <lesson.json> [--recipe check|review] [--seed S] [-o FILE] [--pdf]

recipe "check" (default): the diagnostic test of the loop, one question per skill of the lesson (the app's
"print the check" sheet), written as check.html beside the lesson; "review": a practice sheet (sheet.html). The page
holds the child's pages, then the parent's guide and answer key. --pdf prints them with a Chromium browser already on
the computer (nothing installed) as two files: <name>.pdf (the child's pages only) and <name>-key.pdf (the key). No
browser: the .html page prints from any browser (Print, then Save as PDF); add ?part=sheet or ?part=key to its address
to print one part. The seed is printed in every footer (#seed): the same seed draws the same sheet again.
"""
from __future__ import annotations

import argparse
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_cmd_summary as SUM  # noqa: E402


def make(lesson: str, recipe: str = "check", seed=None, out=None, pdf: bool = False, say=print) -> dict:
    """-> {"ok", "html", "pdf", "key_pdf", "seed", "note"}"""
    w = SUM.write_page(lesson, out, seed, mode="sheet", recipe=recipe)
    res = {"ok": w["ok"], "html": w.get("html"), "pdf": None, "key_pdf": None, "seed": w.get("seed"), "note": w.get("error") or "",
           "weights": w.get("weights")}
    if not w["ok"]:
        return res
    if pdf:
        stem = os.path.splitext(w["html"])[0]
        r = SUM.to_pdf(w["html"], [(stem + ".pdf", "part=sheet"), (stem + "-key.pdf", "part=key")])
        if stem + ".pdf" in r["files"]:
            res["pdf"] = stem + ".pdf"
        if stem + "-key.pdf" in r["files"]:
            res["key_pdf"] = stem + "-key.pdf"
        res["note"] = r["note"]
        res["ok"] = r["ok"] or r["note"].startswith("no Chromium")
    return res


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("lesson", help="lesson file (lesson.json or *.lesson.json)")
    p.add_argument("--recipe", choices=["check", "review"], default="check",
                   help="check: the diagnostic test, one question per skill (default); review: a practice sheet")
    p.add_argument("--seed", default=None, help="the sheet's seed (default: a fresh one; printed)")
    p.add_argument("-o", "--out", default=None, help="the page to write (default: check.html or sheet.html beside the lesson)")
    p.add_argument("--pdf", action="store_true", help="also <name>.pdf (child's pages) and <name>-key.pdf (the key)")


def run(args: argparse.Namespace) -> int:
    if args.seed and not re.match(r"^[A-Za-z0-9._-]{1,40}$", args.seed):
        sys.stderr.write("--seed: letters, digits, . _ - only (at most 40)\n")
        return 2
    r = make(args.lesson, args.recipe, args.seed, args.out, args.pdf)
    if not r["html"]:
        sys.stderr.write(r["note"] + "\n")
        return 1
    print("wrote %s (seed %s)" % (r["html"], r["seed"]))
    for k in ("pdf", "key_pdf"):
        if r[k]:
            print("wrote %s" % r[k])
    if args.pdf and not r["pdf"]:
        print("No PDF: %s." % r["note"])
    return 0 if r["ok"] else 1


COMMAND = {"name": "sheet", "help": "a sheet alone with its key (default: the diagnostic check test), page + optional PDFs",
           "args": _add_args, "run": run}
