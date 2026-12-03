"""slk.py registry - the shared lessons' index, gallery and coverage board (plan section 8). Python 3.9 stdlib only.

    python3 slk.py registry build    check every packs/<country>/<grade>/<subject>/<unit>/lesson.json (the checks of
                                     `slk pack check` plus the folder, licence and curriculum rules) and write
                                     packs/index.json, site/index.html and site/coverage.html (tools/slk_registry.py)
    python3 slk.py registry check    the same checks; exit 1 when a lesson fails or a generated file is stale
    python3 slk.py registry files    the files of packs/ that may be published, one per line (the Pages workflow
                                     copies only these: never a page, a script, an SVG or a link)

Both exit 1 when a lesson or a curriculum profile has an error. A lesson with an error is left out of the index.
"""
from __future__ import annotations

import argparse
import os
import sys
from typing import Any, Dict, List

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_registry as R  # noqa: E402


def _print(items: List[Dict[str, str]], word: str) -> None:
    for x in items:
        print("  %s %s %s: %s" % (word, x["where"], x["code"], x["detail"]))


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("action", choices=["build", "check", "files"],
                   help="build: write the index and pages; check: verify them; files: what may be published")
    p.add_argument("--root", default=R.ROOT, help=argparse.SUPPRESS)


def run(args: argparse.Namespace) -> int:
    root = os.path.realpath(args.root)
    if args.action == "files":
        for f in R.publish_files(root):
            print(f)
        return 0
    res = R.build(root)
    _print(res["errors"], "ERROR")
    _print(res["warnings"], "warning")
    n = len(res["index"]["packs"])
    print("Lessons: %d found, %d in the index." % (res["packs"], n))
    if not res["config"]["repo"]:
        print("note: app/config.js has no repo yet: \"Offer this lesson\" and \"Report a mistake\" copy a text "
              "instead of opening the issue form.")
    status = 1 if res["errors"] else 0
    if args.action == "build":
        changed = R.write(root, res["texts"])
        print("Wrote %s." % ", ".join(changed) if changed else "Nothing changed.")
    else:
        old = R.stale(root, res["texts"])
        if old:
            print("STALE: %s. Run: python3 slk.py registry build" % ", ".join(old))
            status = 1
    print("OK" if status == 0 else "NOT OK")
    return status


COMMAND = {"name": "registry", "help": "the shared lessons: 'registry build' writes packs/index.json and site/; "
                                       "'registry check' fails when they are stale or a lesson fails",
           "args": _add_args, "run": run}
