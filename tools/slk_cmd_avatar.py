"""slk.py avatar - the films' hosts (film/avatars/<name>/, contract section 8.18, film/README.md "An avatar").
Python 3.9 stdlib only.

    python3 slk.py avatar list                 each avatar: its name, label, poses, licence, its character (name,
                                               voice, greeting); and who hosts by default
    python3 slk.py avatar check                every avatar folder against the contract: pictures and persona (exit 1
                                               on a problem)
    python3 slk.py avatar new <name>           a working starter folder to replace with your own pictures and your
                                               own character (a starter persona), bundled and with its golden outputs
                                               written, so the tests pass at once
    python3 slk.py avatar new <name> --no-goldens   the files only

Nothing outside film/avatars/<name>/ and app/filmkit.js (+ app/components.js, unchanged) is written.
"""
from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_avatars as AV  # noqa: E402


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("action", choices=["new", "list", "check"], help="new: a starter folder; list; check")
    p.add_argument("name", nargs="?", default=None, help="the avatar's name (new): [a-z][a-z0-9_], e.g. owl_pen")
    p.add_argument("--no-goldens", action="store_true", help="new: write the files only (no bundle, no golden outputs)")


def run(args: argparse.Namespace) -> int:
    if args.action == "list":
        reg = AV.registry()
        for k, v in sorted(reg.items()):
            poses = v.get("poses") or {}
            print("%s  %s  poses: %s  licence: %s (%s)" % (k, (v.get("label") or {}).get("en", k),
                  ", ".join("%s %d" % (p, len(poses[p])) for p in sorted(poses)),
                  (v.get("licence") or {}).get("name", "?"), (v.get("licence") or {}).get("credit", "?")))
            p = AV.persona(v)
            if p:
                print("    character: %s (%s), voice %s; speaks %s; %s" % (
                    (p.get("name") or {}).get("en", k), AV.WHO.get(p.get("gender"), AV.WHO["m"])[0], AV.voice_of(v)[0] or "?",
                    ", ".join(l for l in AV.LANGS if isinstance(p["lines"].get(l), dict)),
                    " · ".join("«%s»" % AV.line(v, "greeting", l) for l in AV.LANGS if AV.line(v, "greeting", l))))
        kd = AV.kit_default()
        print("kit default (app/config.js filmHost): %s -> %s" % (kd, AV.pick(kit=kd) or "none"))
        return 0
    if args.action == "check":
        probs = AV.problems()
        if probs:
            print("NOT OK:")
            for p in probs:
                print("  - " + p)
            return 1
        print("AVATARS OK: %s" % ", ".join(sorted(AV.registry())))
        return 0
    if not args.name:
        sys.stderr.write("Name the new avatar: python3 slk.py avatar new <name>\n")
        return 2
    res = AV.scaffold(args.name)
    if not res["ok"]:
        sys.stderr.write("Cannot make film/avatars/%s: %s.\n" % (args.name, res["note"]))
        return 2
    print("wrote film/avatars/%s/: %s" % (args.name, ", ".join(res["files"])))
    nxt = ("next: replace the pictures in film/avatars/%s/art/ (python3 slk.py card avatars: the rules), its label, "
           "about and licence in avatar.json, and REWRITE its \"persona\" (the character: name, how it talks, its own "
           "lines, its voice), then python3 slk.py avatar check && python3 slk.py bundle && "
           "SLK_UPDATE_GOLDEN=%s node tests/run.mjs && python3 slk.py film-gallery (CONTRIBUTING.md \"A film host\")"
           % (args.name, args.name))
    if args.no_goldens:
        print(nxt)
        return 0
    r = subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "bundle"], cwd=ROOT, capture_output=True, text=True)
    sys.stdout.write(r.stdout)
    if r.returncode:
        sys.stderr.write(r.stderr)
        return r.returncode
    node = shutil.which("node")
    if not node:
        print("Node.js was not found: write the golden outputs later with SLK_UPDATE_GOLDEN=%s node tests/run.mjs" % args.name)
        print(nxt)
        return 0
    env = dict(os.environ, SLK_UPDATE_GOLDEN=args.name)
    r = subprocess.run([node, "--test", os.path.join("tests", "avatars.test.mjs")], cwd=ROOT, env=env,
                       capture_output=True, text=True)
    bad = [ln for ln in r.stdout.splitlines() if ln.startswith("not ok")]
    if bad:
        sys.stderr.write("the new avatar's tests fail:\n%s\n" % "\n".join(bad))
        return 1
    print("wrote the golden outputs (film/avatars/%s/golden/*.out.json): read them" % args.name)
    print(nxt)
    return 0


COMMAND = {"name": "avatar", "help": "the films' hosts: avatar list | check | new <name> (a starter folder to replace)",
           "args": _add_args, "run": run}
