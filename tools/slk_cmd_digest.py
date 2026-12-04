"""slk.py digest - a folder of all the child's materials (book PDFs, activity books, exam photos, the teacher's list)
into KIT/library/ (contract section 8.14). Python 3.9 stdlib only; nothing to install.

    python3 slk.py digest <folder> [--force] [--json]
    python3 slk.py digest --look <source>:<pages>          readable pictures of at most 6 pages (library/look/)

digest walks the folder, leaves out identical files and the same photo sent twice, finds each file's subject and
kind from the folder and file names (ar/fr/en), counts each PDF's pages, and writes library/library.json and the
contact sheets (library/sheets/: 20 numbered pages or 12 numbered photos per picture) to LOOK at. The parent's files
are never copied. Run again: unchanged files are skipped. Last line: DIGEST OK … or DIGEST NOT OK: …
"""
from __future__ import annotations

import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_library as LB  # noqa: E402


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("folder", nargs="?", default=None, help="the folder with the books, activity books and exams")
    p.add_argument("--look", metavar="SOURCE:PAGES", default=None,
                   help="readable pictures of a few pages (e.g. history-book:3-4) in library/look/")
    p.add_argument("--force", action="store_true", help="read every file and redo every contact sheet")
    p.add_argument("--json", action="store_true", help="print the result as JSON")


def run(args: argparse.Namespace) -> int:
    if args.look:
        r = LB.look(args.look)
        if args.json:
            print(json.dumps(r, ensure_ascii=False, indent=1))
        else:
            for f in r["files"]:
                print("  %s" % f)
            if not r["ok"]:
                print(r["note"] + (("\n    fix: " + r["fix"]) if r.get("fix") else ""))
            print("LOOK OK %d page(s): open them to read" % len(r["files"]) if r["ok"] else "LOOK NOT OK")
        return 0 if r["ok"] else 1
    if not args.folder:
        sys.stderr.write("Name the folder: python3 slk.py digest <folder with the books and exams>\n")
        return 2
    lines = []
    say = lines.append if args.json else print
    res = LB.digest(args.folder, force=args.force, say=say)
    out = LB.report(res)
    if args.json:
        print(json.dumps({"ok": res["ok"], "problems": res["problems"], "library": os.path.join(LB.lib_dir(), "library.json"),
                          "manifest": res["manifest"], "log": lines + out}, ensure_ascii=False, indent=1))
    else:
        print("\n".join(out))
    return 0 if res["ok"] else 1


COMMAND = {"name": "digest", "help": "a folder of books, exams and the teacher's list -> library/ (contact sheets, library.json)",
           "args": _add_args, "run": run}
