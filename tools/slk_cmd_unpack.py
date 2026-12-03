"""slk.py unpack - read a .slkpack into a folder (contract section 10; part of slk_cmd_pack). Python 3.9 stdlib.

    python3 slk.py unpack <file.slkpack> [-o DIR] [--force]

Every limit of tools/slk_pack.py applies (path tricks, bombs, lying sizes refuse the whole file); nothing is written
outside DIR, and an existing file is never overwritten without --force.
"""
from __future__ import annotations

import argparse
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_lesson as L  # noqa: E402
import slk_pack as P  # noqa: E402


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("file", help="a .slkpack lesson file")
    p.add_argument("-o", "--out", default=None, help="folder to write into (default: ./<unit> of the lesson)")
    p.add_argument("--force", action="store_true", help="overwrite files that exist")


_SAFE_SEG = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]{0,63}\Z")


def default_folder(ident: object) -> str:
    """./<last part of the lesson id> when that is a plain name; the id comes from the file, so anything else ("..",
    ".", "", a number, a path) gives ./lesson: never a folder outside the current one."""
    seg = ident.split("/")[-1] if isinstance(ident, str) else ""
    return seg if _SAFE_SEG.match(seg) and seg.strip(".") else "lesson"


def run(args: argparse.Namespace) -> int:
    try:
        with open(args.file, "rb") as fh:
            data = fh.read()
    except OSError as exc:
        print("cannot read %s: %s" % (args.file, exc.strerror or exc))
        return 2
    if not P.is_zip(data):
        print("NOT OK: %s is not a .slkpack (zip) file. A plain lesson.json needs no unpacking." % args.file)
        return 1
    r = P.unzip(data, "lesson")
    if not r["ok"]:
        print("NOT OK: the file was refused: " + "; ".join("%s %s" % (e["code"], e["path"]) for e in r["errors"]))
        return 1
    if "lesson.json" not in r["files"]:
        print("NOT OK: there is no lesson.json in the file.")
        return 1
    parsed = L.parse(P.from_utf8(r["files"]["lesson.json"]) or "")
    les = parsed["value"] if parsed["ok"] and isinstance(parsed["value"], dict) else {}
    out = os.path.abspath(args.out or default_folder(les.get("id")))
    targets = {}
    for path in r["files"]:
        full = os.path.abspath(os.path.join(out, *path.split("/")))
        if os.path.commonpath([out, full]) != out:
            print("NOT OK: %s would land outside %s" % (path, out))
            return 1
        targets[path] = full
    clash = [p for p, f in targets.items() if os.path.exists(f)]
    if clash and not args.force:
        print("NOT OK: these files exist already (use --force to replace them): " + ", ".join(sorted(clash)))
        return 1
    for path, full in sorted(targets.items()):
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "wb") as fh:
            fh.write(r["files"][path])
    for s in r["skipped"]:
        print("  skipped: %s (%s)" % (s["path"], s["code"]))
    print("Wrote %d file(s) into %s" % (len(targets), out))
    return 0


COMMAND = {"name": "unpack", "help": "read a .slkpack lesson file into a folder", "args": _add_args, "run": run}
