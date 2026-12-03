"""slk.py ci - every check CI runs, in one command (.github/workflows/ci.yml calls it). Python 3.9 stdlib only.

    python3 slk.py ci           run them all; exit 1 when any fails (all run, so one report shows every problem)
    python3 slk.py ci --list    print the steps without running them

Steps: the Node tests, the Python tests, `bundle --check` (app/components.js is current), `registry check` (the
shared lessons' index and pages are current, every lesson passes), `film-gallery --check` (site/film.html is current),
`guides --check` (guides/*.html match the Markdown guides),
and `check` + `pack check` of every shared lesson.
Node is required: without it the step fails with a clear line (CI installs Node 20).
"""
from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
import time
from typing import List, Tuple

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)


def steps(root: str = ROOT) -> List[Tuple[str, List[str]]]:
    import slk_registry as R
    py = sys.executable or "python3"
    slk = os.path.join(root, "slk.py")
    node = shutil.which("node") or "node"
    out: List[Tuple[str, List[str]]] = [
        ("node tests", [node, os.path.join("tests", "run.mjs")]),
        ("python tests", [py, "-m", "unittest", "discover", "tests"]),
        ("bundle --check", [py, slk, "bundle", "--check"]),
        ("registry check", [py, slk, "registry", "check"]),
        ("film-gallery --check", [py, slk, "film-gallery", "--check"]),
        ("guides --check", [py, slk, "guides", "--check"]),
    ]
    rels, _ = R.find_packs(root)
    for rel in rels:
        path = os.path.join("packs", *rel.split("/"))
        out.append(("check " + "packs/" + rel, [py, slk, "check", path]))
        out.append(("pack check " + "packs/" + rel, [py, slk, "pack", "check", path]))
    return out


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("--list", action="store_true", help="print the steps only")


def run(args: argparse.Namespace) -> int:
    todo = steps(ROOT)
    if args.list:
        for name, cmd in todo:
            print("%s: %s" % (name, " ".join(cmd)))
        return 0
    failed = []
    for name, cmd in todo:
        print("== %s" % name)
        sys.stdout.flush()
        if cmd[0] == "node" and shutil.which("node") is None:
            print("node is not installed: install Node 18 or newer to run the JavaScript tests.")
            failed.append(name)
            continue
        t0 = time.time()
        code = subprocess.call(cmd, cwd=ROOT)
        print("-- %s: %s (%.1f s)" % (name, "ok" if code == 0 else "FAILED (exit %d)" % code, time.time() - t0))
        if code != 0:
            failed.append(name)
    print("")
    if failed:
        print("ci: FAILED: " + ", ".join(failed))
        return 1
    print("ci: all %d steps passed" % len(todo))
    return 0


COMMAND = {"name": "ci", "help": "run every check CI runs (tests, bundle --check, registry check, every lesson)",
           "args": _add_args, "run": run}
