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
import re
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


def _call(cmd: List[str]) -> Tuple[int, List[str]]:
    """Run a step, its output shown as it comes; on GitHub the lines are also kept for _annotate."""
    if os.environ.get("GITHUB_ACTIONS") != "true":
        return subprocess.call(cmd, cwd=ROOT), []
    p = subprocess.Popen(cmd, cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                         encoding="utf-8", errors="replace")
    lines: List[str] = []
    assert p.stdout is not None
    for line in p.stdout:
        sys.stdout.write(line)
        lines.append(line.rstrip("\n"))
    return p.wait(), lines


def failure_lines(lines: List[str], limit: int = 120) -> List[str]:
    """The lines that say what failed: unittest FAIL/ERROR blocks, node "not ok" blocks, else the last lines."""
    keep: List[str] = []
    on = False
    for line in lines:
        if re.match(r"^(FAIL|ERROR): |^not ok |^# Subtest: .*\bfail", line) or "Traceback" in line:
            on = True
        elif on and (re.match(r"^(-{20,}|={20,}|ok \d+ |# Subtest: )", line)):
            on = False
        if on:
            keep.append(line)
    return (keep or lines[-40:])[:limit]


def _annotate(name: str, lines: List[str]) -> None:
    """A GitHub annotation anyone can read on the run's page, signed in or not (the full log needs a sign-in)."""
    msg = "\n".join(failure_lines(lines))[:60000]
    msg = msg.replace("%", "%25").replace("\r", "").replace("\n", "%0A")
    print("::error title=ci %s failed::%s" % (name.replace(":", " ").replace(",", " "), msg))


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
        code, lines = _call(cmd)
        print("-- %s: %s (%.1f s)" % (name, "ok" if code == 0 else "FAILED (exit %d)" % code, time.time() - t0))
        if code != 0:
            failed.append(name)
            if os.environ.get("GITHUB_ACTIONS") == "true":
                _annotate(name, lines)
    print("")
    if failed:
        print("ci: FAILED: " + ", ".join(failed))
        return 1
    print("ci: all %d steps passed" % len(todo))
    return 0


COMMAND = {"name": "ci", "help": "run every check CI runs (tests, bundle --check, registry check, every lesson)",
           "args": _add_args, "run": run}
